import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionButton } from "@/components/action-button";
import { EXAM_MODE_DAYS } from "@/lib/config";
import { localNow } from "@/lib/study-times";
import { requireUser } from "@/lib/supabase/server";
import { addDays, formatWeek } from "@/lib/weeks";
import { startExamQuiz } from "./exams/actions";

export const metadata: Metadata = { title: "Course | EZFocus" };

const STATUS: Record<string, { label: string; className: string }> = {
  uploaded: { label: "Not started", className: "bg-page text-muted" },
  processing: { label: "Processing", className: "bg-page text-muted" },
  ready: { label: "Ready", className: "bg-soft text-primary-dark" },
  failed: { label: "Needs another try", className: "bg-[#fbeedd] text-[#6b3f0c]" },
};

const formatExamDate = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export default async function CoursePage({ params }: PageProps<"/courses/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const { supabase, user } = await requireUser();
  const [course, materials, exams, profile] = await Promise.all([
    supabase.from("courses").select("name").eq("id", id).maybeSingle(),
    supabase
      .from("materials")
      .select("id, title, week_start, status")
      .eq("course_id", id)
      .order("week_start", { ascending: false })
      .order("created_at"),
    supabase.from("exams").select("id, title, exam_date").eq("course_id", id).order("exam_date"),
    supabase.from("profiles").select("timezone").eq("id", user.id).single(),
  ]);
  if (course.error) throw course.error;
  if (materials.error) throw materials.error;
  if (exams.error) throw exams.error;
  if (profile.error) throw profile.error;
  if (!course.data) notFound();

  const today = localNow(profile.data.timezone).date;
  const upcomingExams = exams.data.filter((exam) => exam.exam_date >= today);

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
      {weeks.length > 0 && (
        <section className="mt-8">
          <h2 className="text-xl font-bold">Exams</h2>
          {upcomingExams.map((exam) => (
            <div key={exam.id} className="card mt-3">
              <h3 className="text-lg font-bold break-words">{exam.title}</h3>
              <p className="mt-1 mb-4 text-muted">
                {formatExamDate.format(new Date(`${exam.exam_date}T00:00:00Z`))}.{" "}
                {exam.exam_date <= addDays(today, EXAM_MODE_DAYS)
                  ? "Exam mode is on, so your scheduled quizzes are now exam practice."
                  : `Exam mode starts ${formatExamDate.format(
                      new Date(`${addDays(exam.exam_date, -EXAM_MODE_DAYS)}T00:00:00Z`),
                    )}. You can practice any time.`}
              </p>
              <ActionButton
                action={startExamQuiz.bind(null, exam.id)}
                label="Practice for this exam"
                pendingLabel="Getting your quiz…"
                quiet
              />
            </div>
          ))}
          <Link
            href={`/courses/${id}/exams/new`}
            className="mt-2 inline-block py-2 font-semibold text-primary underline"
          >
            Add an exam
          </Link>
        </section>
      )}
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
        href={`/courses/${id}/edit`}
        className="mt-6 block w-fit py-2 font-semibold text-primary underline"
      >
        Rename or delete course
      </Link>
      <Link
        href="/courses"
        className=" block w-fit py-2 font-semibold text-primary underline"
      >
        Back to courses
      </Link>
    </>
  );
}
