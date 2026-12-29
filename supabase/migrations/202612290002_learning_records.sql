begin;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.learner_profiles'::regclass
                 and conname = 'learner_profile_shape') then
    raise exception 'Apply 202612290001_profile_validation.sql before this migration';
  end if;
end;
$$;

-- Keep the original row lock, revision trigger, FK and validation constraints.
-- The public name becomes a compatibility view. Writes go through one transaction.
create schema avtolearn_private;
revoke all on schema avtolearn_private from public, anon, authenticated;
grant usage on schema avtolearn_private to authenticated;
alter table public.learner_profiles set schema avtolearn_private;
revoke all on avtolearn_private.learner_profiles from public, anon, authenticated;
revoke all (user_id, revision, profile, updated_at) on avtolearn_private.learner_profiles
  from public, anon, authenticated;
grant select on avtolearn_private.learner_profiles to authenticated;

-- Scope attempt identity to the learner because the same guest may be imported
-- into two accounts. Keep optional mode-specific fields and review details intact.
create table public.exam_attempts (
  user_id uuid not null references avtolearn_private.learner_profiles(user_id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  recorded_at_ms bigint not null check (recorded_at_ms >= 0),
  tie_order bigint not null,
  snapshot_bytes integer not null,
  mode text not null check (mode in ('topics','tickets','random','exam','mistakes','saved','bank')),
  score integer not null check (score >= 0),
  total integer not null check (total >= score),
  ticket_id integer,
  topic text,
  review jsonb check (jsonb_typeof(review) = 'object'),
  details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  primary key (user_id, id)
);
create index exam_attempts_recent on public.exam_attempts (user_id, recorded_at_ms desc, tie_order desc);

create table public.question_progress (
  user_id uuid not null references avtolearn_private.learner_profiles(user_id) on delete cascade,
  question_id bigint not null check (question_id >= 0),
  latest_correct boolean,
  mistake_position integer check (mistake_position >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id),
  check (latest_correct is not null or mistake_position is not null)
);

alter table public.exam_attempts enable row level security;
alter table public.question_progress enable row level security;
revoke all on public.exam_attempts, public.question_progress from public, anon, authenticated;
grant select on public.exam_attempts, public.question_progress to authenticated;
create policy read_own_attempts on public.exam_attempts for select to authenticated
  using ((select auth.uid()) = user_id);
create policy read_own_progress on public.question_progress for select to authenticated
  using ((select auth.uid()) = user_id);

-- Matches src/attempts.ts. This is only used to identify old snapshots without IDs.
create function avtolearn_private.legacy_attempt_id(a jsonb, occurrence bigint)
returns uuid language sql immutable set search_path = '' as $$
  select (
    lpad(to_hex((a->>'at')::bigint), 12, '0') ||
    '8' || lpad(to_hex(array_position(array['topics','tickets','random','exam','mistakes','saved','bank'],
      a->>'mode')), 3, '0') ||
    '8' || lpad(to_hex(coalesce((a->>'ticket')::integer, 0)), 3, '0') ||
    lpad(to_hex((a->>'score')::integer), 4, '0') ||
    lpad(to_hex((a->>'total')::integer), 4, '0') ||
    lpad(to_hex(occurrence), 4, '0')
  )::uuid
$$;

-- Convert old full snapshots into the same question delta format as the client.
-- An absent legacy mistake list means "derive from latest". [] is an explicit reset.
create function avtolearn_private.snapshot_questions(doc jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  with answers as (
    select key, value from jsonb_each(doc->'latest')
  ), mistakes as (
    select id as key, min(pos) - 1 as position
    from jsonb_array_elements_text(coalesce(doc->'mistakeIds',
      (select jsonb_agg(key order by key::bigint) from answers where value = 'false'::jsonb)
    )) with ordinality as m(id, pos) group by id
  )
  select coalesce(jsonb_object_agg(key, jsonb_build_object('correct', value, 'mistake', position)), '{}')
  from answers full join mistakes using (key)
$$;

-- The caller holds the parent row lock. No direct client grants on this helper.
create function avtolearn_private.write_records(
  owner_id uuid, attempts jsonb, questions jsonb, removed jsonb, replace_all boolean
) returns void language plpgsql set search_path = '' as $$
begin
  if (jsonb_typeof(attempts) = 'array' and jsonb_typeof(questions) = 'object'
      and jsonb_typeof(removed) = 'array') is not true
    or attempts @? '$[*] ? (@.type() != "object" || @.at.type() != "number" ||
        @.score.type() != "number" || @.total.type() != "number")'
    or attempts @? '$[*].topic ? (@.type() != "string")'
    or attempts @? '$[*].ticket ? (@.type() != "number")'
    or (not replace_all and attempts @? '$[*] ? (!(exists (@.id)) || @.id.type() != "string")')
    or questions @? '$.* ? (@.type() != "object" && @.type() != "null")'
    or questions @? '$.*.correct ? (@.type() != "boolean" && @.type() != "null")'
    or questions @? '$.*.mistake ? (@.type() != "number" && @.type() != "null")'
  then raise exception 'Invalid learning data' using errcode = '23514'; end if;

  if replace_all then
    delete from public.exam_attempts where user_id = owner_id;
    delete from public.question_progress where user_id = owner_id;
  else
    delete from public.exam_attempts where user_id = owner_id
      and id in (select value::uuid from jsonb_array_elements_text(removed));
    delete from public.question_progress where user_id = owner_id and question_id in
      (select key::bigint from jsonb_each(questions) where value = 'null'::jsonb);
  end if;

  insert into public.exam_attempts
    (user_id, id, recorded_at_ms, tie_order, snapshot_bytes, mode, score, total, ticket_id, topic, review, details)
  select owner_id, coalesce((a->>'id')::uuid, avtolearn_private.legacy_attempt_id(a,
      row_number() over (partition by a->>'at', a->>'mode', a->>'ticket', a->>'score', a->>'total',
        a ? 'id' order by pos) - 1)),
    (a->>'at')::bigint,
    -- Within a millisecond, preserve the client order. Updating a review leaves this rank intact.
    (select coalesce(max(tie_order), 0) from public.exam_attempts where user_id = owner_id)
      + row_number() over (order by pos desc),
    -- Allow for serializing the canonical UUID and the key on pre-UUID rows.
    octet_length(a::text) + 48,
    a->>'mode', (a->>'score')::integer, (a->>'total')::integer,
    (a->>'ticket')::integer, a->>'topic', a->'review',
    a - array['id','at','mode','score','total','ticket','topic','review']
  from jsonb_array_elements(attempts) with ordinality as items(a, pos)
  on conflict (user_id, id) do update set
    recorded_at_ms = excluded.recorded_at_ms, snapshot_bytes = excluded.snapshot_bytes, mode = excluded.mode,
    score = excluded.score, total = excluded.total, ticket_id = excluded.ticket_id,
    topic = excluded.topic, review = excluded.review, details = excluded.details;

  insert into public.question_progress (user_id, question_id, latest_correct, mistake_position)
  select owner_id, key::bigint, (value->>'correct')::boolean, (value->>'mistake')::integer
  from jsonb_each(questions) where value <> 'null'::jsonb
  on conflict (user_id, question_id) do update set
    latest_correct = excluded.latest_correct, mistake_position = excluded.mistake_position,
    updated_at = now();
end;
$$;

-- Backfill under the migration lock without changing revisions or timestamps.
-- Never silently skip a broken row or drop a learner's original data on error.
alter table avtolearn_private.learner_profiles disable trigger learner_revision;
do $$
declare
  learner record;
begin
  for learner in select user_id, profile from avtolearn_private.learner_profiles loop
    perform avtolearn_private.write_records(learner.user_id, learner.profile->'attempts',
      avtolearn_private.snapshot_questions(learner.profile), '[]', true);
  end loop;
end;
$$;
-- Empty placeholders keep the original profile constraints in force. No history
-- or per-question answers are stored in the parent document.
update avtolearn_private.learner_profiles
set profile = '{"lang":"uz","name":"","dark":false,"goal":20,"saved":[],"daily":{"date":"","ids":[]}}'::jsonb
  || jsonb_build_object('completed', jsonb_array_length(profile->'attempts'))
  || profile || '{"attempts":[],"latest":{},"mistakeIds":[]}'::jsonb;
alter table avtolearn_private.learner_profiles enable trigger learner_revision;

create view public.learner_profiles with (security_invoker = true) as
select p.user_id, p.revision,
  p.profile || jsonb_build_object('attempts', coalesce((
    select jsonb_agg(
      a.details || jsonb_strip_nulls(jsonb_build_object(
        'id', a.id, 'at', a.recorded_at_ms, 'mode', a.mode, 'score', a.score, 'total', a.total,
        'ticket', a.ticket_id, 'topic', a.topic
      )) || case when a.review is null then '{}'::jsonb else jsonb_build_object('review', a.review) end
      order by a.recorded_at_ms desc, a.tie_order desc)
    from public.exam_attempts a where a.user_id = p.user_id
  ), '[]'::jsonb)) || (
    select jsonb_build_object(
      'latest', coalesce(jsonb_object_agg(q.question_id, q.latest_correct)
        filter (where q.latest_correct is not null), '{}'),
      'mistakeIds', coalesce(jsonb_agg(q.question_id order by q.mistake_position, q.question_id)
        filter (where q.mistake_position is not null), '[]'))
    from public.question_progress q where q.user_id = p.user_id
  ) as profile, p.updated_at
from avtolearn_private.learner_profiles p;

revoke all on public.learner_profiles from public, anon, authenticated;
grant select, insert (user_id, profile), update (profile) on public.learner_profiles to authenticated;

-- Old releases keep using the same SELECT/INSERT/UPDATE API. Lock and compare
-- the actual parent revision again since the view may have been read earlier.
create function avtolearn_private.write_snapshot() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  core jsonb;
begin
  if new.user_id is null or new.user_id is distinct from auth.uid()
    or (tg_op = 'UPDATE' and new.user_id is distinct from old.user_id)
  then raise exception 'Not the profile owner' using errcode = '42501'; end if;
  if (jsonb_typeof(new.profile->'latest') = 'object'
      and jsonb_typeof(new.profile->'attempts') = 'array'
      and jsonb_typeof(new.profile->'mistakeIds') = 'array'
      and octet_length(new.profile::text) <= 2097152) is not true
    or new.profile @? '$.mistakeIds[*] ? (@.type() != "number")'
  then raise exception 'Invalid snapshot' using errcode = '23514'; end if;
  core := new.profile || '{"attempts":[],"latest":{},"mistakeIds":[]}'::jsonb;
  if tg_op = 'INSERT' then
    insert into avtolearn_private.learner_profiles (user_id, profile) values (new.user_id, core)
      returning revision, updated_at into new.revision, new.updated_at;
  else
    update avtolearn_private.learner_profiles set profile = core
      where user_id = old.user_id and revision = old.revision
      returning revision, updated_at into new.revision, new.updated_at;
    if not found then return null; end if;
  end if;
  perform avtolearn_private.write_records(new.user_id, new.profile->'attempts',
    avtolearn_private.snapshot_questions(new.profile), '[]', true);
  return new;
end;
$$;
create trigger write_learner_snapshot instead of insert or update on public.learner_profiles
  for each row execute function avtolearn_private.write_snapshot();
revoke all on all functions in schema avtolearn_private from public, anon, authenticated;

-- One compare-and-swap for settings, changed attempts and changed questions.
-- Returning null asks the app to re-read the owner snapshot and merge.
create function public.save_learner_changes(p_user_id uuid, p_revision bigint, p_changes jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  next_revision bigint;
  core_bytes integer;
  core jsonb := p_changes->'profile';
begin
  if p_user_id is null or p_user_id is distinct from auth.uid()
  then raise exception 'Not the profile owner' using errcode = '42501'; end if;
  if jsonb_typeof(core) is distinct from 'object' or core ?| array['attempts','mistakeIds','latest']
  then raise exception 'Invalid profile fields' using errcode = '23514'; end if;

  update avtolearn_private.learner_profiles
    set profile = (profile || core) - array(select key from jsonb_each(core) where value = 'null'::jsonb)
    where user_id = p_user_id and revision = p_revision
    returning revision, octet_length(profile::text) into next_revision, core_bytes;
  if not found then return null; end if;

  perform avtolearn_private.write_records(p_user_id, p_changes->'attempts',
    p_changes->'questions', p_changes->'removed', false);
  -- Each bigint question ID can occur twice with punctuation and a boolean.
  -- Only materialize large review documents when the upper bound is near the limit.
  if core_bytes + (select coalesce(sum(snapshot_bytes + 2), 0) from public.exam_attempts where user_id = p_user_id)
      + (select count(*) * 64 from public.question_progress where user_id = p_user_id) > 2097152 then
    if exists (select 1 from public.learner_profiles where user_id = p_user_id
        and octet_length(profile::text) > 2097152)
    then raise exception 'Profile exceeds 2 MiB' using errcode = '23514'; end if;
  end if;
  return next_revision;
end;
$$;
revoke all on function public.save_learner_changes(uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.save_learner_changes(uuid, bigint, jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
