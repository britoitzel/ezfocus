-- Run once. Questions written before this fix can have the wrong answer marked correct.
-- This PERMANENTLY deletes every saved question, topic, quiz and score, for all accounts.
-- It keeps accounts, courses, exams, files and material text.
-- Afterwards, open each material and click "Try again" to write new questions.
begin;

delete from public.quizzes;  -- also deletes their answers
delete from public.topics;   -- also deletes their questions

update public.materials
set status = 'failed',
    error = 'We improved how questions are written. Try again to get a fresh set.'
where status = 'ready';

-- Lets today be planned again once there are new questions.
update public.profiles set last_scheduled_on = null;

commit;
