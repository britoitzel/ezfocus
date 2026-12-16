import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { QuestionCard, type ReviewQuestion } from "./question-card";

export const metadata: Metadata = { title: "Review questions | EZFocus" };

export default async function ReviewQuestionsPage({
  params,
}: PageProps<"/materials/[id]/questions">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const { supabase } = await requireUser();
  const [material, questions] = await Promise.all([
    supabase.from("materials").select("title").eq("id", id).maybeSingle(),
    supabase
      .from("questions")
      .select("id, prompt, choices, correct_index, explanation, topics(name)")
      .eq("material_id", id)
      .order("id"),
  ]);
  if (material.error) throw material.error;
  if (questions.error) throw questions.error;
  if (!material.data) notFound();

  const topics = new Map<string, ReviewQuestion[]>();
  for (const { topics: topic, ...question } of questions.data) {
    const { name } = topic as unknown as { name: string };
    topics.set(name, [...(topics.get(name) ?? []), question]);
  }

  return (
    <>
      <p className="break-words text-muted">{material.data.title}</p>
      <h1 className="mt-1 text-3xl font-bold">Review questions</h1>
      <p className="mt-2 text-muted">
        AI wrote these, so some may be wrong. Fix anything that doesn&apos;t match your class
        material. If you change a correct answer, your past scores update too.
      </p>
      {topics.size === 0 && <p className="card mt-6">There are no questions here yet.</p>}
      {[...topics].sort().map(([name, list]) => (
        <section key={name} className="mt-8">
          <h2 className="text-xl font-bold break-words">{name}</h2>
          <ul className="mt-3 space-y-4">
            {list
              .sort((a, b) => b.choices.length - a.choices.length)
              .map((question) => (
                <QuestionCard key={question.id} question={question} />
              ))}
          </ul>
        </section>
      ))}
      <Link
        href={`/materials/${id}`}
        className="mt-6 block w-fit py-2 font-semibold text-primary underline"
      >
        Back to material
      </Link>
    </>
  );
}
