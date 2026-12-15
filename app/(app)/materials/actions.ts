"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/action-form";
import { MIN_MATERIAL_CHARS } from "@/lib/config";
import { cleanText } from "@/lib/extract-text";
import { deleteMaterial } from "@/lib/materials";
import { requireUser } from "@/lib/supabase/server";
import { isWeekStart } from "@/lib/weeks";

const inputSchema = z.object({
  courseId: z.uuid(),
  week: z.string().refine(isWeekStart),
  title: z.string().trim().min(1).max(200),
  source: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("file"), path: z.string().max(300) }),
    z.object({ kind: z.literal("text"), text: z.string() }),
  ]),
});

export type MaterialInput = z.infer<typeof inputSchema>;

// Saves the material. Its page then starts the processing.
export async function createMaterial(
  input: MaterialInput,
): Promise<{ id: string; error?: never } | { id?: never; error: string }> {
  const { supabase, user } = await requireUser();

  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { error: "Please check the course, week and material, then try again." };
  const { courseId, week, title, source } = parsed.data;

  let content: { storage_path: string } | { extracted_text: string };
  if (source.kind === "file") {
    const [folder, name, ...rest] = source.path.split("/");
    if (folder !== user.id || !/\.(pdf|pptx)$/i.test(name ?? "") || rest.length > 0) {
      return { error: "That file didn't upload correctly. Please choose it again." };
    }
    content = { storage_path: source.path };
  } else {
    const text = cleanText(source.text);
    if (text.length < MIN_MATERIAL_CHARS) {
      return { error: `Add a little more text. We need at least ${MIN_MATERIAL_CHARS} characters to write good questions.` };
    }
    content = { extracted_text: text };
  }

  // Row level security means this only finds the student's own courses.
  const { data: course } = await supabase
    .from("courses")
    .select("id")
    .eq("id", courseId)
    .maybeSingle();
  if (!course) return { error: "We couldn't find that course. Please pick another one." };

  const { data, error } = await supabase
    .from("materials")
    .insert({ course_id: courseId, week_start: week, title, ...content })
    .select("id")
    .single();
  if (error) {
    console.error("Saving material failed", error);
    return { error: "Your material didn't save. Please try again." };
  }

  revalidatePath("/", "layout");
  return { id: data.id };
}

export async function removeMaterial(id: string): Promise<FormState> {
  const { supabase } = await requireUser();
  if (!z.uuid().safeParse(id).success) return { error: "We couldn't find that material." };

  let courseId: string | null;
  try {
    courseId = await deleteMaterial(supabase, id);
  } catch (error) {
    console.error("Deleting material failed", error);
    return { error: "Your material wasn't deleted. Please try again." };
  }
  if (!courseId) {
    return { error: "We're still writing questions for this one. Try again in a few minutes." };
  }
  revalidatePath("/", "layout");
  redirect(`/courses/${courseId}`);
}
