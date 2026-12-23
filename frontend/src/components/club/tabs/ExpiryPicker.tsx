"use client";

/**
 * "Keep it up" on the announcement form (#76): a row of chips, an exact
 * date if you want one, and a line that says, in plain words, when the
 * sheet comes off the board.
 *
 *   KEEP IT UP
 *   (1 day) (3 days) (1 week) [2 weeks] (1 month) (Until I take it down) (📅 Pick a date)
 *   ⌛ Comes down on Sunday · 5 January
 */
import { CalendarDays, Hourglass } from "lucide-react";
import { useId } from "react";
import { isoDay } from "@/lib/clubRoom";
import { comesDownAt, downWhen, KEEP_CHOICES, longDate, type KeepFor } from "./expiry";
import styles from "./Announcements.module.css";

export function ExpiryPicker({
  value,
  date,
  onChange,
  current,
  pinned,
  compact,
}: {
  value: KeepFor;
  date: string;
  onChange: (value: KeepFor, date: string) => void;
  /** Editing: the time it comes down now, offered as "As it is" */
  current?: string | null;
  pinned?: boolean;
  /** Putting one back up from the past ones: no exact date, no heading */
  compact?: boolean;
}) {
  const id = useId();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const inAYear = new Date();
  inAYear.setDate(inAYear.getDate() + 365);

  const when = comesDownAt(value, date, current ?? null);
  const sentence = verdict(value, when, !!pinned, date);

  const chip = (key: KeepFor, label: React.ReactNode) => (
    <button
      key={key}
      type="button"
      role="radio"
      aria-checked={value === key}
      className={styles.chip}
      onClick={() => onChange(key, key === "date" && !date ? isoDay(nextWeek()) : date)}
    >
      {label}
    </button>
  );

  return (
    <fieldset className={styles.keep} data-compact={compact || undefined}>
      {!compact && (
        <legend id={`${id}-l`} className={styles.keepLabel}>
          Keep it up
        </legend>
      )}
      <div className={styles.chips} role="radiogroup" aria-label={compact ? "Keep it up for" : undefined} aria-labelledby={compact ? undefined : `${id}-l`}>
        {current !== undefined && chip("asis", "As it is")}
        {KEEP_CHOICES.map((c) => chip(c.key, c.label))}
        {!compact &&
          chip(
            "date",
            <>
              <CalendarDays aria-hidden />
              Pick a date
            </>
          )}
      </div>
      {value === "date" && !compact && (
        <label className={styles.dateRow}>
          <span>Comes down at the end of</span>
          <input
            type="date"
            className={styles.dateInput}
            value={date}
            min={isoDay(tomorrow)}
            max={isoDay(inAYear)}
            onChange={(e) => onChange("date", e.target.value)}
            required
          />
        </label>
      )}
      <p key={sentence} className={styles.verdict} aria-live="polite">
        <Hourglass aria-hidden />
        <span>{sentence}</span>
      </p>
    </fieldset>
  );
}

function nextWeek() {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  return d;
}

function verdict(value: KeepFor, when: Date | null, pinned: boolean, date: string) {
  if (value === "date" && !date) return "Pick the day it comes down.";
  const plain = when ? `comes down ${downWhen(when)}` : null;
  const full = when && !/^on \d/.test(downWhen(when)) ? ` · ${longDate(when)}` : "";
  if (pinned) {
    return plain ? `Pinned, so it stays up. Once unpinned, it ${plain}${full}.` : "Pinned, and stays up until you take it down.";
  }
  return plain ? `It ${plain}${full}.` : "Stays up until you take it down.";
}
