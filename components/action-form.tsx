"use client";

import { startTransition, useActionState, type ReactNode } from "react";

export type FormState = { error?: string; message?: string };

export function ActionForm({
  action,
  submitLabel,
  pendingLabel,
  children,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
  pendingLabel: string;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        // Submitting by hand stops React clearing the fields after an error.
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => formAction(formData));
      }}
      className="space-y-6"
    >
      {children}
      <div role="status" aria-live="polite">
        {!pending && state.error && <p className="notice-error">{state.error}</p>}
        {!pending && state.message && <p className="notice">{state.message}</p>}
      </div>
      <button type="submit" disabled={pending} className="btn w-full">
        {pending ? pendingLabel : submitLabel}
      </button>
    </form>
  );
}
