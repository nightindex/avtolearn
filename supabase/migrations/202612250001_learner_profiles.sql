begin;

-- One versioned snapshot per learner. Accounts are created by Supabase Auth.
create table public.learner_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision > 0),
  profile jsonb not null check (
    jsonb_typeof(profile) = 'object'
    and jsonb_typeof(profile->'latest') is not distinct from 'object'
    and jsonb_typeof(profile->'attempts') is not distinct from 'array'
    and octet_length(profile::text) <= 2097152
  ),
  updated_at timestamptz not null default now()
);
alter table public.learner_profiles enable row level security;
revoke all on public.learner_profiles from public, anon, authenticated;
grant select, insert (user_id, profile), update (profile) on public.learner_profiles to authenticated;

create policy read_own on public.learner_profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy create_own on public.learner_profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy edit_own on public.learner_profiles for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function public.bump_learner_revision() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.bump_learner_revision() from public, anon, authenticated;
create trigger learner_revision before update on public.learner_profiles
  for each row execute function public.bump_learner_revision();

commit;
