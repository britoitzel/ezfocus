import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton } from "@/components/action-button";
import { Notifications } from "@/components/notifications";
import { getWeekTopics, OPEN_STATUSES } from "@/lib/quizzes";
import { requireUser } from "@/lib/supabase/server";
import { currentWeek } from "@/lib/weeks";
import { quizMeNow, snoozeQuiz } from "../quizzes/actions";

export const metadata: Metadata = { title: "Today | EZFocus" };

function formatTime(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2000, 0, 1, hours, minutes)));
}

const QUIZ_NOTE: Record<string, string> = {
  due: "Ready when you are",
  in_progress: "Pick up where you left off",
  missed: "Still here whenever you want it",
};

export default async function DashboardPage() {
  const { supabase, user } = await requireUser();
  const [profile, courses, quizzes] = await Promise.all([
    supabase
      .from("profiles")
      .select("study_start, study_end, quizzes_per_day, timezone")
      .eq("id", user.id)
      .single(),
    supabase.from("courses").select("id", { count: "exact", head: true }),
    supabase
      .from("quizzes")
      .select("id, status, topics(name), exams(title), courses(name)")
      .in("status", OPEN_STATUSES)
      .order("scheduled_for", { ascending: false }),
  ]);
  if (profile.error) throw profile.error;
  if (courses.error) throw courses.error;
  if (quizzes.error) throw quizzes.error;

  const { study_start, study_end, quizzes_per_day, timezone } = profile.data;
  const count = courses.count ?? 0;
  const topics = await getWeekTopics(supabase, user.id, currentWeek(timezone));
  const quizMeNowButton = (quiet: boolean) => (
    <ActionButton
      action={quizMeNow}
      label="Quiz me now"
      pendingLabel="Getting your quiz…"
      quiet={quiet}
    />
  );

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
        ) : quizzes.data.length > 0 ? (
          <>
            <h2 className="text-xl font-bold">Your quizzes</h2>
            <ul className="mt-2 divide-y divide-line">
              {quizzes.data.map((quiz) => {
                const topic = quiz.topics as unknown as { name: string } | null;
                const exam = quiz.exams as unknown as { title: string } | null;
                const course = quiz.courses as unknown as { name: string };
                return (
                  <li key={quiz.id} className="py-4">
                    <div className="min-w-0 break-words">
                      <h3 className="font-semibold">
                        {exam ? `${exam.title} practice` : topic?.name}
                      </h3>
                      <p className="text-muted">{course.name}</p>
                      <p className="text-muted">{QUIZ_NOTE[quiz.status]}</p>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-3">
                      <Link href={`/quizzes/${quiz.id}`} className="btn">
                        {quiz.status === "in_progress" ? "Continue" : "Start"}
                      </Link>
                      {quiz.status === "due" && (
                        <ActionButton
                          action={snoozeQuiz.bind(null, quiz.id)}
                          label="Snooze 30 min"
                          pendingLabel="Snoozing…"
                          quiet
                        />
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {topics.length > 0 && <div className="mt-3">{quizMeNowButton(true)}</div>}
          </>
        ) : topics.length > 0 ? (
          <>
            <h2 className="text-xl font-bold">No quizzes right now</h2>
            <p className="mt-1 mb-5 text-muted">
              Got a few minutes? Try a short quiz on this week&apos;s material.
            </p>
            {quizMeNowButton(false)}
          </>
        ) : (
          <>
            <h2 className="text-xl font-bold">Add this week&apos;s material</h2>
            <p className="mt-1 text-muted">
              Upload your slides or paste your notes, and we&apos;ll write the questions.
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
      <Notifications />
    </>
  );
}
