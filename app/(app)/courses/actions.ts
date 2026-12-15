"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/action-form";
import { requireUser } from "@/lib/supabase/server";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Give your course a name.")
  .max(100, "Keep the name under 100 characters.");

export async function addCourse(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const parsed = nameSchema.safeParse(formData.get("name") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const name = parsed.data;

  // user_id is filled in by the database from the signed-in user.
  const { error } = await supabase.from("courses").insert({ name });
  if (error) return { error: "Your course didn't save. Please try again." };

  revalidatePath("/", "layout");
  redirect("/courses");
}

export async function renameCourse(
  courseId: string,
  _: FormState,
  formData: FormData,
): Promise<FormState> {
  const { supabase } = await requireUser();
  const parsed = nameSchema.safeParse(formData.get("name") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { data, error } = await supabase
    .from("courses")
    .update({ name: parsed.data })
    .eq("id", courseId)
    .select("id");
  if (error || data.length === 0) return { error: "The new name didn't save. Please try again." };

  revalidatePath("/", "layout");
  redirect(`/courses/${courseId}`);
}

// The database deletes everything that belongs to the course along with it.
export async function deleteCourse(courseId: string): Promise<FormState> {
  const { supabase } = await requireUser();
  const failed = { error: "Your course wasn't deleted. Please try again." };
  if (!z.uuid().safeParse(courseId).success) return failed;

  const { data: files, error: filesError } = await supabase
    .from("materials")
    .select("storage_path")
    .eq("course_id", courseId)
    .not("storage_path", "is", null);
  if (filesError) return failed;
  if (files.length > 0) {
    const { error } = await supabase.storage
      .from("materials")
      .remove(files.map((file) => file.storage_path));
    if (error) return failed;
  }

  const { error } = await supabase.from("courses").delete().eq("id", courseId);
  if (error) return failed;

  revalidatePath("/", "layout");
  redirect("/courses");
}
