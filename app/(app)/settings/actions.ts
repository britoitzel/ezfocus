"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/components/action-form";
import { requireUser } from "@/lib/supabase/server";
import { isValidTimezone } from "@/lib/timezone";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function saveSettings(_: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();

  const study_start = String(formData.get("study_start") ?? "").slice(0, 5);
  const study_end = String(formData.get("study_end") ?? "").slice(0, 5);
  const timezone = String(formData.get("timezone") ?? "");
  const quizzes_per_day = Number(formData.get("quizzes_per_day"));
  const study_days = [0, 1, 2, 3, 4, 5, 6].filter((day) =>
    formData.getAll("study_days").includes(String(day)),
  );

  if (!TIME.test(study_start) || !TIME.test(study_end)) {
    return { error: "Choose a start and end time." };
  }
  if (study_end <= study_start) {
    return { error: "Your end time needs to be later than your start time." };
  }
  if (study_days.length === 0) return { error: "Pick at least one study day." };
  if (!isValidTimezone(timezone)) return { error: "Choose a timezone from the list." };
  if (!Number.isInteger(quizzes_per_day) || quizzes_per_day < 1 || quizzes_per_day > 6) {
    return { error: "Choose between 1 and 6 quizzes a day." };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ study_start, study_end, study_days, timezone, quizzes_per_day })
    .eq("id", user.id);
  if (error) return { error: "Your settings didn't save. Please try again." };

  revalidatePath("/", "layout");
  return { message: "Saved. Your study plan is up to date." };
}

export async function saveDetectedTimezone(timezone: string) {
  const { supabase, user } = await requireUser();
  if (user.user_metadata.timezone_set || !isValidTimezone(timezone)) return;

  const { error } = await supabase.from("profiles").update({ timezone }).eq("id", user.id);
  if (error) return;
  // Remember it, so a timezone chosen later in settings is never overwritten.
  await supabase.auth.updateUser({ data: { timezone_set: true } });
  revalidatePath("/", "layout");
}
