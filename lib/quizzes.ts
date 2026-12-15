import type { SupabaseClient } from "@supabase/supabase-js";
import {
  EXAM_MODE_DAYS,
  EXAM_QUIZ_SIZE,
  MAX_TRUE_FALSE_PER_WEEKLY_QUIZ,
  WEEKLY_QUIZ_SIZE,
} from "./config";
import { isTrueFalse, pickExamQuestions, pickQuestions } from "./pick-questions";
import { addDays } from "./weeks";

// These take the student's id because the cron tick runs without row level security.

export const OPEN_STATUSES = ["due", "in_progress", "missed"];

type Topic = { id: string; course_id: string };
type NamedTopic = Topic & { name: string };

// Topics from one week that have saved questions.
export async function getWeekTopics(
  supabase: SupabaseClient,
  userId: string,
  week: string,
): Promise<NamedTopic[]> {
  const { data, error } = await supabase
    .from("topics")
    .select("id, course_id, name, questions!inner(id)")
    .eq("user_id", userId)
    .eq("week_start", week)
    .limit(1, { referencedTable: "questions" });
  if (error) throw error;
  return data.map(({ id, course_id, name }) => ({ id, course_id, name }));
}

// The topic with the fewest quizzes so far. Ties are broken at random.
export async function pickTopic(supabase: SupabaseClient, userId: string, topics: NamedTopic[]) {
  const { data, error } = await supabase
    .from("quizzes")
    .select("topic_id")
    .eq("user_id", userId)
    .in("topic_id", topics.map(({ id }) => id));
  if (error) throw error;

  const ranked = topics.map((topic) => ({
    topic,
    order: data.filter((quiz) => quiz.topic_id === topic.id).length + Math.random(),
  }));
  return ranked.sort((a, b) => a.order - b.order)[0].topic;
}

type QuizOptions = {
  retry?: { id: string; question_ids: string[] };
  scheduledFor?: Date;
};

// Saves a quiz for now, or for later when `scheduledFor` is set.
async function insertQuiz(
  supabase: SupabaseClient,
  values: {
    user_id: string;
    course_id: string;
    kind: "weekly" | "exam";
    topic_id?: string;
    exam_id?: string;
    question_ids: string[];
  },
  { retry, scheduledFor }: QuizOptions,
): Promise<string> {
  const { data, error } = await supabase
    .from("quizzes")
    .insert({
      ...values,
      retry_of: retry?.id ?? null,
      ...(scheduledFor
        ? { status: "scheduled", scheduled_for: scheduledFor.toISOString() }
        : { status: "due", notified_at: new Date().toISOString() }),
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

const createdAt = (quiz: unknown) => (quiz as { created_at: string }).created_at;

// Uses saved questions only, never Gemini.
export async function createWeeklyQuiz(
  supabase: SupabaseClient,
  userId: string,
  topic: Topic,
  options: QuizOptions = {},
) {
  const { data: questions, error } = await supabase
    .from("questions")
    .select("id, choices")
    .eq("user_id", userId)
    .eq("topic_id", topic.id);
  if (error) throw error;
  if (questions.length === 0) throw new Error("This topic has no questions");

  const questionIds = questions.map((question) => question.id as string);
  const { data: answers, error: answersError } = await supabase
    .from("quiz_answers")
    .select("question_id, is_correct, quizzes(created_at)")
    .eq("user_id", userId)
    .in("question_id", questionIds);
  if (answersError) throw answersError;

  return insertQuiz(
    supabase,
    {
      user_id: userId,
      course_id: topic.course_id,
      kind: "weekly",
      topic_id: topic.id,
      question_ids: pickQuestions(
        questionIds,
        answers.map(({ question_id, is_correct, quizzes }) => ({
          question_id,
          is_correct,
          answered_at: createdAt(quizzes),
        })),
        WEEKLY_QUIZ_SIZE,
        options.retry?.question_ids,
        {
          ids: questions.filter(({ choices }) => isTrueFalse(choices)).map(({ id }) => id),
          max: MAX_TRUE_FALSE_PER_WEEKLY_QUIZ,
        },
      ),
    },
    options,
  );
}

export type Exam = { id: string; course_id: string; weeks: string[] };

// Saved questions from the weeks an exam covers.
async function getExamQuestions(
  supabase: SupabaseClient,
  userId: string,
  exam: Exam,
  limit = 1000,
) {
  const { data, error } = await supabase
    .from("questions")
    .select("id, topic_id, topics!inner(course_id, week_start)")
    .eq("user_id", userId)
    .eq("topics.course_id", exam.course_id)
    .in("topics.week_start", exam.weeks)
    .limit(limit);
  if (error) throw error;
  return data.map(({ id, topic_id }) => ({ id: id as string, topic_id: topic_id as string }));
}

// The nearest exam per course that is close enough for exam mode and has questions.
export async function getActiveExams(supabase: SupabaseClient, userId: string, today: string) {
  const { data, error } = await supabase
    .from("exams")
    .select("id, course_id, weeks")
    .eq("user_id", userId)
    .gte("exam_date", today)
    .lte("exam_date", addDays(today, EXAM_MODE_DAYS))
    .order("exam_date");
  if (error) throw error;

  const active = new Map<string, Exam>();
  for (const exam of data as Exam[]) {
    if (active.has(exam.course_id)) continue;
    const questions = await getExamQuestions(supabase, userId, exam, 1);
    if (questions.length > 0) active.set(exam.course_id, exam);
  }
  return active;
}

// Returns null when the exam's weeks have no saved questions yet.
export async function createExamQuiz(
  supabase: SupabaseClient,
  userId: string,
  exam: Exam,
  options: QuizOptions = {},
) {
  const questions = await getExamQuestions(supabase, userId, exam);
  if (questions.length === 0) return null;

  const { data: answers, error } = await supabase
    .from("quiz_answers")
    .select("question_id, is_correct, questions!inner(topic_id), quizzes!inner(created_at, course_id)")
    .eq("user_id", userId)
    .eq("quizzes.course_id", exam.course_id);
  if (error) throw error;

  return insertQuiz(
    supabase,
    {
      user_id: userId,
      course_id: exam.course_id,
      kind: "exam",
      exam_id: exam.id,
      question_ids: pickExamQuestions(
        questions,
        answers.map(({ question_id, is_correct, questions, quizzes }) => ({
          question_id,
          is_correct,
          topic_id: (questions as unknown as { topic_id: string }).topic_id,
          answered_at: createdAt(quizzes),
        })),
        EXAM_QUIZ_SIZE,
        options.retry?.question_ids,
      ),
    },
    options,
  );
}
