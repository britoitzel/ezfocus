import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { currentWeek, weekOptions } from "@/lib/weeks";
import { MaterialForm } from "./material-form";

export const metadata: Metadata = { title: "Add class material | EZFocus" };

export default async function NewMaterialPage({ searchParams }: PageProps<"/materials/new">) {
  const { course, week, mode } = await searchParams;
  const { supabase, user } = await requireUser();
  const [profile, courses] = await Promise.all([
    supabase.from("profiles").select("timezone").eq("id", user.id).single(),
    supabase.from("courses").select("id, name").order("created_at"),
  ]);
  if (profile.error) throw profile.error;
  if (courses.error) throw courses.error;

  const weeks = weekOptions(profile.data.timezone);

  return (
    <>
      <h1 className="text-3xl font-bold">Add class material</h1>
      <div className="card mt-6">
        {courses.data.length === 0 ? (
          <>
            <p>Add a course first, so we know where this material belongs.</p>
            <Link href="/courses/new" className="btn mt-5 w-full sm:w-auto">
              Add a course
            </Link>
          </>
        ) : (
          <MaterialForm
            userId={user.id}
            courses={courses.data}
            weeks={weeks}
            initialCourse={
              courses.data.find(({ id }) => id === course)?.id ??
              (courses.data.length === 1 ? courses.data[0].id : "")
            }
            initialWeek={
              weeks.find(({ value }) => value === week)?.value ??
              currentWeek(profile.data.timezone)
            }
            initialMode={mode === "text" ? "text" : "file"}
          />
        )}
      </div>
    </>
  );
}
