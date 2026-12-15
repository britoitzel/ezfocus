import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm } from "@/components/action-form";
import { ConfirmDelete } from "@/components/confirm-delete";
import { requireUser } from "@/lib/supabase/server";
import { deleteCourse, renameCourse } from "../../actions";

export const metadata: Metadata = { title: "Edit course | EZFocus" };

export default async function EditCoursePage({ params }: PageProps<"/courses/[id]/edit">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const { supabase } = await requireUser();
  const { data: course, error } = await supabase
    .from("courses")
    .select("name")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!course) notFound();

  return (
    <>
      <h1 className="text-3xl font-bold">Edit course</h1>
      <div className="card mt-6">
        <ActionForm
          action={renameCourse.bind(null, id)}
          submitLabel="Save name"
          pendingLabel="Saving…"
        >
          <label className="label">
            Course name
            <input
              className="field font-normal"
              name="name"
              defaultValue={course.name}
              maxLength={100}
              autoComplete="off"
              required
            />
          </label>
        </ActionForm>
      </div>
      <Link
        href={`/courses/${id}`}
        className="mt-4 block w-fit py-2 font-semibold text-primary underline"
      >
        Back to course
      </Link>
      <div className="mt-4">
        <ConfirmDelete
          action={deleteCourse.bind(null, id)}
          label="Delete this course"
          title={`Delete ${course.name}?`}
          warning="This deletes its materials, uploaded files, questions, quizzes, scores and exams. It can't be undone."
        />
      </div>
    </>
  );
}
