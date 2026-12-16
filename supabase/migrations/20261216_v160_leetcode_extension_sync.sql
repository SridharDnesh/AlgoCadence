-- v1.6.0: Chrome Extension sync tokens & deduplication columns for LeetCode submissions

create table if not exists public.sync_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token_hash text not null unique,
  token_prefix text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

alter table public.sync_tokens enable row level security;

drop policy if exists "sync_tokens_select_own" on public.sync_tokens;
create policy "sync_tokens_select_own"
  on public.sync_tokens
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "sync_tokens_insert_own" on public.sync_tokens;
create policy "sync_tokens_insert_own"
  on public.sync_tokens
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "sync_tokens_update_own" on public.sync_tokens;
create policy "sync_tokens_update_own"
  on public.sync_tokens
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "sync_tokens_delete_own" on public.sync_tokens;
create policy "sync_tokens_delete_own"
  on public.sync_tokens
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

alter table public.problem_attempts
  add column if not exists external_source text,
  add column if not exists external_submission_id text;

create unique index if not exists problem_attempts_user_external_idx
  on public.problem_attempts (user_id, external_source, external_submission_id)
  where external_source is not null and external_submission_id is not null;
