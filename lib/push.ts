import type { SupabaseClient } from "@supabase/supabase-js";
import { sendNotification, WebPushError } from "web-push";
import { MISSED_AFTER_HOURS } from "./config";

const PUSH_HOSTS = [
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "push.apple.com",
  "notify.windows.com",
];

// The address comes from the browser, so only send to real push services.
export function isPushEndpoint(endpoint: string) {
  try {
    const { protocol, hostname, port } = new URL(endpoint);
    return (
      protocol === "https:" &&
      port === "" &&
      PUSH_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`))
    );
  } catch {
    return false;
  }
}

// Tells every device of one student that a quiz is ready. Never throws,
// because the quiz is on the dashboard either way.
export async function sendQuizPush(
  supabase: SupabaseClient,
  userId: string,
  quiz: { id: string; topic?: string; exam?: string },
) {
  const { data: subscriptions, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId);
  if (error) {
    console.error("Loading push subscriptions failed", error);
    return;
  }

  const payload = JSON.stringify({
    title: "Quiz time",
    body: quiz.topic
      ? `A short quiz on ${quiz.topic} is ready.`
      : `Your practice for ${quiz.exam ?? "your exam"} is ready.`,
    url: `/quizzes/${quiz.id}`,
    tag: quiz.id,
  });

  await Promise.all(
    subscriptions.map(async ({ id, endpoint, p256dh, auth }) => {
      if (!isPushEndpoint(endpoint)) return;
      try {
        await sendNotification({ endpoint, keys: { p256dh, auth } }, payload, {
          vapidDetails: {
            subject: process.env.VAPID_SUBJECT!,
            publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
            privateKey: process.env.VAPID_PRIVATE_KEY!,
          },
          TTL: MISSED_AFTER_HOURS * 60 * 60,
          urgency: "high",
          timeout: 5000,
        });
      } catch (error) {
        const status = error instanceof WebPushError ? error.statusCode : null;
        if (status === 404 || status === 410) {
          // The student turned notifications off on that device.
          await supabase.from("push_subscriptions").delete().eq("id", id).eq("user_id", userId);
        } else {
          console.error("Push failed", status ?? (error as Error).message);
        }
      }
    }),
  );
}
