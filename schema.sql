-- EZFocus database setup.
-- Supabase dashboard > SQL Editor > New query > paste everything > Run. Run it once.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  timezone text not null default 'America/Los_Angeles',
  study_start time not null default '10:00',
  study_end time not null default '20:00',
  study_days int[] not null default '{0,1,2,3,4,5,6}', -- 0 = Sunday
  quizzes_per_day int not null default 3 check (quizzes_per_day between 1 and 6),
  created_at timestamptz not null default now(),
  check (study_end > study_start)
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

-- week_start is always the Monday of that week.
create table public.materials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  week_start date not null,
  title text not null,
  storage_path text, -- null when the student pasted text
  extracted_text text,
  status text not null default 'uploaded'
    check (status in ('uploaded','processing','ready','failed')),
  error text,
  created_at timestamptz not null default now()
);

create table public.topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  week_start date not null,
  name text not null,
  unique (course_id, week_start, name)
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  material_id uuid references public.materials(id) on delete cascade,
  prompt text not null,
  choices jsonb not null check (jsonb_array_length(choices) = 4),
  correct_index int not null check (correct_index between 0 and 3),
  explanation text not null,
  created_at timestamptz not null default now()
);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  exam_date date not null,
  weeks date[] not null, -- the week_start values the exam covers
  created_at timestamptz not null default now()
);

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  kind text not null check (kind in ('weekly','exam')),
  topic_id uuid references public.topics(id) on delete cascade, -- weekly quizzes
  exam_id uuid references public.exams(id) on delete cascade,   -- exam quizzes
  retry_of uuid references public.quizzes(id) on delete set null,
  question_ids uuid[] not null default '{}',
  status text not null default 'scheduled'
    check (status in ('scheduled','due','in_progress','completed','missed')),
  scheduled_for timestamptz not null default now(),
  notified_at timestamptz,
  score numeric check (score between 0 and 100),
  passed boolean,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'weekly' and topic_id is not null) or (kind = 'exam' and exam_id is not null))
);

create table public.quiz_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  selected_index int not null check (selected_index between 0 and 3),
  is_correct boolean not null,
  unique (quiz_id, question_id)
);

create table public.teach_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  messages jsonb not null default '[]', -- [{role: 'ai_student' | 'teacher', text}]
  status text not null default 'active' check (status in ('active','graded')),
  score numeric check (score between 0 and 100),
  feedback jsonb, -- {summary, strengths[], improvements[]}
  created_at timestamptz not null default now()
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index on public.questions (topic_id);
create index on public.quizzes (status, scheduled_for);
create index on public.quizzes (user_id, topic_id, completed_at desc);
create index on public.quiz_answers (question_id);

-- Every student can see and change only their own rows.
alter table public.profiles enable row level security;
create policy "own profile" on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['courses','materials','topics','questions','exams',
    'quizzes','quiz_answers','teach_sessions','push_subscriptions']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;

-- Create a profile automatically at sign-up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Private file storage. Files are saved as <user id>/<file name>.
insert into storage.buckets (id, name, public, file_size_limit)
values ('materials', 'materials', false, 20971520); -- 20 MB per file

create policy "own files" on storage.objects for all to authenticated
  using (bucket_id = 'materials' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'materials' and (storage.foldername(name))[1] = (select auth.uid())::text);
