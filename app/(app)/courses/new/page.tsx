import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { addCourse } from "../actions";

export const metadata: Metadata = { title: "Add a course | EZFocus" };

export default function NewCoursePage() {
  return (
    <>
      <h1 className="text-3xl font-bold">Add a course</h1>
      <div className="card mt-6">
        <ActionForm action={addCourse} submitLabel="Add course" pendingLabel="Adding…">
          <label className="label">
            Course name
            <input
              className="field"
              name="name"
              placeholder="Biology 101"
              maxLength={100}
              autoComplete="off"
              required
            />
          </label>
        </ActionForm>
      </div>
      <Link href="/courses" className="mt-4 inline-block py-2 font-semibold text-primary underline">
        Back to courses
      </Link>
    </>
  );
}
