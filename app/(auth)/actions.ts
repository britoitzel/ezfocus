"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { FormState } from "@/components/action-form";
import { createClient, supabaseConfigured } from "@/lib/supabase/server";

const NOT_CONNECTED =
  "EZFocus isn't connected to its database yet. Add the Supabase URL and publishable key, then restart the app.";

function readCredentials(formData: FormData) {
  return {
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  };
}

function friendlyError(code: string | undefined) {
  switch (code) {
    case "invalid_credentials":
      return "That email and password don't match. Give it another try.";
    case "email_not_confirmed":
      return "Please confirm your email first. Look for a link in your inbox.";
    case "user_already_exists":
    case "email_exists":
      return "You already have an account with this email. Try logging in.";
    case "weak_password":
      return "Please choose a stronger password.";
    case "email_address_invalid":
      return "That email address doesn't look right. Please check it.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many tries for now. Please wait a little and try again.";
    default:
      return "Something didn't work on our side. Please try again.";
  }
}

export async function logIn(_: FormState, formData: FormData): Promise<FormState> {
  const { email, password } = readCredentials(formData);
  if (!email || !password) return { error: "Enter your email and password." };
  if (!supabaseConfigured()) return { error: NOT_CONNECTED };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: friendlyError(error.code) };
  redirect("/dashboard");
}

export async function signUp(_: FormState, formData: FormData): Promise<FormState> {
  const { email, password } = readCredentials(formData);
  if (!email) return { error: "Enter your email." };
  if (password.length < 8) return { error: "Use at least 8 characters for your password." };
  if (!supabaseConfigured()) return { error: NOT_CONNECTED };

  const origin = (await headers()).get("origin");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: origin ? { emailRedirectTo: `${origin}/auth/callback` } : undefined,
  });
  if (error) return { error: friendlyError(error.code) };
  if (!data.session) {
    return { message: "Almost there. Check your email for a link to confirm your account." };
  }
  redirect("/dashboard");
}

export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
