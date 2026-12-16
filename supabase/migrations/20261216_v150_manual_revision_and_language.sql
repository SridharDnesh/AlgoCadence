-- v1.5.0: Add preferred_language to profiles and allow flexible/pin-only manual revisions

alter table public.profiles
  add column if not exists preferred_language text not null default 'javascript';

alter table public.profiles
  drop constraint if exists profiles_preferred_language_check;

alter table public.profiles
  add constraint profiles_preferred_language_check
  check (preferred_language in ('javascript', 'typescript', 'python', 'java', 'cpp', 'go'));

alter table public.revision_schedules
  alter column next_revision_date drop not null;
