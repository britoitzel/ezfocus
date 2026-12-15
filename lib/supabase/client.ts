import { createBrowserClient } from "@supabase/ssr";

// Acts as the signed-in user. Only used to upload files straight to Storage.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
}
