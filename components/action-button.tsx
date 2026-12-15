"use client";

import { useActionState } from "react";
import type { FormState } from "./action-form";

export function ActionButton({
  action,
  label,
  pendingLabel,
  quiet = false,
}: {
  action: () => Promise<FormState>;
  label: string;
  pendingLabel: string;
  quiet?: boolean;
}) {
  const [state, formAction, pending] = useActionState<FormState>(action, {});
  return (
    <form action={formAction}>
      <button disabled={pending} className={`${quiet ? "btn-quiet" : "btn"} w-full`}>
        {pending ? pendingLabel : label}
      </button>
      <div role="status">
        {!pending && state.error && <p className="notice-error mt-3">{state.error}</p>}
      </div>
    </form>
  );
}
