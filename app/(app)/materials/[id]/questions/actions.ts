"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/action-form";
import { isTrueFalse } from "@/lib/pick-questions";
import { regradeQuestion } from "@/lib/quizzes";
import { requireUser } from "@/lib/supabase/server";

const textField = (max: number) => z.string().trim().min(1).max(max);

const editSchema = z.object({
  prompt: textField(1000),
  explanation: textField(1000),
  choices: z.array(textField(500)),
  correct_index: z.coerce.number().int().min(0),
});

export async function updateQuestion(
  id: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { supabase } = await requireUser();
  const failed = { error: "Your changes didn't save. Please try again." };
  if (!z.uuid().safeParse(id).success) return failed;

  // Row level security means this only finds the student's own question.
  const { data: question, error } = await supabase
    .from("questions")
    .select("choices")
    .eq("id", id)
    .maybeSingle();
  if (error || !question) return failed;

  const parsed = editSchema.safeParse({
    prompt: formData.get("prompt"),
    explanation: formData.get("explanation"),
    // True/false choices never change, only which one is correct.
    choices: isTrueFalse(question.choices) ? question.choices : formData.getAll("choices"),
    correct_index: formData.get("correct_index") ?? -1,
  });
  if (!parsed.success) {
    return { error: "Fill in every box, keep them short, and mark the correct answer." };
  }
  const { choices, correct_index } = parsed.data;
  if (choices.length !== question.choices.length || correct_index >= choices.length) return failed;
  if (new Set(choices.map((choice) => choice.toLowerCase())).size !== choices.length) {
    return { error: "Make each choice different." };
  }

  try {
    const { error } = await supabase.from("questions").update(parsed.data).eq("id", id);
    if (error) throw error;
    await regradeQuestion(supabase, id, correct_index);
  } catch (error) {
    console.error("Saving a question failed", error);
    return failed;
  }
  revalidatePath("/", "layout");
  return { message: "Saved." };
}
