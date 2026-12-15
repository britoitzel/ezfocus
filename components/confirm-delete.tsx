"use client";

import { useState } from "react";
import { ActionButton } from "./action-button";
import type { FormState } from "./action-form";

// Nothing is deleted until the second button is pressed.
export function ConfirmDelete({
  action,
  label,
  title,
  warning,
}: {
  action: () => Promise<FormState>;
  label: string;
  title: string;
  warning: string;
}) {
  const [asking, setAsking] = useState(false);

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="min-h-11 cursor-pointer font-semibold text-[#8a3b12] underline"
      >
        {label}
      </button>
    );
  }
  return (
    <section
      ref={(element) => element?.focus()}
      tabIndex={-1}
      aria-label={title}
      className="card outline-none"
    >
      <h2 className="text-xl font-bold break-words">{title}</h2>
      <p className="mt-2 mb-5 text-muted">{warning}</p>
      <div className="flex flex-col gap-3">
        <button type="button" onClick={() => setAsking(false)} className="btn">
          Keep it
        </button>
        <ActionButton action={action} label="Yes, delete" pendingLabel="Deleting…" quiet />
      </div>
    </section>
  );
}
