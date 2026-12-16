-- v1.7.0: Mutual friend connections, friend_code, and mutual-only leaderboard RLS

alter table public.profiles
  add column if not exists friend_code text unique default (
    'AC-' || upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 6))
  );

update public.profiles
set friend_code = 'AC-' || upper(substring(md5(id::text || created_at::text) from 1 for 6))
where friend_code is null;

alter table public.profiles
  alter column friend_code set not null;

create table if not exists public.friend_follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (follower_id, following_id),
  check (follower_id <> following_id)
);

create index if not exists friend_follows_follower_idx
  on public.friend_follows (follower_id);

create index if not exists friend_follows_following_idx
  on public.friend_follows (following_id);

alter table public.friend_follows enable row level security;

drop policy if exists "friend_follows_select_own" on public.friend_follows;
create policy "friend_follows_select_own"
  on public.friend_follows
  for select
  to authenticated
  using ((select auth.uid()) = follower_id or (select auth.uid()) = following_id);

drop policy if exists "friend_follows_insert_own" on public.friend_follows;
create policy "friend_follows_insert_own"
  on public.friend_follows
  for insert
  to authenticated
  with check ((select auth.uid()) = follower_id);

drop policy if exists "friend_follows_delete_own" on public.friend_follows;
create policy "friend_follows_delete_own"
  on public.friend_follows
  for delete
  to authenticated
  using ((select auth.uid()) = follower_id);

drop policy if exists "profiles_select_own_or_public" on public.profiles;
drop policy if exists "profiles_select_own_or_mutual" on public.profiles;
create policy "profiles_select_own_or_mutual"
  on public.profiles
  for select
  to authenticated
  using (
    (select auth.uid()) = id
    or (
      show_on_leaderboard = true
      and exists (
        select 1 from public.friend_follows f1
        where f1.follower_id = (select auth.uid())
          and f1.following_id = profiles.id
      )
      and exists (
        select 1 from public.friend_follows f2
        where f2.follower_id = profiles.id
          and f2.following_id = (select auth.uid())
      )
    )
  );

create or replace function public.follow_by_friend_code(code_input text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  cleaned text := upper(trim(coalesce(code_input, '')));
  target_id uuid;
  target_name text;
  is_mutual boolean;
begin
  if me is null then
    raise exception 'Authentication required';
  end if;
  if cleaned = '' then
    raise exception 'Friend code is required';
  end if;

  select id, display_name
    into target_id, target_name
  from public.profiles
  where upper(friend_code) = cleaned
  limit 1;

  if target_id is null then
    raise exception 'No learner found with that Friend Code';
  end if;
  if target_id = me then
    raise exception 'You cannot add your own Friend Code';
  end if;

  insert into public.friend_follows (follower_id, following_id)
  values (me, target_id)
  on conflict (follower_id, following_id) do nothing;

  select exists (
    select 1 from public.friend_follows
    where follower_id = target_id and following_id = me
  ) into is_mutual;

  return jsonb_build_object(
    'target_id', target_id,
    'display_name', target_name,
    'is_mutual', is_mutual
  );
end;
$$;

create or replace function public.get_friend_connections()
returns table (
  user_id uuid,
  display_name text,
  friend_code text,
  i_follow boolean,
  follows_me boolean,
  is_mutual boolean
)
language sql
security definer
set search_path = public
as $$
  with me_ctx as (
    select auth.uid() as uid
  ),
  related as (
    select following_id as other_id from public.friend_follows, me_ctx where follower_id = me_ctx.uid
    union
    select follower_id as other_id from public.friend_follows, me_ctx where following_id = me_ctx.uid
  )
  select
    p.id as user_id,
    p.display_name,
    p.friend_code,
    exists(
      select 1 from public.friend_follows f, me_ctx
      where f.follower_id = me_ctx.uid and f.following_id = p.id
    ) as i_follow,
    exists(
      select 1 from public.friend_follows f, me_ctx
      where f.follower_id = p.id and f.following_id = me_ctx.uid
    ) as follows_me,
    (
      exists(
        select 1 from public.friend_follows f, me_ctx
        where f.follower_id = me_ctx.uid and f.following_id = p.id
      )
      and exists(
        select 1 from public.friend_follows f, me_ctx
        where f.follower_id = p.id and f.following_id = me_ctx.uid
      )
    ) as is_mutual
  from related r
  join public.profiles p on p.id = r.other_id
  order by is_mutual desc, follows_me desc, p.display_name asc;
$$;

revoke execute on function public.follow_by_friend_code(text) from public, anon;
grant execute on function public.follow_by_friend_code(text) to authenticated;

revoke execute on function public.get_friend_connections() from public, anon;
grant execute on function public.get_friend_connections() to authenticated;
