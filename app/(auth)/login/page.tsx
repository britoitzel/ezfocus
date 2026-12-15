import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { logIn } from "../actions";

export const metadata: Metadata = { title: "Log in | EZFocus" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { confirm } = await searchParams;
  return (
    <>
      <h1 className="mt-6 text-3xl font-bold">Welcome back</h1>
      {confirm === "retry" && (
        <p className="notice mt-4">
          That link couldn&apos;t sign you in. Your email may already be confirmed, so try
          logging in.
        </p>
      )}
      <div className="mt-6">
        <ActionForm action={logIn} submitLabel="Log in" pendingLabel="Logging in…">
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
              autoComplete="current-password"
              required
            />
          </label>
        </ActionForm>
      </div>
      <p className="mt-4 text-muted">
        New here?{" "}
        <Link href="/signup" className="inline-block py-2 font-semibold text-primary underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
