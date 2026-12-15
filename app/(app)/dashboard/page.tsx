import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Today | EZFocus" };

function formatTime(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2000, 0, 1, hours, minutes)));
}

export default async function DashboardPage() {
  const { supabase, user } = await requireUser();
  const [profile, courses] = await Promise.all([
    supabase
      .from("profiles")
      .select("study_start, study_end, quizzes_per_day, timezone")
      .eq("id", user.id)
      .single(),
    supabase.from("courses").select("id", { count: "exact", head: true }),
  ]);
  if (profile.error) throw profile.error;
  if (courses.error) throw courses.error;

  const { study_start, study_end, quizzes_per_day, timezone } = profile.data;
  const count = courses.count ?? 0;

  return (
    <>
      <h1 className="text-3xl font-bold">Today</h1>
      <section className="card mt-6">
        {count === 0 ? (
          <>
            <h2 className="text-xl font-bold">Start with one course</h2>
            <p className="mt-1 text-muted">Add a class you&apos;re taking. You can add more later.</p>
            <Link href="/courses/new" className="btn mt-5 w-full sm:w-auto">
              Add a course
            </Link>
          </>
        ) : (
          <>
            <h2 className="text-xl font-bold">No quizzes right now</h2>
            <p className="mt-1 text-muted">
              You have {count} {count === 1 ? "course" : "courses"} set up.
            </p>
            <Link href="/materials/new" className="btn mt-5 w-full sm:w-auto">
              Add class material
            </Link>
          </>
        )}
      </section>
      <section className="mt-8">
        <h2 className="font-bold">Your study plan</h2>
        <p className="mt-1 text-muted">
          {quizzes_per_day} {quizzes_per_day === 1 ? "quiz" : "quizzes"} a day, between{" "}
          {formatTime(study_start)} and {formatTime(study_end)} ({timezone.replaceAll("_", " ")})
        </p>
        <Link href="/settings" className="inline-block py-2 font-semibold text-primary underline">
          Change study plan
        </Link>
      </section>
    </>
  );
}
