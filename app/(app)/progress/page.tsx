import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Progress | EZFocus" };

type TopicRow = { id: string; name: string; courses: { name: string } };

export default async function ProgressPage() {
  const { supabase, user } = await requireUser();
  const [profile, answers, quizzes] = await Promise.all([
    supabase.from("profiles").select("timezone").eq("id", user.id).single(),
    supabase.from("quiz_answers").select("is_correct, questions(topics(id, name, courses(name)))"),
    supabase
      .from("quizzes")
      .select("id, score, completed_at, topics(name), exams(title), courses(name)")
      .eq("status", "completed")
      .order("completed_at", { ascending: false })
      .limit(10),
  ]);
  if (profile.error) throw profile.error;
  if (answers.error) throw answers.error;
  if (quizzes.error) throw quizzes.error;

  const topics = new Map<string, { name: string; course: string; correct: number; total: number }>();
  for (const { is_correct, questions } of answers.data) {
    const { id, name, courses } = (questions as unknown as { topics: TopicRow }).topics;
    const topic = topics.get(id) ?? { name, course: courses.name, correct: 0, total: 0 };
    topic.total++;
    if (is_correct) topic.correct++;
    topics.set(id, topic);
  }
  const ranked = [...topics]
    .map(([id, topic]) => ({ id, ...topic, accuracy: topic.correct / topic.total }))
    .sort((a, b) => a.accuracy - b.accuracy || a.name.localeCompare(b.name));

  const formatDate = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: profile.data.timezone,
  });

  return (
    <>
      <h1 className="text-3xl font-bold">Progress</h1>
      {ranked.length === 0 ? (
        <div className="card mt-6">
          <p>Take your first quiz and you&apos;ll see how each topic is going here.</p>
          <Link href="/dashboard" className="btn mt-5 w-full sm:w-auto">
            Go to Today
          </Link>
        </div>
      ) : (
        <>
          <section className="card mt-6">
            <h2 className="text-xl font-bold">Accuracy by topic</h2>
            <p className="mt-1 text-muted">Topics that could use more practice come first.</p>
            <ul className="mt-3 divide-y divide-line">
              {ranked.map((topic) => {
                const percent = Math.round(topic.accuracy * 100);
                return (
                  <li key={topic.id} className="py-4">
                    <div className="flex justify-between gap-4">
                      <h3 className="min-w-0 font-semibold break-words">{topic.name}</h3>
                      <span className="shrink-0 font-semibold">{percent}%</span>
                    </div>
                    <div aria-hidden="true" className="mt-2 h-2.5 overflow-hidden rounded-full bg-line">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
                    </div>
                    <p className="mt-2 break-words text-muted">
                      {topic.course}, {topic.correct} of {topic.total} right
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
          {quizzes.data.length > 0 && (
            <section className="mt-8">
              <h2 className="text-xl font-bold">Recent scores</h2>
              <ul className="mt-3 divide-y divide-line rounded-2xl border border-line bg-white">
                {quizzes.data.map((quiz) => {
                  const exam = quiz.exams as unknown as { title: string } | null;
                  const topic = quiz.topics as unknown as { name: string } | null;
                  const course = quiz.courses as unknown as { name: string };
                  return (
                    <li key={quiz.id}>
                      <Link
                        href={`/quizzes/${quiz.id}`}
                        className="flex items-center justify-between gap-4 px-5 py-3 hover:text-primary"
                      >
                        <span className="min-w-0 break-words">
                          <span className="block font-semibold">
                            {exam ? `${exam.title} practice` : topic?.name}
                          </span>
                          <span className="block text-muted">
                            {course.name}, {formatDate.format(new Date(quiz.completed_at))}
                          </span>
                        </span>
                        <span className="shrink-0 text-lg font-bold">{Number(quiz.score)}%</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      )}
    </>
  );
}
