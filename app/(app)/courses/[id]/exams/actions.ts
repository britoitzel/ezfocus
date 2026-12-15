"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/action-form";
import { EXAM_MODE_DAYS } from "@/lib/config";
import { createExamQuiz, type Exam } from "@/lib/quizzes";
import { localNow } from "@/lib/study-times";
import { requireUser } from "@/lib/supabase/server";
import { addDays, isWeekStart } from "@/lib/weeks";

export async function addExam(
  courseId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const title = String(formData.get("title") ?? "").trim();
  const exam_date = String(formData.get("exam_date") ?? "");
  const weeks = [...new Set(formData.getAll("weeks").map(String))].sort();

  if (!title) return { error: "Give your exam a name." };
  if (title.length > 100) return { error: "Keep the name under 100 characters." };
  if (!z.iso.date().safeParse(exam_date).success) return { error: "Choose the exam date." };
  if (weeks.length === 0) return { error: "Pick at least one week the exam covers." };
  if (weeks.length > 60 || !weeks.every(isWeekStart)) {
    return { error: "Choose the weeks from the list." };
  }

  // Row level security means this only finds the student's own course.
  const [profile, course] = await Promise.all([
    supabase.from("profiles").select("timezone").eq("id", user.id).single(),
    supabase.from("courses").select("id").eq("id", courseId).maybeSingle(),
  ]);
  if (profile.error || !course.data) {
    return { error: "Your exam didn't save. Please try again." };
  }
  if (exam_date < addDays(localNow(profile.data.timezone).date, EXAM_MODE_DAYS)) {
    return { error: `Choose a date at least ${EXAM_MODE_DAYS} days from today.` };
  }

  const { error } = await supabase
    .from("exams")
    .insert({ course_id: courseId, title, exam_date, weeks });
  if (error) return { error: "Your exam didn't save. Please try again." };

  revalidatePath("/", "layout");
  redirect(`/courses/${courseId}`);
}

export async function startExamQuiz(examId: string): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const failed = { error: "Your practice didn't start. Please try again." };
  if (!z.uuid().safeParse(examId).success) return failed;

  let quizId: string | null;
  try {
    const { data: exam, error } = await supabase
      .from("exams")
      .select("id, course_id, weeks")
      .eq("id", examId)
      .single();
    if (error) throw error;
    quizId = await createExamQuiz(supabase, user.id, exam as Exam);
  } catch (error) {
    console.error("Starting exam practice failed", error);
    return failed;
  }
  if (!quizId) return { error: "Add material for one of this exam's weeks first." };
  revalidatePath("/", "layout");
  redirect(`/quizzes/${quizId}`);
}
