import type { SupabaseClient } from "@supabase/supabase-js";
import { AI_LIMIT_MESSAGE, MIN_MATERIAL_CHARS } from "./config";
import { extractText } from "./extract-text";
import { createStudySet, InvalidAiOutputError, type StudySet } from "./gemini";

// Longer than the processing route is allowed to run.
const STALLED_AFTER_MS = 6 * 60 * 1000;
const STARTED = "started:";

type ClaimState = { status: string; error: string | null };

// While a material is processing, its error column holds the start time,
// so a run that was cut off can be picked up again.
export function isStalled({ status, error }: ClaimState) {
  if (status !== "processing") return false;
  const started = error?.startsWith(STARTED) ? Date.parse(error.slice(STARTED.length)) : 0;
  return !(Date.now() - started < STALLED_AFTER_MS);
}

// An error whose message is safe to show to the student.
class FriendlyError extends Error {}

const SAVE_FAILED = "Your quiz questions didn't save. Please try again.";

async function loadText(supabase: SupabaseClient, storagePath: string | null) {
  if (!storagePath) throw new FriendlyError("We couldn't find this material. Try pasting the text.");

  const { data: file, error } = await supabase.storage.from("materials").download(storagePath);
  if (error) {
    console.error("Material download failed", error);
    throw new FriendlyError("We couldn't open your file just now. Please try again.");
  }

  let text: string;
  try {
    text = await extractText(new Uint8Array(await file.arrayBuffer()), storagePath);
  } catch (error) {
    console.error("Text extraction failed", error);
    throw new FriendlyError(
      "We couldn't read this file. It may be locked or damaged. Pasting the text works every time.",
    );
  }
  if (text.length < MIN_MATERIAL_CHARS) {
    throw new FriendlyError(
      "We couldn't find enough text in this file. It may be a scan or mostly pictures. Pasting the text works every time.",
    );
  }
  return text;
}

async function saveStudySet(
  supabase: SupabaseClient,
  material: { id: string; course_id: string; week_start: string },
  { topics }: StudySet,
) {
  const { course_id, week_start } = material;
  // A topic with the same name may already exist from other material that week.
  const { data: saved, error } = await supabase
    .from("topics")
    .upsert(
      topics.map(({ name }) => ({ course_id, week_start, name })),
      { onConflict: "course_id,week_start,name" },
    )
    .select("id, name");
  if (error) throw error;

  const topicIds = new Map(saved.map((topic) => [topic.name, topic.id]));
  const { error: questionsError } = await supabase.from("questions").insert(
    topics.flatMap(({ name, questions }) =>
      questions.map((question) => ({
        ...question,
        topic_id: topicIds.get(name),
        material_id: material.id,
      })),
    ),
  );
  if (questionsError) throw questionsError;
}

// Returns false when there is nothing to do or another request is already on it.
export async function processMaterial(supabase: SupabaseClient, id: string) {
  const { data: material, error } = await supabase
    .from("materials")
    .select("id, course_id, week_start, storage_path, extracted_text, status, error")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!material) return false;
  if (!["uploaded", "failed"].includes(material.status) && !isStalled(material)) return false;

  // Claim it, so a double click never makes two Gemini calls.
  const marker = STARTED + new Date().toISOString();
  const claim = supabase
    .from("materials")
    .update({ status: "processing", error: marker })
    .eq("id", id)
    .eq("status", material.status);
  const { data: claimed, error: claimError } = await (
    material.error === null ? claim.is("error", null) : claim.eq("error", material.error)
  ).select("id");
  if (claimError) throw claimError;
  if (claimed.length === 0) return false;

  const finish = async (values: { status: string; error: string | null }) => {
    const { error } = await supabase
      .from("materials")
      .update(values)
      .eq("id", id)
      .eq("error", marker);
    if (error) throw error;
  };

  try {
    let text = material.extracted_text;
    if (!text) {
      text = await loadText(supabase, material.storage_path);
      const { error } = await supabase
        .from("materials")
        .update({ extracted_text: text })
        .eq("id", id);
      if (error) throw new FriendlyError(SAVE_FAILED);
    }

    let studySet: StudySet;
    try {
      studySet = await createStudySet(text);
    } catch (error) {
      if (error instanceof InvalidAiOutputError) {
        throw new FriendlyError("The questions didn't come out right this time. Please try again.");
      }
      console.error("Gemini call failed", error);
      throw new FriendlyError(AI_LIMIT_MESSAGE);
    }

    // Clears questions left behind if an earlier run stopped partway.
    const { error: clearError } = await supabase.from("questions").delete().eq("material_id", id);
    if (clearError) throw clearError;
    await saveStudySet(supabase, material, studySet);
    await finish({ status: "ready", error: null });
  } catch (error) {
    if (!(error instanceof FriendlyError)) console.error("Saving questions failed", error);
    await finish({
      status: "failed",
      error: error instanceof FriendlyError ? error.message : SAVE_FAILED,
    });
  }
  return true;
}
