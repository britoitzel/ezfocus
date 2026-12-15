const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKS_BACK = 16;

const toDate = (week: string) => new Date(`${week}T00:00:00Z`);
const toISO = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(day: string, days: number) {
  return toISO(new Date(toDate(day).getTime() + days * DAY_MS));
}

// The Monday of the current week in the student's timezone, as YYYY-MM-DD.
export function currentWeek(timezone: string) {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return addDays(today, -((toDate(today).getUTCDay() + 6) % 7));
}

export function isWeekStart(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = toDate(value);
  return !Number.isNaN(date.getTime()) && toISO(date) === value && date.getUTCDay() === 1;
}

// "Dec 14 – 20" or "Dec 28 – Jan 3"
export function formatWeek(week: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).formatRange(toDate(week), toDate(addDays(week, 6)));
}

// Next week, this week, then earlier weeks.
export function weekOptions(timezone: string) {
  const current = currentWeek(timezone);
  return Array.from({ length: WEEKS_BACK + 2 }, (_, index) => {
    const value = addDays(current, (1 - index) * 7);
    const prefix = ["Next week: ", "This week: ", "Last week: "][index] ?? "";
    return { value, label: prefix + formatWeek(value) };
  });
}
