import { createHash, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { runTick } from "@/lib/tick";

export const maxDuration = 60;

function isAuthorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(
    hash(request.headers.get("authorization") ?? ""),
    hash(`Bearer ${secret}`),
  );
}

// Called every minute by Supabase Cron. See sql/002_cron.sql.
export async function POST(request: Request) {
  if (!isAuthorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return Response.json(await runTick(createAdminClient()));
  } catch (error) {
    console.error("Tick failed", error);
    return Response.json({ error: "Tick failed" }, { status: 500 });
  }
}
