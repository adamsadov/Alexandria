/**
 * Days and times as the app shows them. Days travel as "yyyy-mm-dd" and times
 * of day as "HH:MM" (24-hour); people only ever see "14 Jan" and "7:30 PM".
 */

/** yyyy-mm-dd in local time */
export function isoDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Midnight at the start of that day, local time */
export function parseDay(day: string) {
  return new Date(`${day}T00:00:00`);
}

/** Whole days from a to b */
export function daysBetween(a: string, b: string) {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86400000);
}

/** The 42 days (6 weeks, Monday first) a month's page shows */
export function monthGrid(year: number, month: number) {
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - offset + i));
}

/** "3 Dec", "3 Dec 2025" when it isn't this year */
export function dayLabel(date: string | null | undefined, opts: { weekday?: boolean } = {}) {
  if (!date) return "";
  const d = new Date(date.length === 10 ? `${date}T00:00:00` : date);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    weekday: opts.weekday ? "short" : undefined,
  });
}

/** A time of day ("19:30") the way people read it: "7:30 PM" */
export function clockLabel(time: string) {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** The time of day of a moment, in your own time zone, as "HH:MM" */
export function timeOfDay(moment: string | Date) {
  const d = new Date(moment);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** "7:30 PM", in your own time zone. A 24-hour choice would go here. */
export function timeLabel(moment: string | Date) {
  return clockLabel(timeOfDay(moment));
}
