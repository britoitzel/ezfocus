import type { Metadata } from "next";
import { logOut } from "@/app/(auth)/actions";
import { ActionForm } from "@/components/action-form";
import { requireUser } from "@/lib/supabase/server";
import { saveSettings } from "./actions";

export const metadata: Metadata = { title: "Settings | EZFocus" };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function SettingsPage() {
  const { supabase, user } = await requireUser();
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("timezone, study_start, study_end, study_days, quizzes_per_day")
    .eq("id", user.id)
    .single();
  if (error) throw error;

  const timezones = [
    ...new Set([profile.timezone, "UTC", ...Intl.supportedValuesOf("timeZone")]),
  ].sort();

  return (
    <>
      <h1 className="text-3xl font-bold">Study plan</h1>
      <p className="mt-2 text-muted">Quizzes only arrive during the times you choose here.</p>
      <div className="card mt-6">
        {/* The key refreshes the fields once the timezone has been detected. */}
        <ActionForm
          key={profile.timezone}
          action={saveSettings}
          submitLabel="Save"
          pendingLabel="Saving…"
        >
          <fieldset>
            <legend className="label">Study hours</legend>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-muted">
                From
                <input
                  className="field"
                  type="time"
                  name="study_start"
                  defaultValue={profile.study_start.slice(0, 5)}
                  required
                />
              </label>
              <label className="text-muted">
                To
                <input
                  className="field"
                  type="time"
                  name="study_end"
                  defaultValue={profile.study_end.slice(0, 5)}
                  required
                />
              </label>
            </div>
          </fieldset>
          <fieldset>
            <legend className="label">Study days</legend>
            <div className="mt-1.5 grid grid-cols-4 gap-2 sm:grid-cols-7">
              {DAYS.map((day, index) => (
                <label
                  key={day}
                  className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-line has-checked:border-primary has-checked:bg-primary has-checked:font-semibold has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary"
                >
                  <input
                    className="sr-only"
                    type="checkbox"
                    name="study_days"
                    value={index}
                    defaultChecked={profile.study_days.includes(index)}
                  />
                  {day}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="label">
            Quizzes per day
            <select className="field" name="quizzes_per_day" defaultValue={profile.quizzes_per_day}>
              {[1, 2, 3, 4, 5, 6].map((count) => (
                <option key={count}>{count}</option>
              ))}
            </select>
          </label>
          <label className="label">
            Timezone
            <select className="field" name="timezone" defaultValue={profile.timezone}>
              {timezones.map((timezone) => (
                <option key={timezone} value={timezone}>
                  {timezone.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>
        </ActionForm>
      </div>
      <section className="mt-8">
        <p className="break-words text-muted">Signed in as {user.email}</p>
        <form action={logOut} className="mt-3">
          <button className="btn-quiet">Log out</button>
        </form>
      </section>
    </>
  );
}
