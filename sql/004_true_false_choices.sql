-- Lets a question have 2 to 4 choices, so true/false questions can be saved.
-- Already run in Supabase. Safe to run again.
begin;

alter table public.questions drop constraint if exists questions_choices_check;
alter table public.questions add constraint questions_choices_check
  check (jsonb_array_length(choices) between 2 and 4);

commit;
