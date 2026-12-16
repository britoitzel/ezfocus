"use client";

import { useState } from "react";
import { ActionForm, type FormState } from "@/components/action-form";
import { isTrueFalse } from "@/lib/pick-questions";
import { updateQuestion } from "./actions";

export type ReviewQuestion = {
  id: string;
  prompt: string;
  choices: string[];
  correct_index: number;
  explanation: string;
};

export function QuestionCard({ question }: { question: ReviewQuestion }) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const trueFalse = isTrueFalse(question.choices);

  async function save(state: FormState, formData: FormData) {
    const result = await updateQuestion(question.id, state, formData);
    if (result.message) {
      setEditing(false);
      setSaved(true);
    }
    return result;
  }

  if (!editing) {
    return (
      <li id={question.id} className="card scroll-mt-4 break-words">
        {trueFalse && <p className="text-muted">True or false?</p>}
        <h3 className="font-bold">{question.prompt}</h3>
        <ul className="mt-3 space-y-1">
          {question.choices.map((choice, index) =>
            index === question.correct_index ? (
              <li key={index} className="font-semibold text-primary">
                {choice} (correct)
              </li>
            ) : (
              <li key={index}>{choice}</li>
            ),
          )}
        </ul>
        <p className="notice mt-4">{question.explanation}</p>
        <div className="mt-4 flex items-center gap-4">
          <button
            type="button"
            onClick={() => {
              setEditing(true);
              setSaved(false);
            }}
            className="btn-quiet"
          >
            Edit<span className="sr-only">: {question.prompt}</span>
          </button>
          <p role="status" className="text-muted">
            {saved && "Saved."}
          </p>
        </div>
      </li>
    );
  }

  return (
    <li id={question.id} className="card scroll-mt-4">
      <ActionForm action={save} submitLabel="Save changes" pendingLabel="Saving…">
        <label className="label">
          {trueFalse ? "Statement" : "Question"}
          <textarea
            className="field min-h-24 font-normal"
            name="prompt"
            defaultValue={question.prompt}
            maxLength={1000}
            autoFocus
            required
          />
        </label>
        <fieldset>
          <legend className="label">{trueFalse ? "Correct answer" : "Choices"}</legend>
          {!trueFalse && <p className="text-muted">Select the circle next to the correct one.</p>}
          <div className="mt-2 space-y-2">
            {question.choices.map((choice, index) => (
              <div key={index} className="flex items-center gap-2">
                <label className="flex min-h-12 min-w-11 cursor-pointer items-center justify-center gap-3">
                  <input
                    type="radio"
                    name="correct_index"
                    value={index}
                    defaultChecked={index === question.correct_index}
                    aria-label={trueFalse ? undefined : `Choice ${index + 1} is correct`}
                    className="size-5 accent-primary"
                  />
                  {trueFalse && choice}
                </label>
                {!trueFalse && (
                  <input
                    className="field mt-0! min-w-0 flex-1"
                    name="choices"
                    aria-label={`Choice ${index + 1}`}
                    defaultValue={choice}
                    maxLength={500}
                    autoComplete="off"
                    required
                  />
                )}
              </div>
            ))}
          </div>
        </fieldset>
        <label className="label">
          Explanation
          <textarea
            className="field min-h-24 font-normal"
            name="explanation"
            defaultValue={question.explanation}
            maxLength={1000}
            required
          />
        </label>
      </ActionForm>
      <button type="button" onClick={() => setEditing(false)} className="btn-quiet mt-3 w-full">
        Cancel
      </button>
    </li>
  );
}
