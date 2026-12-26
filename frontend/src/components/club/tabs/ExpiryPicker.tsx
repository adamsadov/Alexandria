"use client";

/**
 * "Keep it up" on the announcement form (#76): a row of chips, an exact
 * date if you want one, and a line that says, in plain words, when the
 * sheet comes off the board.
 *
 *   KEEP IT UP
 *   (1 day) (3 days) (1 week) [2 weeks] (1 month) (Until I take it down) (📅 Pick a date)
 *   It comes down **on Sunday** · 5 January.
 */
import { CalendarDays } from "lucide-react";
import { useId } from "react";
import { DatePicker } from "@/components/ui/DatePicker";
import { isoDay } from "@/lib/dates";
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
  const line = verdict(value, when, !!pinned, date);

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
        <div className={styles.dateRow}>
          <span>Comes down at the end of</span>
          <DatePicker
            label="Comes down at the end of"
            className={styles.dateInput}
            value={date}
            min={isoDay(tomorrow)}
            max={isoDay(inAYear)}
            onChange={(day) => onChange("date", day)}
          />
        </div>
      )}
      <p key={line.key} className={styles.verdict} aria-live="polite">
        {line.text}
      </p>
    </fieldset>
  );
}

function nextWeek() {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  return d;
}

/** The line under the chips, with the "when" in bold; key re-runs its fade-in when it changes */
function verdict(value: KeepFor, when: Date | null, pinned: boolean, date: string) {
  if (value === "date" && !date) return { key: "pick", text: "Pick the day it comes down." };
  if (!when) {
    const text = pinned ? "Pinned, and stays up until you take it down." : "Stays up until you take it down.";
    return { key: text, text };
  }
  const plain = downWhen(when);
  const full = /^on \d/.test(plain) ? "" : ` · ${longDate(when)}`;
  const comesDown = (
    <>
      comes down <strong>{plain}</strong>
      {full}.
    </>
  );
  return {
    key: `${pinned}${plain}${full}`,
    text: pinned ? <>Pinned, so it stays up. Once unpinned, it {comesDown}</> : <>It {comesDown}</>,
  };
}
