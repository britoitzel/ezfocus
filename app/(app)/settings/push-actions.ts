"use server";

import { z } from "zod";
import { isPushEndpoint } from "@/lib/push";
import { requireUser } from "@/lib/supabase/server";

const subscriptionSchema = z.object({
  endpoint: z.string().max(2000).refine(isPushEndpoint),
  p256dh: z.string().min(1).max(200),
  auth: z.string().min(1).max(100),
});

// Returns false if it didn't save, for example when this browser is still
// linked to another student's account.
export async function savePushSubscription(
  input: z.infer<typeof subscriptionSchema>,
): Promise<boolean> {
  const { supabase, user } = await requireUser();
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return false;
  const { error } = await supabase
    .from("push_subscriptions")
    .upsert({ ...parsed.data, user_id: user.id }, { onConflict: "endpoint" });
  return !error;
}
