import { createClient } from "@supabase/supabase-js";

// Skips row level security. Only for /api/cron/tick, so every query made with
// it must filter by user_id.
export function createAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
