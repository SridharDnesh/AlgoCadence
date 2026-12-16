-- Add JavaScript solution code and hint reference links (YouTube / blogs) to problem_attempts

alter table public.problem_attempts
  add column if not exists solution_code text,
  add column if not exists language text not null default 'javascript',
  add column if not exists reference_links jsonb not null default '[]'::jsonb;

alter table public.problem_attempts
  drop constraint if exists problem_attempts_reference_links_is_array;

alter table public.problem_attempts
  add constraint problem_attempts_reference_links_is_array
  check (jsonb_typeof(reference_links) = 'array');
