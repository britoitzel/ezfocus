import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/supabase/server";
import { formatWeek } from "@/lib/weeks";

export const metadata: Metadata = { title: "Course | EZFocus" };

const STATUS: Record<string, { label: string; className: string }> = {
  uploaded: { label: "Not started", className: "bg-page text-muted" },
  processing: { label: "Processing", className: "bg-page text-muted" },
  ready: { label: "Ready", className: "bg-soft text-primary-dark" },
  failed: { label: "Needs another try", className: "bg-[#fbeedd] text-[#6b3f0c]" },
};

export default async function CoursePage({ params }: PageProps<"/courses/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const { supabase } = await requireUser();
  const [course, materials] = await Promise.all([
    supabase.from("courses").select("name").eq("id", id).maybeSingle(),
    supabase
      .from("materials")
      .select("id, title, week_start, status")
      .eq("course_id", id)
      .order("week_start", { ascending: false })
      .order("created_at"),
  ]);
  if (course.error) throw course.error;
  if (materials.error) throw materials.error;
  if (!course.data) notFound();

  const weeks = [...new Set(materials.data.map((material) => material.week_start))];

  return (
    <>
      <h1 className="text-3xl font-bold break-words">{course.data.name}</h1>
      {weeks.length === 0 && (
        <p className="mt-2 text-muted">
          No material yet. Add this week&apos;s slides or notes and we&apos;ll write the questions.
        </p>
      )}
      <Link href={`/materials/new?course=${id}`} className="btn mt-6 w-full sm:w-auto">
        Add class material
      </Link>
      {weeks.map((week) => (
        <section key={week} className="mt-8">
          <h2 className="font-bold">{formatWeek(week)}</h2>
          <ul className="mt-2 divide-y divide-line rounded-2xl border border-line bg-white">
            {materials.data
              .filter((material) => material.week_start === week)
              .map((material) => (
                <li key={material.id}>
                  <Link
                    href={`/materials/${material.id}`}
                    className="flex min-h-14 items-center justify-between gap-4 px-5 py-3 hover:text-primary"
                  >
                    <span className="min-w-0 font-semibold break-words">{material.title}</span>
                    <span
                      className={`shrink-0 rounded-lg px-2.5 py-1 text-base ${STATUS[material.status].className}`}
                    >
                      {STATUS[material.status].label}
                    </span>
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      ))}
      <Link
        href="/courses"
        className="mt-6 block w-fit py-2 font-semibold text-primary underline"
      >
        Back to courses
      </Link>
    </>
  );
}
