"use client";

import { useEffect, useState } from "react";
import { savePushSubscription } from "@/app/(app)/settings/push-actions";

type State = "loading" | "unsupported" | "blocked" | "off" | "on";

function vapidKey() {
  const base64 = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

async function save(subscription: PushSubscription) {
  const { endpoint, keys } = subscription.toJSON();
  return savePushSubscription({
    endpoint: endpoint ?? "",
    p256dh: keys?.p256dh ?? "",
    auth: keys?.auth ?? "",
  });
}

// Links this browser to the signed-in student.
async function subscribe() {
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: vapidKey() };

  const existing = await pushManager.getSubscription();
  if (existing) {
    if (await save(existing)) return;
    // It belongs to another account or an old key, so start fresh.
    await existing.unsubscribe();
  }
  if (!(await save(await pushManager.subscribe(options)))) throw new Error("Not saved");
}

async function currentState(): Promise<State> {
  if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission === "default") return "off";
  // Already allowed: make sure this browser is still linked.
  return subscribe().then(
    () => "on" as const,
    () => "off" as const,
  );
}

export function Notifications() {
  const [state, setState] = useState<State>("loading");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    currentState().then((next) => active && setState(next));
    return () => {
      active = false;
    };
  }, []);

  async function turnOn() {
    setPending(true);
    setError("");
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        await subscribe();
        setState("on");
      } else if (permission === "denied") {
        setState("blocked");
      }
    } catch {
      setError("Notifications didn't turn on. Please try again.");
    }
    setPending(false);
  }

  if (state === "loading") return null;
  return (
    <section className="mt-8">
      <h2 className="font-bold">Notifications</h2>
      {state === "on" && <p className="mt-1 text-muted">On for this device.</p>}
      {state === "blocked" && (
        <p className="mt-1 text-muted">
          Blocked in this browser. Allow notifications for EZFocus in your browser&apos;s site
          settings, then reload. Your quizzes always show up here too.
        </p>
      )}
      {state === "unsupported" && (
        <p className="mt-1 text-muted">
          This browser can&apos;t show them. On an iPhone, tap Share, then Add to Home Screen, and
          open EZFocus from there. Your quizzes always show up here too.
        </p>
      )}
      {state === "off" && (
        <>
          <p className="mt-1 text-muted">Get a nudge when a quiz is ready.</p>
          <button
            type="button"
            onClick={turnOn}
            disabled={pending}
            className="btn-quiet mt-3 w-full sm:w-auto"
          >
            {pending ? "Turning on…" : "Turn on notifications"}
          </button>
        </>
      )}
      <div role="status">{error && <p className="notice-error mt-3">{error}</p>}</div>
    </section>
  );
}
