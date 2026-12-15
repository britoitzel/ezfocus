import type { SupabaseClient } from "@supabase/supabase-js";
import { MISSED_AFTER_HOURS } from "./config";
import { sendQuizPush } from "./push";
import { createWeeklyQuiz, getWeekTopics, pickTopic } from "./quizzes";
import { localNow, pickStudyTimes, toUtc } from "./study-times";
import { currentWeek } from "./weeks";

type Profile = {
  id: string;
  timezone: string;
  study_start: string;
  study_end: string;
  study_days: number[];
  quizzes_per_day: number;
  last_scheduled_on: string | null;
};

// Plans today's quizzes for one student, once per local day.
async function scheduleToday(supabase: SupabaseClient, profile: Profile) {
  const { id: userId, timezone, last_scheduled_on } = profile;
  const today = localNow(timezone);
  if (last_scheduled_on === today.date || !profile.study_days.includes(today.weekday)) return 0;

  const times = pickStudyTimes(
    profile.study_start,
    profile.study_end,
    today.minutes,
    profile.quizzes_per_day,
  );
  if (times.length === 0) return 0;

  // Without material there is nothing to plan yet, so look again next minute.
  const topics = await getWeekTopics(supabase, userId, currentWeek(timezone));
  if (topics.length === 0) return 0;

  // Claim the day first, so overlapping ticks never plan it twice.
  const claim = supabase
    .from("profiles")
    .update({ last_scheduled_on: today.date })
    .eq("id", userId);
  const { data: claimed, error } = await (
    last_scheduled_on
      ? claim.eq("last_scheduled_on", last_scheduled_on)
      : claim.is("last_scheduled_on", null)
  ).select("id");
  if (error) throw error;
  if (claimed.length === 0) return 0;

  let created = 0;
  try {
    for (const minutes of times) {
      // One at a time, so each quiz gets the topic with the fewest so far.
      await createWeeklyQuiz(supabase, userId, await pickTopic(supabase, userId, topics), {
        scheduledFor: toUtc(today.date, minutes, timezone),
      });
      created++;
    }
  } catch (error) {
    // Let the next tick try again if nothing was planned.
    if (created === 0) {
      await supabase.from("profiles").update({ last_scheduled_on }).eq("id", userId);
    }
    throw error;
  }
  return created;
}

// Moves quizzes whose time has come to `due`. The update returns only the rows
// this tick changed, so a push is never sent twice.
async function releaseDue(supabase: SupabaseClient, userId: string) {
  const now = new Date().toISOString();
  const { data: quizzes, error } = await supabase
    .from("quizzes")
    .update({ status: "due", notified_at: now })
    .eq("user_id", userId)
    .eq("status", "scheduled")
    .lte("scheduled_for", now)
    .select("id, topics(name)");
  if (error) throw error;

  await Promise.all(
    quizzes.map((quiz) =>
      sendQuizPush(supabase, userId, {
        id: quiz.id,
        topic: (quiz.topics as unknown as { name: string } | null)?.name ?? "your exam topics",
      }),
    ),
  );
  return quizzes.length;
}

async function markMissed(supabase: SupabaseClient, userId: string) {
  const cutoff = new Date(Date.now() - MISSED_AFTER_HOURS * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from("quizzes")
    .update({ status: "missed" })
    .eq("user_id", userId)
    .eq("status", "due")
    .or(`notified_at.lt.${cutoff},and(notified_at.is.null,scheduled_for.lt.${cutoff})`)
    .select("id");
  if (error) throw error;
  return data.length;
}

// Runs every minute for every student. One student's error never stops the others.
export async function runTick(supabase: SupabaseClient) {
  const { data: profiles, error } = await supabase
    .from("profiles")
    .select(
      "id, timezone, study_start, study_end, study_days, quizzes_per_day, last_scheduled_on",
    );
  if (error) throw error;

  const totals = { scheduled: 0, due: 0, missed: 0, errors: 0 };
  const steps = [
    ["scheduled", (profile: Profile) => scheduleToday(supabase, profile)],
    ["due", (profile: Profile) => releaseDue(supabase, profile.id)],
    ["missed", (profile: Profile) => markMissed(supabase, profile.id)],
  ] as const;

  await Promise.all(
    (profiles as Profile[]).map(async (profile) => {
      for (const [name, step] of steps) {
        try {
          totals[name] += await step(profile);
        } catch (error) {
          totals.errors++;
          console.error(`Tick step "${name}" failed`, error);
        }
      }
    }),
  );
  return totals;
}
