import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { ActionButton } from "@/components/action-button";
import { isTrueFalse } from "@/lib/pick-questions";
import { requireUser } from "@/lib/supabase/server";
import { retryQuiz } from "../actions";
import { QuizRunner } from "./quiz-runner";

export const metadata: Metadata = { title: "Quiz | EZFocus" };

type Question = {
  id: string;
  prompt: string;
  choices: string[];
  correct_index: number;
  explanation: string;
  material_id: string | null;
};

export default async function QuizPage({ params }: PageProps<"/quizzes/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const { supabase } = await requireUser();
  const { data: quiz, error } = await supabase
    .from("quizzes")
    .select("id, status, score, passed, question_ids, topics(name), exams(title), courses(name)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!quiz) notFound();
  if (quiz.status === "scheduled") redirect("/dashboard");

  const [questionRows, answerRows] = await Promise.all([
    supabase
      .from("questions")
      .select("id, prompt, choices, correct_index, explanation, material_id")
      .in("id", quiz.question_ids),
    supabase.from("quiz_answers").select("question_id, selected_index, is_correct").eq("quiz_id", id),
  ]);
  if (questionRows.error) throw questionRows.error;
  if (answerRows.error) throw answerRows.error;

  const questions = (quiz.question_ids as string[])
    .map((questionId) => questionRows.data.find((question) => question.id === questionId))
    .filter((question): question is Question => Boolean(question));
  const answers = answerRows.data;
  const exam = quiz.exams as unknown as { title: string } | null;
  const heading = exam
    ? `${exam.title} practice`
    : ((quiz.topics as unknown as { name: string } | null)?.name ?? "Quiz");
  const course = (quiz.courses as unknown as { name: string }).name;

  return (
    <>
      <p className="break-words text-muted">{course}</p>
      <h1 className="mt-1 text-2xl font-bold break-words">{heading}</h1>
      {quiz.status === "completed" ? (
        <Results
          quizId={quiz.id}
          score={Number(quiz.score)}
          passed={quiz.passed}
          correct={answers.filter((answer) => answer.is_correct).length}
          total={quiz.question_ids.length}
          hasDeleted={questions.length < quiz.question_ids.length}
          wrong={questions.flatMap((question) => {
            const answer = answers.find(({ question_id }) => question_id === question.id);
            return answer && !answer.is_correct
              ? [{ ...question, selected_index: answer.selected_index }]
              : [];
          })}
        />
      ) : (
        <QuizRunner
          key={quiz.id}
          quizId={quiz.id}
          // Correct answers stay on the server until the quiz is finished.
          questions={questions.map(({ id, prompt, choices }) => ({ id, prompt, choices }))}
          answeredIds={answers.map((answer) => answer.question_id)}
        />
      )}
    </>
  );
}

function Results({
  quizId,
  score,
  passed,
  correct,
  total,
  hasDeleted,
  wrong,
}: {
  quizId: string;
  score: number;
  passed: boolean;
  correct: number;
  total: number;
  hasDeleted: boolean;
  wrong: (Question & { selected_index: number })[];
}) {
  return (
    <>
      <section className="card mt-6">
        <p className="text-5xl font-bold text-primary">{score}%</p>
        <h2 className="mt-3 text-xl font-bold">
          {score === 100 ? "Every single one. Nice work!" : passed ? "You passed!" : "Good practice"}
        </h2>
        <p className="mt-1 text-muted">
          {hasDeleted
            ? "Some of these questions came from material you deleted."
            : `You got ${correct} of ${total} right.`}
          {!passed && " Look over the answers below, then have another go when you're ready."}
        </p>
        <div className="mt-5 flex flex-col gap-3">
          {passed ? (
            <Link href="/dashboard" className="btn">
              Done
            </Link>
          ) : (
            <>
              <ActionButton
                action={retryQuiz.bind(null, quizId)}
                label="Try again"
                pendingLabel="Getting your quiz…"
              />
              <Link href="/dashboard" className="btn-quiet">
                Not now
              </Link>
            </>
          )}
        </div>
      </section>
      {wrong.length > 0 && (
        <section className="mt-8">
          <h2 className="text-xl font-bold">Worth another look</h2>
          <ul className="mt-3 space-y-4">
            {wrong.map((question) => (
              <li key={question.id} className="card break-words">
                {isTrueFalse(question.choices) && <p className="text-muted">True or false?</p>}
                <h3 className="font-bold">{question.prompt}</h3>
                <dl className="mt-3 space-y-2">
                  <div>
                    <dt className="text-muted">Your answer</dt>
                    <dd>{question.choices[question.selected_index]}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Correct answer</dt>
                    <dd className="font-semibold text-primary">
                      {question.choices[question.correct_index]}
                    </dd>
                  </div>
                </dl>
                <p className="notice mt-4">{question.explanation}</p>
                {question.material_id && (
                  <Link
                    href={`/materials/${question.material_id}/questions#${question.id}`}
                    className="mt-3 inline-block py-2 font-semibold text-primary underline"
                  >
                    Something wrong? Fix this question
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
