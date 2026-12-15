"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { MAX_FILE_BYTES, MAX_MATERIAL_CHARS } from "@/lib/config";
import { createClient } from "@/lib/supabase/client";
import { createMaterial, type MaterialInput } from "../actions";

const FILE_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

const MODES = [
  { value: "file", label: "Upload a file" },
  { value: "text", label: "Paste text" },
] as const;

type Mode = (typeof MODES)[number]["value"];

const extensionOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

function safeName(name: string) {
  const extension = extensionOf(name);
  const base = name.slice(0, -(extension.length + 1));
  return `${base.replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 80) || "file"}.${extension}`;
}

export function MaterialForm({
  userId,
  courses,
  weeks,
  initialCourse,
  initialWeek,
  initialMode,
}: {
  userId: string;
  courses: { id: string; name: string }[];
  weeks: { value: string; label: string }[];
  initialCourse: string;
  initialWeek: string;
  initialMode: Mode;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [text, setText] = useState("");
  const [pending, setPending] = useState<"" | "Uploading…" | "Saving…">("");
  const [error, setError] = useState("");

  async function submit(form: FormData) {
    const courseId = String(form.get("course"));
    const week = String(form.get("week"));
    const save = (title: string, source: MaterialInput["source"]) =>
      createMaterial({ courseId, week, title: title.slice(0, 200), source });

    if (mode === "text") {
      setPending("Saving…");
      return save(String(form.get("title")).trim() || "Class notes", { kind: "text", text });
    }

    const file = form.get("file") as File;
    const contentType = FILE_TYPES[extensionOf(file.name)];
    if (!contentType) {
      return { error: "Choose a PDF or PowerPoint (.pptx) file, or paste the text instead." };
    }
    if (file.size === 0) return { error: "That file is empty. Please choose another one." };
    if (file.size > MAX_FILE_BYTES) {
      return { error: "That file is over 20 MB. Try a smaller one, or paste the text instead." };
    }

    setPending("Uploading…");
    const bucket = createClient().storage.from("materials");
    const path = `${userId}/${crypto.randomUUID()}-${safeName(file.name)}`;
    const { error: uploadError } = await bucket.upload(path, file, { contentType });
    if (uploadError) {
      return { error: "Your file didn't upload. Check your connection and try again." };
    }

    setPending("Saving…");
    const title = file.name.replace(/\.[^.]+$/, "").trim() || "Class material";
    const result = await save(title, { kind: "file", path });
    if (result.error) await bucket.remove([path]);
    return result;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    try {
      const result = await submit(new FormData(event.currentTarget));
      if (result.id) {
        // Stay pending until the next page opens.
        router.push(`/materials/${result.id}`);
        return;
      }
      setError(result.error ?? "");
    } catch {
      setError("That didn't go through. Check your connection and try again.");
    }
    setPending("");
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <label className="label">
        Course
        <select className="field" name="course" defaultValue={initialCourse} required>
          <option value="" disabled>
            Choose a course
          </option>
          {courses.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label className="label">
        Week
        <select className="field" name="week" defaultValue={initialWeek} required>
          {weeks.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend className="label">Material</legend>
        <div className="mt-1.5 grid grid-cols-2 gap-2">
          {MODES.map(({ value, label }) => (
            <label
              key={value}
              className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-line px-2 text-center has-checked:border-primary has-checked:bg-primary has-checked:font-semibold has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
            >
              <input
                className="sr-only"
                type="radio"
                name="mode"
                value={value}
                checked={mode === value}
                onChange={() => {
                  setMode(value);
                  setError("");
                }}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
      {mode === "file" ? (
        <label className="label">
          PDF or PowerPoint file
          <input
            className="field font-normal file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-soft file:px-3 file:py-1 file:font-semibold file:text-primary-dark"
            type="file"
            name="file"
            accept=".pdf,.pptx"
            aria-describedby="file-hint"
            required
          />
          <span id="file-hint" className="mt-1.5 block font-normal text-muted">
            Up to 20 MB. If it&apos;s a scan, paste the text instead.
          </span>
        </label>
      ) : (
        <>
          <label className="label">
            Title <span className="font-normal text-muted">(optional)</span>
            <input
              className="field font-normal"
              name="title"
              placeholder="Chapter 3 notes"
              maxLength={200}
              autoComplete="off"
            />
          </label>
          <label className="label">
            Your text
            <textarea
              className="field min-h-56 font-normal"
              value={text}
              onChange={(event) => setText(event.target.value.slice(0, MAX_MATERIAL_CHARS))}
              aria-describedby="text-hint"
              required
            />
            <span id="text-hint" className="mt-1.5 block font-normal text-muted">
              {text.length >= MAX_MATERIAL_CHARS
                ? `That's the most we can use at once, so we kept the first ${MAX_MATERIAL_CHARS.toLocaleString("en-US")} characters.`
                : "A few paragraphs or more works best."}
            </span>
          </label>
        </>
      )}
      <p className="text-base text-muted">
        Your material is processed by Google&apos;s Gemini API free tier, and Google may use it to
        improve its products. Don&apos;t upload anything confidential.
      </p>
      <div role="status" aria-live="polite">
        {error && <p className="notice-error">{error}</p>}
      </div>
      <button type="submit" disabled={Boolean(pending)} className="btn w-full">
        {pending || "Create my questions"}
      </button>
    </form>
  );
}
