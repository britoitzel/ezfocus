import type { SupabaseClient } from "@supabase/supabase-js";
import { WEEKLY_QUIZ_SIZE } from "./config";
import { pickQuestions } from "./pick-questions";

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

// Creates a quiz for now, or for later when `scheduledFor` is set. Uses saved questions only, never Gemini.
export async function createWeeklyQuiz(
  supabase: SupabaseClient,
  userId: string,
  topic: Topic,
  { retry, scheduledFor }: {
    retry?: { id: string; question_ids: string[] };
    scheduledFor?: Date;
  } = {},
): Promise<string> {
  const { data: questions, error } = await supabase
    .from("questions")
    .select("id")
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

  const { data: quiz, error: quizError } = await supabase
    .from("quizzes")
    .insert({
      user_id: userId,
      course_id: topic.course_id,
      kind: "weekly",
      topic_id: topic.id,
      retry_of: retry?.id ?? null,
      question_ids: pickQuestions(
        questionIds,
        answers.map(({ question_id, is_correct, quizzes }) => ({
          question_id,
          is_correct,
          answered_at: (quizzes as unknown as { created_at: string }).created_at,
        })),
        WEEKLY_QUIZ_SIZE,
        retry?.question_ids,
      ),
      ...(scheduledFor
        ? { status: "scheduled", scheduled_for: scheduledFor.toISOString() }
        : { status: "due", notified_at: new Date().toISOString() }),
    })
    .select("id")
    .single();
  if (quizError) throw quizError;
  return quiz.id;
}
