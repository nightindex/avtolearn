begin;

do $$
begin
  if to_regprocedure('public.save_learner_changes(uuid,bigint,jsonb)') is null then
    raise exception 'Apply 202612290002_learning_records.sql before this migration';
  end if;
end;
$$;

-- Take the same lock as the original profile migration before copying any state.
lock table public.learner_profiles in access exclusive mode;

create table public.bookmarks (
  user_id uuid not null references avtolearn_private.learner_profiles(user_id) on delete cascade,
  kind text not null check (kind in ('question', 'ticket')),
  item_id bigint not null check (item_id >= 0),
  sort_order integer not null check (sort_order >= 0),
  primary key (user_id, kind, item_id)
);

-- Slots match the app's resume rules: language, language/size, or language/topic/mode.
create table public.practice_sessions (
  user_id uuid not null references avtolearn_private.learner_profiles(user_id) on delete cascade,
  kind text not null check (kind in ('bank', 'mixed', 'topic')),
  slot text not null check (length(slot) between 1 and 160),
  lang text not null check (lang in ('uz','uz-cyrl','ru')),
  sort_order integer not null default 0,
  draft jsonb not null,
  snapshot_bytes integer generated always as (octet_length(draft::text)) stored,
  primary key (user_id, kind, slot),
  check ((
    jsonb_typeof(draft) = 'object' and draft->>'lang' = lang
    and jsonb_typeof(draft->'answers') = 'object'
    and jsonb_typeof(draft#>'{run,ids}') = 'array'
    and jsonb_typeof(draft->'index') = 'number'
    and (draft->>'index')::integer between 0 and jsonb_array_length(draft#>'{run,ids}') - 1
    and jsonb_typeof(draft->'until') = 'number'
    and case kind
      when 'bank' then draft#>>'{run,mode}' = 'bank' and draft#>'{run,fullBank}' = 'true' and slot = lang
      when 'mixed' then draft#>>'{run,mode}' = 'random'
        and slot = lang || '/' || jsonb_array_length(draft#>'{run,ids}')
      when 'topic' then draft#>>'{run,mode}' = 'topics'
        and draft#>>'{run,topicMode}' in ('next','all','random','wrong','unanswered')
        and slot = lang || '/' || (draft#>>'{run,topic}') || '/' || (draft#>>'{run,topicMode}')
    end
  ) is true)
);

create table public.lesson_progress (
  user_id uuid not null references avtolearn_private.learner_profiles(user_id) on delete cascade,
  lesson_id bigint not null check (lesson_id >= 0),
  done_order integer check (done_order >= 0),
  scroll_position numeric,
  last_opened boolean not null,
  primary key (user_id, lesson_id),
  check (last_opened or done_order is not null or scroll_position is not null)
);
create unique index lesson_last_opened on public.lesson_progress(user_id) where last_opened;

create table public.daily_activity (
  user_id uuid not null references avtolearn_private.learner_profiles(user_id) on delete cascade,
  activity_date date not null check (activity_date between date '1970-01-01' and date '9999-12-31'),
  attempts bigint not null check (attempts > 0),
  score bigint not null check (score >= 0),
  total bigint not null check (total >= score),
  primary key (user_id, activity_date)
);

-- UUIDs alone guard against retries, old clients replacing the entire history,
-- and imports of previously counted attempts after detailed reviews expire.
create table avtolearn_private.counted_attempts (
  user_id uuid not null references avtolearn_private.learner_profiles(user_id) on delete cascade,
  id uuid not null,
  primary key (user_id, id)
);
alter table avtolearn_private.counted_attempts enable row level security;
revoke all on avtolearn_private.counted_attempts from public, anon, authenticated;

alter table public.bookmarks enable row level security;
alter table public.practice_sessions enable row level security;
alter table public.lesson_progress enable row level security;
alter table public.daily_activity enable row level security;
revoke all on public.bookmarks, public.practice_sessions, public.lesson_progress, public.daily_activity
  from public, anon, authenticated;
grant select on public.bookmarks, public.practice_sessions, public.lesson_progress, public.daily_activity
  to authenticated;
create policy read_own_bookmarks on public.bookmarks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy read_own_sessions on public.practice_sessions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy read_own_lessons on public.lesson_progress for select to authenticated
  using ((select auth.uid()) = user_id);
create policy read_own_activity on public.daily_activity for select to authenticated
  using ((select auth.uid()) = user_id);

create function avtolearn_private.study_day(ms bigint)
returns date language sql stable set search_path = '' as $$
  select (to_timestamp(ms / 1000.0) at time zone 'Asia/Tashkent')::date
$$;

insert into avtolearn_private.counted_attempts select user_id, id from public.exam_attempts;
insert into public.daily_activity (user_id, activity_date, attempts, score, total)
  select user_id, avtolearn_private.study_day(recorded_at_ms), count(*), sum(score), sum(total)
  from public.exam_attempts group by 1, 2;

create function avtolearn_private.count_attempt() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into avtolearn_private.counted_attempts values (new.user_id, new.id) on conflict do nothing;
  if found then
    insert into public.daily_activity as d (user_id, activity_date, attempts, score, total)
    values (new.user_id, avtolearn_private.study_day(new.recorded_at_ms), 1, new.score, new.total)
    on conflict (user_id, activity_date) do update set
      attempts = d.attempts + 1, score = d.score + excluded.score, total = d.total + excluded.total;
  end if;
  return null;
end;
$$;
create trigger count_exam_attempt after insert on public.exam_attempts
  for each row execute function avtolearn_private.count_attempt();

-- Replace only the collections present in this patch. Each collection is the
-- authoritative ordered list for its kind. Unchanged rows are left intact.
create function avtolearn_private.write_study(owner_id uuid, doc jsonb, replace_all boolean)
returns void language plpgsql set search_path = '' as $$
declare
  k text;
  field_name text;
  items jsonb;
begin
  foreach k in array array['question','ticket'] loop
    field_name := case when k = 'question' then 'saved' else 'savedTickets' end;
    if replace_all or doc ? field_name then
      items := coalesce(nullif(doc->field_name, 'null'), '[]');
      if jsonb_typeof(items) <> 'array' or items @? '$[*] ? (@.type() != "number")'
        or (k = 'question' and (doc->'saved' is null or doc->'saved' = 'null'))
      then raise exception 'Invalid bookmarks' using errcode = '23514'; end if;
      delete from public.bookmarks where user_id = owner_id and kind = k
        and item_id not in (select value::bigint from jsonb_array_elements_text(items));
      insert into public.bookmarks as b (user_id, kind, item_id, sort_order)
        select owner_id, k, id::bigint, pos - 1
        from jsonb_array_elements_text(items) with ordinality as s(id, pos)
      on conflict (user_id, kind, item_id) do update set sort_order = excluded.sort_order
        where b.sort_order <> excluded.sort_order;
    end if;
  end loop;

  foreach k in array array['bank','mixed','topic'] loop
    field_name := k || 'Drafts';
    if replace_all or doc ? field_name then
      items := nullif(doc->field_name, 'null');
      if k = 'topic' then
        items := coalesce(items, '[]');
        if jsonb_typeof(items) <> 'array' then
          raise exception 'Invalid topic sessions' using errcode = '23514';
        end if;
      else
        items := coalesce(items, '{}');
        if jsonb_typeof(items) <> 'object' then
          raise exception 'Invalid sessions' using errcode = '23514';
        end if;
      end if;
      with incoming as (
        select key, value, 0 as pos from jsonb_each(case when k <> 'topic' then items else '{}' end)
        union all
        select (d->>'lang') || '/' || (d#>>'{run,topic}') || '/' || (d#>>'{run,topicMode}'), d, ord - 1
        from jsonb_array_elements(case when k = 'topic' then items else '[]' end) with ordinality s(d, ord)
      ), expired as (
        delete from public.practice_sessions
        where user_id = owner_id and kind = k and slot not in (select key from incoming)
      )
      insert into public.practice_sessions as s (user_id, kind, slot, lang, sort_order, draft)
        select owner_id, k, key, value->>'lang', pos, value from incoming
      on conflict (user_id, kind, slot) do update set
        draft = excluded.draft, sort_order = excluded.sort_order
        where (s.draft, s.sort_order) is distinct from (excluded.draft, excluded.sort_order);
    end if;
  end loop;

  if replace_all or doc ? 'reading' then
    items := nullif(doc->'reading', 'null');
    if items is not null and (jsonb_typeof(items->'done') = 'array'
        and jsonb_typeof(items->'positions') = 'object'
        and not (items @? '$.done[*] ? (@.type() != "number")')
        and not (items @? '$.positions.* ? (@.type() != "number")')
        and (not (items ? 'last') or jsonb_typeof(items->'last') = 'number')) is not true
    then raise exception 'Invalid lesson progress' using errcode = '23514'; end if;

    -- Release the unique last-opened marker before moving it to another lesson.
    delete from public.lesson_progress where user_id = owner_id and last_opened
      and done_order is null and scroll_position is null and lesson_id is distinct from (items->>'last')::bigint;
    update public.lesson_progress set last_opened = false
      where user_id = owner_id and last_opened and (done_order is not null or scroll_position is not null)
        and lesson_id is distinct from (items->>'last')::bigint;
    delete from public.lesson_progress where user_id = owner_id
      and lesson_id is distinct from (items->>'last')::bigint
      and not coalesce((items->'positions') ? lesson_id::text, false)
      and not coalesce((items->'done') @> to_jsonb(lesson_id), false);

    with completed as (
      select value::bigint as id, ord - 1 as pos
      from jsonb_array_elements_text(items->'done') with ordinality as c(value, ord)
    ), lessons as (
      select id from completed
      union select key::bigint from jsonb_each(items->'positions')
      union select (items->>'last')::bigint where items ? 'last'
    )
    insert into public.lesson_progress as l (user_id, lesson_id, done_order, scroll_position, last_opened)
    select owner_id, id, pos, (items->'positions'->>id::text)::numeric,
           id is not distinct from (items->>'last')::bigint
    from lessons left join completed using (id)
    on conflict (user_id, lesson_id) do update set
      done_order = excluded.done_order, scroll_position = excluded.scroll_position, last_opened = excluded.last_opened
      where (l.done_order, l.scroll_position, l.last_opened)
        is distinct from (excluded.done_order, excluded.scroll_position, excluded.last_opened);
  end if;

  -- Guest imports and long offline sessions may cover more than the 100
  -- retained attempts. Reconcile totals after the insert trigger has run.
  if doc ? 'activity' then
    if jsonb_typeof(doc->'activity') <> 'object' or exists (
      select 1 from jsonb_each(doc->'activity')
      where key !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        or jsonb_typeof(value->'attempts') is distinct from 'number'
        or jsonb_typeof(value->'score') is distinct from 'number'
        or jsonb_typeof(value->'total') is distinct from 'number'
    ) then
      raise exception 'Invalid activity' using errcode = '23514';
    end if;
    insert into public.daily_activity as d (user_id, activity_date, attempts, score, total)
      select owner_id, key::date, (value->>'attempts')::bigint, (value->>'score')::bigint, (value->>'total')::bigint
      from jsonb_each(doc->'activity')
    on conflict (user_id, activity_date) do update set
      attempts = excluded.attempts, score = excluded.score, total = excluded.total
      where excluded.attempts > d.attempts and excluded.score >= d.score and excluded.total >= d.total;
  end if;
end;
$$;

create function avtolearn_private.without_study(doc jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  select doc - array['saved','savedTickets','bankDrafts','mixedDrafts','topicDrafts','reading','activity']
$$;

-- Preserve revisions and timestamps. The original CHECK still requires an empty saved array.
alter table avtolearn_private.learner_profiles disable trigger learner_revision;
do $$
declare learner record;
begin
  for learner in select user_id, profile from avtolearn_private.learner_profiles loop
    perform avtolearn_private.write_study(learner.user_id, learner.profile, true);
  end loop;
end;
$$;
update avtolearn_private.learner_profiles
  set profile = avtolearn_private.without_study(profile) || '{"saved":[]}';
alter table avtolearn_private.learner_profiles enable trigger learner_revision;

-- Retain the P1 projection and full-snapshot trigger internally. The public
-- compatibility view always reads the four new collections under the caller's RLS.
alter view public.learner_profiles rename to learner_record_base;
alter view public.learner_record_base set schema avtolearn_private;
revoke all on avtolearn_private.learner_record_base from public, anon, authenticated;
revoke all (user_id, profile, revision, updated_at) on avtolearn_private.learner_record_base
  from public, anon, authenticated;
grant select on avtolearn_private.learner_record_base to authenticated;

create view public.learner_profiles with (security_invoker = true) as
select p.user_id, p.revision, p.profile
  || (select jsonb_build_object(
      'saved', coalesce(jsonb_agg(item_id order by sort_order) filter (where kind = 'question'), '[]'),
      'savedTickets', coalesce(jsonb_agg(item_id order by sort_order) filter (where kind = 'ticket'), '[]'))
    from public.bookmarks where user_id = p.user_id)
  || (select jsonb_build_object(
      'bankDrafts', coalesce(jsonb_object_agg(slot, draft) filter (where kind = 'bank'), '{}'),
      'mixedDrafts', coalesce(jsonb_object_agg(slot, draft) filter (where kind = 'mixed'), '{}'),
      'topicDrafts', coalesce(jsonb_agg(draft order by sort_order) filter (where kind = 'topic'), '[]'))
    from public.practice_sessions where user_id = p.user_id)
  || (select jsonb_build_object('reading', jsonb_strip_nulls(jsonb_build_object(
      'last', max(lesson_id) filter (where last_opened),
      'done', coalesce(jsonb_agg(lesson_id order by done_order) filter (where done_order is not null), '[]'),
      'positions', coalesce(jsonb_object_agg(lesson_id, scroll_position)
        filter (where scroll_position is not null), '{}'))))
    from public.lesson_progress where user_id = p.user_id)
  || (select jsonb_build_object('activity', coalesce(jsonb_object_agg(to_char(activity_date,'YYYY-MM-DD'),
        jsonb_build_object('attempts', attempts, 'score', score, 'total', total)), '{}'))
    from public.daily_activity where user_id = p.user_id) as profile,
  p.updated_at
from avtolearn_private.learner_record_base p;

revoke all on public.learner_profiles from public, anon, authenticated;
grant select, insert(user_id, profile), update(profile) on public.learner_profiles to authenticated;

-- Preserve the combined 2 MiB limit even when collections are written separately.
create function avtolearn_private.check_snapshot_size(owner_id uuid)
returns void language plpgsql set search_path = '' as $$
begin
  if (select octet_length(profile::text) from avtolearn_private.learner_profiles where user_id = owner_id)
    + (select coalesce(sum(snapshot_bytes + 2),0) from public.exam_attempts where user_id = owner_id)
    + (select count(*) * 64 from public.question_progress where user_id = owner_id)
    + (select count(*) * 24 from public.bookmarks where user_id = owner_id)
    + (select coalesce(sum(snapshot_bytes + 256),0) from public.practice_sessions where user_id = owner_id)
    + (select coalesce(sum(80 + coalesce(length(scroll_position::text), 0)),0)
       from public.lesson_progress where user_id = owner_id)
    + (select count(*) * 160 from public.daily_activity where user_id = owner_id)
    + 512 > 2097152 then
    if exists (select 1 from public.learner_profiles where user_id = owner_id
               and octet_length(profile::text) > 2097152)
    then raise exception 'Profile exceeds 2 MiB' using errcode = '23514'; end if;
  end if;
end;
$$;

create function avtolearn_private.write_study_snapshot() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  core jsonb := avtolearn_private.without_study(new.profile) || '{"saved":[]}';
begin
  if new.user_id is null or new.user_id is distinct from auth.uid()
    or (tg_op = 'UPDATE' and new.user_id is distinct from old.user_id)
  then raise exception 'Not the profile owner' using errcode = '42501'; end if;
  if tg_op = 'INSERT' then
    insert into avtolearn_private.learner_record_base(user_id, profile) values (new.user_id, core)
      returning revision, updated_at into new.revision, new.updated_at;
  else
    update avtolearn_private.learner_record_base set profile = core
      where user_id = old.user_id and revision = old.revision
      returning revision, updated_at into new.revision, new.updated_at;
    if not found then return null; end if;
  end if;
  perform avtolearn_private.write_study(new.user_id, new.profile, true);
  perform avtolearn_private.check_snapshot_size(new.user_id);
  return new;
end;
$$;

create trigger write_learner_snapshot instead of insert or update on public.learner_profiles
  for each row execute function avtolearn_private.write_study_snapshot();

-- The P1 compare-and-swap owns the row lock until the entire request commits.
alter function public.save_learner_changes(uuid, bigint, jsonb) set schema avtolearn_private;
revoke all on function avtolearn_private.save_learner_changes(uuid, bigint, jsonb),
  avtolearn_private.study_day(bigint), avtolearn_private.count_attempt(),
  avtolearn_private.write_study(uuid, jsonb, boolean), avtolearn_private.without_study(jsonb),
  avtolearn_private.check_snapshot_size(uuid), avtolearn_private.write_study_snapshot()
  from public, anon, authenticated;

create function public.save_learner_changes(p_user_id uuid, p_revision bigint, p_changes jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  patch jsonb := p_changes->'profile';
  next_revision bigint;
begin
  if p_user_id is null or p_user_id is distinct from auth.uid()
  then raise exception 'Not the profile owner' using errcode = '42501'; end if;
  if jsonb_typeof(patch) is distinct from 'object' then
    raise exception 'Invalid profile patch' using errcode = '23514';
  end if;
  next_revision := avtolearn_private.save_learner_changes(p_user_id, p_revision,
    jsonb_set(p_changes, '{profile}', avtolearn_private.without_study(patch)));
  if next_revision is null then return null; end if;
  if p_changes ? 'activity' then
    patch := jsonb_set(patch, '{activity}', p_changes->'activity');
  end if;
  perform avtolearn_private.write_study(p_user_id, patch, false);
  perform avtolearn_private.check_snapshot_size(p_user_id);
  return next_revision;
end;
$$;
revoke all on function public.save_learner_changes(uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.save_learner_changes(uuid, bigint,jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
