import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { EXAM_MODE_DAYS } from "@/lib/config";
import { localNow } from "@/lib/study-times";
import { requireUser } from "@/lib/supabase/server";
import { addDays, currentWeek, formatWeek } from "@/lib/weeks";
import { addExam } from "../actions";

export const metadata: Metadata = { title: "Add an exam | EZFocus" };

const WEEKS_AHEAD = 4;

export default async function NewExamPage({ params }: PageProps<"/courses/[id]/exams/new">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const { supabase, user } = await requireUser();
  const [profile, course, topics] = await Promise.all([
    supabase.from("profiles").select("timezone").eq("id", user.id).single(),
    supabase.from("courses").select("name").eq("id", id).maybeSingle(),
    supabase.from("topics").select("week_start").eq("course_id", id),
  ]);
  if (profile.error) throw profile.error;
  if (course.error) throw course.error;
  if (topics.error) throw topics.error;
  if (!course.data) notFound();

  const { timezone } = profile.data;
  const thisWeek = currentWeek(timezone);
  const withMaterial = new Set<string>(topics.data.map((topic) => topic.week_start));
  // Upcoming weeks are listed too, because their material can be added later.
  const upcoming = Array.from({ length: WEEKS_AHEAD + 1 }, (_, i) => addDays(thisWeek, i * 7));
  const weeks = [...new Set([...withMaterial, ...upcoming])].sort();

  return (
    <>
      <p className="break-words text-muted">{course.data.name}</p>
      <h1 className="mt-1 text-3xl font-bold">Add an exam</h1>
      <div className="card mt-6">
        <ActionForm action={addExam.bind(null, id)} submitLabel="Add exam" pendingLabel="Adding…">
          <label className="label">
            Exam name
            <input
              className="field font-normal"
              name="title"
              placeholder="Midterm"
              maxLength={100}
              autoComplete="off"
              required
            />
          </label>
          <label className="label">
            Exam date
            <input
              className="field font-normal"
              type="date"
              name="exam_date"
              min={addDays(localNow(timezone).date, EXAM_MODE_DAYS)}
              aria-describedby="date-hint"
              required
            />
            <span id="date-hint" className="mt-1.5 block font-normal text-muted">
              At least {EXAM_MODE_DAYS} days away, so there&apos;s time to practice.
            </span>
          </label>
          <fieldset>
            <legend className="label">Weeks it covers</legend>
            <div className="mt-1.5 space-y-2">
              {weeks.map((week) => (
                <label
                  key={week}
                  className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-2 has-checked:border-primary has-checked:bg-soft"
                >
                  <input
                    type="checkbox"
                    name="weeks"
                    value={week}
                    defaultChecked={withMaterial.has(week)}
                    className="size-5 shrink-0 accent-primary"
                  />
                  <span>{formatWeek(week)}</span>
                  {!withMaterial.has(week) && (
                    <span className="ml-auto text-right text-muted">No material yet</span>
                  )}
                </label>
              ))}
            </div>
          </fieldset>
        </ActionForm>
      </div>
      <Link
        href={`/courses/${id}`}
        className="mt-4 inline-block py-2 font-semibold text-primary underline"
      >
        Back to course
      </Link>
    </>
  );
}
