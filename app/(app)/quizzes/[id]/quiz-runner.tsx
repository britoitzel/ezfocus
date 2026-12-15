"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { isTrueFalse } from "@/lib/pick-questions";
import { answerQuestion } from "../actions";

export function QuizRunner({
  quizId,
  questions,
  answeredIds,
}: {
  quizId: string;
  questions: { id: string; prompt: string; choices: string[] }[];
  answeredIds: string[];
}) {
  // Picks up where the student left off.
  const [index, setIndex] = useState(() => {
    const next = questions.findIndex(({ id }) => !answeredIds.includes(id));
    return next === -1 ? questions.length - 1 : next;
  });
  const [selected, setSelected] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const promptRef = useRef<HTMLLegendElement>(null);
  const startIndex = useRef(index);

  // Moves screen readers and the page to each new question.
  useEffect(() => {
    if (index !== startIndex.current) promptRef.current?.focus();
  }, [index]);

  const question = questions[index];
  const isLast = index === questions.length - 1;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (selected === null || pending) return;
    setPending(true);
    setError("");
    try {
      const result = await answerQuestion({
        quizId,
        questionId: question.id,
        selectedIndex: selected,
      });
      if (result.error) {
        setError(result.error);
      } else if (isLast) {
        return; // Stay pending while the results load.
      } else {
        setIndex(index + 1);
        setSelected(null);
      }
    } catch {
      setError("That answer didn't save. Check your connection and try again.");
    }
    setPending(false);
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6">
      <p className="text-muted">
        Question {index + 1} of {questions.length}
      </p>
      <div
        role="progressbar"
        aria-label="Quiz progress"
        aria-valuemin={0}
        aria-valuemax={questions.length}
        aria-valuenow={index}
        className="mt-2 h-2.5 overflow-hidden rounded-full bg-line"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] motion-reduce:transition-none"
          style={{ width: `${(index / questions.length) * 100}%` }}
        />
      </div>
      <fieldset key={question.id} disabled={pending} className="card mt-5 min-w-0">
        <legend ref={promptRef} tabIndex={-1} className="float-left mb-4 w-full text-xl font-bold break-words outline-none">
          {isTrueFalse(question.choices) && (
            <span className="mb-1 block text-base font-normal text-muted">True or false?</span>
          )}
          {question.prompt}
        </legend>
        <div className="clear-both space-y-3">
          {question.choices.map((choice, choiceIndex) => (
            <label
              key={choiceIndex}
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-3 hover:border-primary has-checked:border-primary has-checked:bg-soft has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
            >
              <input
                type="radio"
                name="choice"
                className="size-5 shrink-0 accent-primary outline-none"
                checked={selected === choiceIndex}
                onChange={() => setSelected(choiceIndex)}
              />
              <span className="min-w-0 break-words">{choice}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div role="status">{error && <p className="notice-error mt-4">{error}</p>}</div>
      <button
        disabled={selected === null || pending}
        className="btn mt-5 w-full disabled:cursor-not-allowed"
      >
        {pending ? "Saving…" : isLast ? "See my score" : "Next"}
      </button>
    </form>
  );
}
