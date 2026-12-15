-- Remembers the last local day EZFocus planned quizzes for, so a day is planned once.
-- Supabase dashboard > SQL Editor > New query > paste > Run.
alter table public.profiles add column if not exists last_scheduled_on date;
