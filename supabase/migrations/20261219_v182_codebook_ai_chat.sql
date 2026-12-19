-- Store conversational follow-up Q&A messages per coded attempt so explanations don't re-spend tokens
alter table public.problem_attempts
  add column if not exists ai_chat jsonb not null default '[]'::jsonb;
