"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { requireUser } from "@/lib/supabase/server";

export async function addCourse(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase } = await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Give your course a name." };
  if (name.length > 100) return { error: "Keep the name under 100 characters." };

  // user_id is filled in by the database from the signed-in user.
  const { error } = await supabase.from("courses").insert({ name });
  if (error) return { error: "Your course didn't save. Please try again." };

  revalidatePath("/", "layout");
  redirect("/courses");
}
