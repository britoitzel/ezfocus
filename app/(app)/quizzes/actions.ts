"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/action-form";
import { PASS_SCORE, SNOOZE_MINUTES } from "@/lib/config";
import { sendQuizPush } from "@/lib/push";
import {
  createExamQuiz,
  createWeeklyQuiz,
  getWeekTopics,
  OPEN_STATUSES,
  pickTopic,
  type Exam,
} from "@/lib/quizzes";
import { requireUser } from "@/lib/supabase/server";
import { currentWeek } from "@/lib/weeks";

const START_FAILED = "Your quiz didn't start. Please try again.";

export async function quizMeNow(): Promise<FormState> {
  const { supabase, user } = await requireUser();
  let quizId: string;
  try {
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("timezone")
      .eq("id", user.id)
      .single();
    if (error) throw error;

    const topics = await getWeekTopics(supabase, user.id, currentWeek(profile.timezone));
    if (topics.length === 0) return { error: "Add this week's material first, then try again." };
    const topic = await pickTopic(supabase, user.id, topics);
    quizId = await createWeeklyQuiz(supabase, user.id, topic);
    await sendQuizPush(supabase, user.id, { id: quizId, topic: topic.name });
  } catch (error) {
    console.error("Starting a quiz failed", error);
    return { error: START_FAILED };
  }
  revalidatePath("/", "layout");
  redirect(`/quizzes/${quizId}`);
}

export async function retryQuiz(quizId: string): Promise<FormState> {
  const { supabase, user } = await requireUser();
  if (!z.uuid().safeParse(quizId).success) return { error: START_FAILED };
  let retryId: string;
  try {
    const { data: quiz, error } = await supabase
      .from("quizzes")
      .select("id, kind, topic_id, course_id, question_ids, exams(id, course_id, weeks)")
      .eq("id", quizId)
      .eq("status", "completed")
      .eq("passed", false)
      .maybeSingle();
    if (error) throw error;
    if (!quiz) return { error: START_FAILED };

    // Reopen a retry that was already started instead of making another.
    const { data: open, error: openError } = await supabase
      .from("quizzes")
      .select("id")
      .eq("retry_of", quizId)
      .in("status", OPEN_STATUSES)
      .limit(1);
    if (openError) throw openError;
    const newId =
      open[0]?.id ??
      (quiz.kind === "exam"
        ? await createExamQuiz(supabase, user.id, quiz.exams as unknown as Exam, { retry: quiz })
        : await createWeeklyQuiz(
            supabase,
            user.id,
            { id: quiz.topic_id, course_id: quiz.course_id },
            { retry: quiz },
          ));
    if (!newId) return { error: START_FAILED };
    retryId = newId;
  } catch (error) {
    console.error("Starting a retry failed", error);
    return { error: START_FAILED };
  }
  revalidatePath("/", "layout");
  redirect(`/quizzes/${retryId}`);
}

// Moves a due quiz to later. The cron tick brings it back with a new push.
export async function snoozeQuiz(quizId: string): Promise<FormState> {
  const { supabase } = await requireUser();
  const failed = { error: "That didn't snooze. Please try again." };
  if (!z.uuid().safeParse(quizId).success) return failed;

  const { error } = await supabase
    .from("quizzes")
    .update({
      status: "scheduled",
      scheduled_for: new Date(Date.now() + SNOOZE_MINUTES * 60_000).toISOString(),
      notified_at: null,
    })
    .eq("id", quizId)
    .eq("status", "due");
  if (error) return failed;
  revalidatePath("/", "layout");
  return {};
}

const answerSchema = z.object({
  quizId: z.uuid(),
  questionId: z.uuid(),
  selectedIndex: z.number().int().min(0).max(3),
});

const SAVE_FAILED = "That answer didn't save. Please try again.";

// Saves one answer, and grades the quiz once every question is answered.
export async function answerQuestion(
  input: z.infer<typeof answerSchema>,
): Promise<{ error?: string }> {
  const { supabase } = await requireUser();
  const parsed = answerSchema.safeParse(input);
  if (!parsed.success) return { error: SAVE_FAILED };
  const { quizId, questionId, selectedIndex } = parsed.data;

  try {
    const [quiz, question] = await Promise.all([
      supabase.from("quizzes").select("question_ids, status").eq("id", quizId).single(),
      supabase.from("questions").select("correct_index, choices").eq("id", questionId).single(),
    ]);
    if (quiz.error) throw quiz.error;
    if (question.error) throw question.error;
    const { question_ids, status } = quiz.data;

    if (status === "completed") {
      // Finished in another tab. Show the results.
      revalidatePath("/", "layout");
      return {};
    }
    if (
      !OPEN_STATUSES.includes(status) ||
      !question_ids.includes(questionId) ||
      selectedIndex >= question.data.choices.length // True/false has only 2 choices.
    ) {
      return { error: SAVE_FAILED };
    }

    // The first answer counts, so sending the same one twice is harmless.
    const { error: answerError } = await supabase.from("quiz_answers").upsert(
      {
        quiz_id: quizId,
        question_id: questionId,
        selected_index: selectedIndex,
        is_correct: selectedIndex === question.data.correct_index,
      },
      { onConflict: "quiz_id,question_id", ignoreDuplicates: true },
    );
    if (answerError) throw answerError;

    const { data: answers, error: answersError } = await supabase
      .from("quiz_answers")
      .select("is_correct")
      .eq("quiz_id", quizId);
    if (answersError) throw answersError;

    const done = answers.length >= question_ids.length;
    const correct = answers.filter((answer) => answer.is_correct).length;
    const score = Math.round((correct / question_ids.length) * 100);
    const { error: updateError } = await supabase
      .from("quizzes")
      .update(
        done
          ? {
              status: "completed",
              score,
              passed: score >= PASS_SCORE,
              completed_at: new Date().toISOString(),
            }
          : { status: "in_progress" },
      )
      .eq("id", quizId)
      .in("status", OPEN_STATUSES);
    if (updateError) throw updateError;

    if (done) revalidatePath("/", "layout"); // Swaps the quiz for its results.
    return {};
  } catch (error) {
    console.error("Saving an answer failed", error);
    return { error: SAVE_FAILED };
  }
}
