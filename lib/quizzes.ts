import type { SupabaseClient } from "@supabase/supabase-js";
import { WEEKLY_QUIZ_SIZE } from "./config";
import { pickQuestions } from "./pick-questions";

export const OPEN_STATUSES = ["due", "in_progress", "missed"];

type Topic = { id: string; course_id: string };

// Topics from one week that have saved questions.
export async function getWeekTopics(supabase: SupabaseClient, week: string): Promise<Topic[]> {
  const { data, error } = await supabase
    .from("topics")
    .select("id, course_id, questions!inner(id)")
    .eq("week_start", week)
    .limit(1, { referencedTable: "questions" });
  if (error) throw error;
  return data.map(({ id, course_id }) => ({ id, course_id }));
}

// The topic with the fewest quizzes so far. Ties are broken at random.
export async function pickTopic(supabase: SupabaseClient, topics: Topic[]) {
  const { data, error } = await supabase
    .from("quizzes")
    .select("topic_id")
    .in("topic_id", topics.map(({ id }) => id));
  if (error) throw error;

  const ranked = topics.map((topic) => ({
    topic,
    order: data.filter((quiz) => quiz.topic_id === topic.id).length + Math.random(),
  }));
  return ranked.sort((a, b) => a.order - b.order)[0].topic;
}

// Creates a quiz that is ready to take now. Uses saved questions only, never Gemini.
export async function createWeeklyQuiz(
  supabase: SupabaseClient,
  topic: Topic,
  retry?: { id: string; question_ids: string[] },
): Promise<string> {
  const { data: questions, error } = await supabase
    .from("questions")
    .select("id")
    .eq("topic_id", topic.id);
  if (error) throw error;
  if (questions.length === 0) throw new Error("This topic has no questions");

  const questionIds = questions.map((question) => question.id as string);
  const { data: answers, error: answersError } = await supabase
    .from("quiz_answers")
    .select("question_id, is_correct, quizzes(created_at)")
    .in("question_id", questionIds);
  if (answersError) throw answersError;

  const { data: quiz, error: quizError } = await supabase
    .from("quizzes")
    .insert({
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
      status: "due",
    })
    .select("id")
    .single();
  if (quizError) throw quizError;
  return quiz.id;
}
