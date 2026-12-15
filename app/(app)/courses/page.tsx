import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Courses | EZFocus" };

export default async function CoursesPage() {
  const { supabase } = await requireUser();
  const { data: courses, error } = await supabase
    .from("courses")
    .select("id, name")
    .order("created_at");
  if (error) throw error;

  return (
    <>
      <h1 className="text-3xl font-bold">Courses</h1>
      {courses.length === 0 ? (
        <p className="mt-2 text-muted">Nothing here yet. Add your first class to get going.</p>
      ) : (
        <ul className="mt-6 divide-y divide-line rounded-2xl border border-line bg-white">
          {courses.map((course) => (
            <li key={course.id}>
              <Link
                href={`/courses/${course.id}`}
                className="block break-words px-5 py-4 text-lg font-semibold hover:text-primary"
              >
                {course.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/courses/new" className="btn mt-6 w-full sm:w-auto">
        Add a course
      </Link>
    </>
  );
}
