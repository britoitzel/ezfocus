import { MIN_MINUTES_BETWEEN_QUIZZES } from "./config";

const MINUTE_MS = 60_000;

// The date, weekday (0 = Sunday) and minute of the day in a timezone.
export function localNow(timezone: string, now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(now)
      .map(({ type, value }) => [type, value]),
  );
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return {
    date,
    weekday: new Date(`${date}T00:00:00Z`).getUTCDay(),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

// The moment when clocks in a timezone show this date and minute of the day.
export function toUtc(date: string, minutes: number, timezone: string) {
  const target = Date.parse(`${date}T00:00:00Z`) + minutes * MINUTE_MS;
  let guess = target;
  // The second pass corrects for a clock change between the two.
  for (let pass = 0; pass < 2; pass++) {
    const shown = localNow(timezone, new Date(guess));
    guess += target - (Date.parse(`${shown.date}T00:00:00Z`) + shown.minutes * MINUTE_MS);
  }
  return new Date(guess);
}

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

// Random future minutes of the day inside study hours, spaced apart.
// Returns fewer than `count` when not all of them still fit.
export function pickStudyTimes(
  studyStart: string,
  studyEnd: string,
  nowMinutes: number,
  count: number,
  random = Math.random,
) {
  const start = Math.max(toMinutes(studyStart), nowMinutes + 1);
  const length = toMinutes(studyEnd) - start;
  if (length < 0) return [];

  const gap = MIN_MINUTES_BETWEEN_QUIZZES;
  const fits = Math.min(count, Math.floor(length / gap) + 1);
  const slack = length - gap * (fits - 1);
  return Array.from({ length: fits }, () => Math.floor(random() * (slack + 1)))
    .sort((a, b) => a - b)
    .map((offset, index) => start + offset + index * gap);
}
