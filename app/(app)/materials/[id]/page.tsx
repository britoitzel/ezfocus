import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ConfirmDelete } from "@/components/confirm-delete";
import { isStalled } from "@/lib/materials";
import { requireUser } from "@/lib/supabase/server";
import { formatWeek } from "@/lib/weeks";
import { removeMaterial } from "../actions";
import { ProcessingStatus, RetryButton } from "./processing";

export const metadata: Metadata = { title: "Class material | EZFocus" };

export default async function MaterialPage({ params }: PageProps<"/materials/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const { supabase } = await requireUser();
  const { data: material, error } = await supabase
    .from("materials")
    .select("id, title, status, error, week_start, storage_path, course_id, courses(name)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!material) notFound();

  const course = material.courses as unknown as { name: string };
  const stalled = isStalled(material);
  const pasteLink = `/materials/new?course=${material.course_id}&week=${material.week_start}&mode=text`;

  return (
    <>
      <p className="break-words text-muted">
        {course.name}, {formatWeek(material.week_start)}
      </p>
      <h1 className="mt-1 text-3xl font-bold break-words">{material.title}</h1>
      <section className="card mt-6">
        {material.status === "ready" ? (
          <ReadyMaterial materialId={material.id} courseId={material.course_id} />
        ) : material.status === "failed" || stalled ? (
          <>
            <h2 className="text-xl font-bold">Not ready yet</h2>
            <p className="notice-error mt-3">
              {stalled
                ? "This is taking longer than it should. Let's start it again."
                : material.error}
            </p>
            <div className="mt-5 flex flex-col gap-3">
              <RetryButton materialId={material.id} />
              {material.storage_path && (
                <Link href={pasteLink} className="btn-quiet">
                  Paste text instead
                </Link>
              )}
            </div>
          </>
        ) : (
          <ProcessingStatus materialId={material.id} status={material.status} />
        )}
      </section>
      <Link
        href={`/courses/${material.course_id}`}
        className="mt-4 block w-fit py-2 font-semibold text-primary underline"
      >
        Back to course
      </Link>
      {(material.status !== "processing" || stalled) && (
        <div className="mt-4">
          <ConfirmDelete
            action={removeMaterial.bind(null, material.id)}
            label="Delete this material"
            title={`Delete ${material.title}?`}
            warning="This deletes its uploaded file and questions, along with your scores on topics that only came from it. It can't be undone."
          />
        </div>
      )}
    </>
  );
}

async function ReadyMaterial({ materialId, courseId }: { materialId: string; courseId: string }) {
  const { supabase } = await requireUser();
  const { data: questions, error } = await supabase
    .from("questions")
    .select("topics(name)")
    .eq("material_id", materialId);
  if (error) throw error;

  const counts = new Map<string, number>();
  for (const question of questions) {
    const { name } = question.topics as unknown as { name: string };
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }

  return (
    <>
      <h2 className="text-xl font-bold">Ready</h2>
      <p className="mt-1 text-muted">
        We saved {questions.length} questions across {counts.size} topics.
      </p>
      <ul className="mt-4 divide-y divide-line">
        {[...counts].map(([name, count]) => (
          <li key={name} className="flex justify-between gap-4 py-3">
            <span className="min-w-0 font-semibold break-words">{name}</span>
            <span className="shrink-0 text-muted">{count} questions</span>
          </li>
        ))}
      </ul>
      <Link href={`/materials/${materialId}/questions`} className="btn mt-5 w-full">
        Review questions
      </Link>
      <Link href={`/materials/new?course=${courseId}`} className="btn-quiet mt-3 w-full">
        Add more material
      </Link>
    </>
  );
}
