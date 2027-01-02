"use client";

/**
 * A month of the club: the reading window as a band across its days, and each
 * event as a tab in its own colour. With onAdd, any day from today on can be
 * pressed to add an event.
 */
import { useMemo } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import type { ClubEvent, Schedule } from "@/lib/clubRoom";
import { isoDay, monthGrid, timeLabel } from "@/lib/dates";
import { isOver } from "./howSoon";
import styles from "./Schedule.module.css";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const eventDay = (e: ClubEvent) => isoDay(new Date(e.starts_at));

export function ClubCalendar({
  cursor,
  direction,
  onStep,
  onToday,
  events,
  schedule,
  now,
  onOpen,
  onAdd,
}: {
  /** The month on show */
  cursor: { y: number; m: number };
  /** Which way it was turned, so it slides in from that side */
  direction: "next" | "prev" | null;
  onStep: (delta: 1 | -1) => void;
  onToday: () => void;
  /** Soonest first */
  events: ClubEvent[];
  schedule: Pick<Schedule, "start_date" | "end_date"> | null;
  now: number;
  onOpen: (event: ClubEvent) => void;
  onAdd?: (day: string) => void;
}) {
  const today = isoDay(new Date(now));
  const byDay = useMemo(() => {
    const map = new Map<string, ClubEvent[]>();
    for (const event of events) map.set(eventDay(event), [...(map.get(eventDay(event)) ?? []), event]);
    return map;
  }, [events]);
  const days = monthGrid(cursor.y, cursor.m);
  const monthName = new Date(cursor.y, cursor.m, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const inWindow = (d: string) => !!schedule && schedule.start_date <= d && d <= schedule.end_date;

  return (
    <section className={styles.calendar} aria-label="The club's calendar">
      <header className={styles.calHead}>
        <h2 className={styles.month} aria-live="polite">
          {monthName}
        </h2>
        <div className={styles.nav}>
          <button type="button" className={styles.navButton} onClick={() => onStep(-1)} aria-label="Previous month">
            <ChevronLeft aria-hidden />
          </button>
          <button type="button" className={styles.todayButton} onClick={onToday}>
            Today
          </button>
          <button type="button" className={styles.navButton} onClick={() => onStep(1)} aria-label="Next month">
            <ChevronRight aria-hidden />
          </button>
        </div>
      </header>

      <div className={styles.weekdays} aria-hidden>
        {WEEKDAYS.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>

      <div className={styles.grid} key={`${cursor.y}-${cursor.m}`} data-dir={direction ?? undefined} role="grid">
        {days.map((date) => {
          const iso = isoDay(date);
          const here = byDay.get(iso) ?? [];
          const inside = inWindow(iso);
          const label = `${date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}${
            inside ? ", reading" : ""
          }${here.length ? `, ${here.map((e) => e.title).join(", ")}` : ""}`;
          const prevIn = inWindow(isoDay(new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1)));
          const nextIn = inWindow(isoDay(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)));
          const canAdd = !!onAdd && iso >= today; // events are ahead
          return (
            <div
              key={iso}
              role="gridcell"
              className={styles.day}
              data-out={date.getMonth() !== cursor.m || undefined}
              data-today={iso === today || undefined}
              data-in={inside || undefined}
              data-start={(inside && (!prevIn || date.getDay() === 1)) || undefined}
              data-end={(inside && (!nextIn || date.getDay() === 0)) || undefined}
              data-past={iso < today || undefined}
            >
              {canAdd ? (
                <button
                  type="button"
                  className={styles.dayButton}
                  aria-label={`${label}. Add an event`}
                  onClick={() => onAdd(iso)}
                >
                  <span className={styles.dayNum}>{date.getDate()}</span>
                  <span className={styles.addHint} aria-hidden>
                    <Plus />
                  </span>
                </button>
              ) : (
                <span className={styles.dayNum} aria-label={label}>
                  {date.getDate()}
                </span>
              )}
              {here.map((event) => (
                <button
                  key={event.id}
                  type="button"
                  className={styles.tab}
                  data-event-color={event.color}
                  data-done={isOver(event.starts_at, now) || undefined}
                  title={`${event.title}, ${timeLabel(event.starts_at)}`}
                  onClick={() => onOpen(event)}
                >
                  <span className={styles.tabTitle}>{event.title}</span>
                  <span className={styles.tabSmall}>{timeLabel(event.starts_at)}</span>
                </button>
              ))}
              {iso === schedule?.start_date && <span className={styles.edgeTag}>Start</span>}
              {iso === schedule?.end_date && <span className={styles.edgeTag}>Finish</span>}
            </div>
          );
        })}
      </div>
      {(schedule || onAdd) && (
        <p className={styles.legend}>
          {schedule && (
            <span>
              <i className={styles.legendBand} aria-hidden /> Reading window
            </span>
          )}
          {onAdd && <span className={styles.legendHint}>Pick a day to add an event.</span>}
        </p>
      )}
    </section>
  );
}
