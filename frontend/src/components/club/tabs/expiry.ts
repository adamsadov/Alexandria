/**
 * When club announcements come down (#76). Every choice lands at the end
 * of a day (23:59 local), so a notice posted at 9pm for "1 day" stays up
 * all of tomorrow, and the board can say "comes down tomorrow" plainly.
 */
import type { Announcement } from "@/lib/clubRoom";

export type KeepFor = "1d" | "3d" | "1w" | "2w" | "1m" | "forever" | "date" | "asis";

export const KEEP_CHOICES: { key: Exclude<KeepFor, "date" | "asis">; label: string }[] = [
  { key: "1d", label: "1 day" },
  { key: "3d", label: "3 days" },
  { key: "1w", label: "1 week" },
  { key: "2w", label: "2 weeks" },
  { key: "1m", label: "1 month" },
  { key: "forever", label: "Until I take it down" },
];

/** New announcements: two weeks covers a meeting notice without piling up */
export const DEFAULT_KEEP: KeepFor = "2w";

/** In its last day the sheet's corner curls, the line turns red, and members see when it comes down */
export const SOON_MS = 24 * 3600 * 1000;

const DAYS: Partial<Record<KeepFor, number>> = { "1d": 1, "3d": 3, "1w": 7, "2w": 14 };

export function endOfDay(d: Date) {
  const e = new Date(d);
  e.setHours(23, 59, 0, 0);
  return e;
}

/** The moment a choice comes down, or null for "until I take it down" */
export function comesDownAt(key: KeepFor, date: string, current: string | null = null): Date | null {
  if (key === "asis") return current ? new Date(current) : null;
  if (key === "forever") return null;
  if (key === "date") return date ? new Date(`${date}T23:59:00`) : null;
  const d = new Date();
  if (key === "1m") d.setMonth(d.getMonth() + 1);
  else d.setDate(d.getDate() + (DAYS[key] ?? 14));
  return endOfDay(d);
}

export function isLive(a: Pick<Announcement, "is_pinned" | "expires_on">, now = Date.now()) {
  return !!a.is_pinned || !a.expires_on || new Date(a.expires_on).getTime() > now;
}

export function msLeft(a: Pick<Announcement, "expires_on">, now = Date.now()) {
  return a.expires_on ? new Date(a.expires_on).getTime() - now : Infinity;
}

function calendarDaysBetween(from: Date, to: Date) {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

/** "in 20 minutes", "tonight", "tomorrow", "on Friday", "on 3 Jan" */
export function downWhen(when: Date | string, now = new Date()) {
  const d = typeof when === "string" ? new Date(when) : when;
  const ms = d.getTime() - now.getTime();
  if (ms <= 0) return "now";
  if (ms < 3600000) {
    const m = Math.max(1, Math.round(ms / 60000));
    return `in ${m} minute${m === 1 ? "" : "s"}`;
  }
  const days = calendarDaysBetween(now, d);
  if (days === 0) return d.getHours() >= 17 ? "tonight" : `at ${d.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit" })}`;
  if (days === 1) return "tomorrow";
  if (days < 7) return `on ${d.toLocaleDateString("en-GB", { weekday: "long" })}`;
  return `on ${longDate(d)}`;
}

/** "3 January", with the year when it isn't this one */
export function longDate(d: Date) {
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
}
