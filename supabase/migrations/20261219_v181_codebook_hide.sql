-- Add hidden_in_codebook flag so users can hide noisy/failed/duplicate submissions from Codebook without losing history
alter table public.problem_attempts
  add column if not exists hidden_in_codebook boolean not null default false;
