"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const REFRESH_MS = 4000;

async function startProcessing(materialId: string) {
  const response = await fetch(`/api/materials/${materialId}/process`, { method: "POST" });
  if (!response.ok) throw new Error("Processing didn't start");
}

const START_FAILED = "We couldn't get started. Check your connection and try again.";

export function ProcessingStatus({ materialId, status }: { materialId: string; status: string }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  // A new material starts on its own. The server ignores repeat requests.
  useEffect(() => {
    if (status !== "uploaded") return;
    startProcessing(materialId)
      .then(() => router.refresh())
      .catch(() => setFailed(true));
  }, [materialId, status, router]);

  useEffect(() => {
    const timer = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [router]);

  if (failed && status === "uploaded") {
    return (
      <>
        <p className="notice-error mb-5">{START_FAILED}</p>
        <RetryButton materialId={materialId} />
      </>
    );
  }
  return (
    <div role="status" className="flex items-start gap-4">
      <span
        aria-hidden="true"
        className="mt-1 size-6 shrink-0 animate-spin rounded-full border-3 border-line border-t-primary motion-reduce:animate-none"
      />
      <div>
        <h2 className="text-xl font-bold">Writing your questions</h2>
        <p className="mt-1 text-muted">
          This usually takes a minute or two. Once it has started, you can leave and come back.
        </p>
      </div>
    </div>
  );
}

export function RetryButton({ materialId }: { materialId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function retry() {
    setPending(true);
    setError("");
    // Shows the processing state while the request is still running.
    const timer = setTimeout(() => router.refresh(), 1500);
    try {
      await startProcessing(materialId);
      router.refresh();
    } catch {
      setError(START_FAILED);
    }
    clearTimeout(timer);
    setPending(false);
  }

  return (
    <>
      <button type="button" onClick={retry} disabled={pending} className="btn w-full">
        {pending ? "Starting…" : "Try again"}
      </button>
      {error && (
        <p role="status" className="notice-error">
          {error}
        </p>
      )}
    </>
  );
}
