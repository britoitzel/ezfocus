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
    .select("id, title, course_id, week_start, storage_path, extracted_text, status, error")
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
      studySet = await createStudySet(material.title, text);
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

// Deletes a material, its file and its questions. Returns its course id, or
// null while its questions are still being written.
export async function deleteMaterial(supabase: SupabaseClient, id: string) {
  const { data: material, error } = await supabase
    .from("materials")
    .select("course_id, storage_path, status, error")
    .eq("id", id)
    .single();
  if (error) throw error;
  if (material.status === "processing" && !isStalled(material)) return null;

  const [questions, quizzes] = await Promise.all([
    supabase.from("questions").select("id, topic_id").eq("material_id", id),
    supabase
      .from("quizzes")
      .select("id, question_ids")
      .eq("course_id", material.course_id)
      .neq("status", "completed"),
  ]);
  if (questions.error) throw questions.error;
  if (quizzes.error) throw quizzes.error;

  if (material.storage_path) {
    const { error } = await supabase.storage.from("materials").remove([material.storage_path]);
    if (error) throw error;
  }

  // Unfinished quizzes must not keep questions that are about to disappear.
  const deleted = new Set(questions.data.map((question) => question.id));
  for (const quiz of quizzes.data as { id: string; question_ids: string[] }[]) {
    const left = quiz.question_ids.filter((questionId) => !deleted.has(questionId));
    if (left.length === quiz.question_ids.length) continue;
    const { error } =
      left.length > 0
        ? await supabase.from("quizzes").update({ question_ids: left }).eq("id", quiz.id)
        : await supabase.from("quizzes").delete().eq("id", quiz.id);
    if (error) throw error;
  }

  // The database deletes the questions and their answers along with it.
  const { error: deleteError } = await supabase.from("materials").delete().eq("id", id);
  if (deleteError) throw deleteError;

  // Other material from the same week can share a topic, so only remove empty ones.
  const topicIds = [...new Set(questions.data.map((question) => question.topic_id as string))];
  if (topicIds.length > 0) {
    const { data: topics, error } = await supabase
      .from("topics")
      .select("id, questions(id)")
      .in("id", topicIds);
    if (error) throw error;
    const empty = topics.filter((topic) => topic.questions.length === 0).map((topic) => topic.id);
    if (empty.length > 0) {
      const { error } = await supabase.from("topics").delete().in("id", empty);
      if (error) throw error;
    }
  }
  return material.course_id as string;
}
