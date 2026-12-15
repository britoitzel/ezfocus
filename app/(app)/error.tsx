"use client";

export default function ErrorPage() {
  return (
    <div className="card">
      <h1 className="text-2xl font-bold">This page didn&apos;t load</h1>
      <p className="mt-2 text-muted">Your work is safe. Let&apos;s try that again.</p>
      <button className="btn mt-6" onClick={() => window.location.reload()}>
        Reload
      </button>
    </div>
  );
}
