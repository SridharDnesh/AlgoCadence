-- AlgoCadence initial schema: profiles, problem_attempts, revision_schedules

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Learner',
  daily_goal integer not null default 1 check (daily_goal >= 1 and daily_goal <= 20),
  show_on_leaderboard boolean not null default false,
  current_streak integer not null default 0 check (current_streak >= 0),
  longest_streak integer not null default 0 check (longest_streak >= 0),
  solved_count integer not null default 0 check (solved_count >= 0),
  mastered_count integer not null default 0 check (mastered_count >= 0),
  xp integer not null default 0 check (xp >= 0),
  last_active_date date,
  revision_intervals integer[] not null default '{1,3,7,14,30}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_leaderboard_idx
  on public.profiles (show_on_leaderboard, xp desc, current_streak desc)
  where show_on_leaderboard = true;

alter table public.profiles enable row level security;

create policy "profiles_select_own_or_public"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id or show_on_leaderboard = true);

create policy "profiles_insert_own"
  on public.profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create table if not exists public.problem_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  problem_slug text not null,
  attempted_at timestamptz not null default now(),
  local_date date not null,
  time_spent_minutes integer not null default 15 check (time_spent_minutes >= 0 and time_spent_minutes <= 1440),
  outcome text not null check (outcome in ('Could not solve', 'Partially solved', 'Solved')),
  assistance_level text not null check (assistance_level in ('Completely independent', 'Minor hint', 'Major hint', 'Viewed solution')),
  confidence smallint not null check (confidence >= 1 and confidence <= 5),
  short_note text not null default '',
  is_revision_attempt boolean not null default false,
  revealed_previous_solution boolean not null default false
);

create index if not exists problem_attempts_user_date_idx
  on public.problem_attempts (user_id, attempted_at desc);

create index if not exists problem_attempts_user_slug_idx
  on public.problem_attempts (user_id, problem_slug);

alter table public.problem_attempts enable row level security;

create policy "attempts_select_own"
  on public.problem_attempts
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "attempts_insert_own"
  on public.problem_attempts
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "attempts_update_own"
  on public.problem_attempts
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "attempts_delete_own"
  on public.problem_attempts
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.revision_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  problem_slug text not null,
  status text not null check (status in ('active', 'mastered_maintenance', 'paused')),
  interval_index integer not null default 0 check (interval_index >= 0),
  current_interval_days integer not null default 1 check (current_interval_days > 0),
  next_revision_date date not null,
  last_reviewed_date date not null,
  consecutive_success_count integer not null default 0 check (consecutive_success_count >= 0),
  reset_count integer not null default 0 check (reset_count >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, problem_slug)
);

create index if not exists revision_schedules_user_next_idx
  on public.revision_schedules (user_id, next_revision_date);

alter table public.revision_schedules enable row level security;

create policy "schedules_select_own"
  on public.revision_schedules
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "schedules_insert_own"
  on public.revision_schedules
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "schedules_update_own"
  on public.revision_schedules
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "schedules_delete_own"
  on public.revision_schedules
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
