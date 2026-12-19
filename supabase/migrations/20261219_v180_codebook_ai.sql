-- v1.8.0: Custom submission tags, AI short descriptions, and AI code explanations

alter table public.problem_attempts
  add column if not exists custom_tags text[] not null default '{}'::text[],
  add column if not exists ai_summary text,
  add column if not exists code_explanation text;

create index if not exists problem_attempts_user_custom_tags_idx
  on public.problem_attempts using gin (custom_tags);
