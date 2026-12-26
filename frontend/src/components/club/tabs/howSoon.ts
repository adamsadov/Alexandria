import { EVENT_MS } from "@/lib/calendarLinks";
import { daysBetween, isoDay } from "@/lib/dates";

/** An event counts as on for an hour, then it's over */
export const isOver = (startsAt: string, now: number) => new Date(startsAt).getTime() + EVENT_MS <= now;

/** "in 25 minutes", "in 3 hours", "tomorrow", "in 4 days"; "now" while it's on and null once it's over */
export function howSoon(startsAt: string, now: number): string | null {
  if (isOver(startsAt, now)) return null;
  const minutes = Math.ceil((new Date(startsAt).getTime() - now) / 60000);
  if (minutes <= 0) return "now";
  if (minutes < 60) return minutes === 1 ? "in a minute" : `in ${minutes} minutes`;
  const days = daysBetween(isoDay(new Date(now)), isoDay(new Date(startsAt)));
  if (days === 0) {
    const hours = Math.round(minutes / 60);
    return hours === 1 ? "in an hour" : `in ${hours} hours`;
  }
  return days === 1 ? "tomorrow" : `in ${days} days`;
}
