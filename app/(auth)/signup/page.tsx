import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { signUp } from "../actions";

export const metadata: Metadata = { title: "Sign up | EZFocus" };

export default function SignupPage() {
  return (
    <>
      <h1 className="mt-6 text-3xl font-bold">Create your account</h1>
      <p className="mt-2 text-muted">Short quizzes from your own class material.</p>
      <div className="mt-6">
        <ActionForm action={signUp} submitLabel="Sign up" pendingLabel="Creating your account…">
          <label className="label">
            Email
            <input className="field" type="email" name="email" autoComplete="email" required />
          </label>
          <label className="label">
            Password
            <input
              className="field"
              type="password"
              name="password"
              autoComplete="new-password"
              minLength={8}
              aria-describedby="password-hint"
              required
            />
            <span id="password-hint" className="mt-1.5 block font-normal text-muted">
              At least 8 characters
            </span>
          </label>
        </ActionForm>
      </div>
      <p className="mt-4 text-muted">
        Already have an account?{" "}
        <Link href="/login" className="inline-block py-2 font-semibold text-primary underline">
          Log in
        </Link>
      </p>
    </>
  );
}
