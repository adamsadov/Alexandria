"use client";

/**
 * The club's calendar: its events (#61) and the window it's reading in.
 *
 *   ┌ 14 JAN  Next up in 3 days · Discussion night … ───────────┐  NextUp
 *   └───────────────────────────────────────────────────────────┘
 *   January 2027                          [‹] [Today] [›]
 *   Mon  Tue  Wed  Thu  Fri  Sat  Sun     ┌ The plan ───────────────┐
 *   ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░     │ [cover] Dune            │
 *    11   12   13   14   15   16   17     │ 1 Jan – 28 Feb · 59 days│
 *             [Discussion night 7:30 PM]  │ (Update reading window) │
 *                                         │ After that              │
 *                                         │ 28 Author call          │
 *                                         │ Past events ▾           │
 *                                         └─────────────────────────┘
 *
 * The shaded band is the reading window. Events are the club's own, need no
 * schedule, and each wears a colour its owners picked. Owners press any day
 * from today on to add one. ?event=<id> opens that event (the bell uses it).
 */
import { FormEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarPlus, ChevronDown, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { DatePicker } from "@/components/ui/DatePicker";
import { useSmoothHeight } from "@/hooks/useSmoothHeight";
import { joinAuthors } from "@/lib/books";
import type { ClubDetail } from "@/lib/clubs";
import {
  createSchedule,
  deleteSchedule,
  fetchEvents,
  fetchSchedules,
  updateSchedule,
  type ClubEvent,
  type Schedule,
} from "@/lib/clubRoom";
import { dayLabel, daysBetween, isoDay, monthGrid, parseDay, timeLabel } from "@/lib/dates";
import { EventDialog, type Editing } from "./EventDialog";
import { isOver } from "./howSoon";
import { NextUp } from "./NextUp";
import { ScheduleSkeleton } from "./TabSkeletons";
import { useReplies } from "./useReplies";
import styles from "./Schedule.module.css";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const eventDay = (e: ClubEvent) => isoDay(new Date(e.starts_at));

/** The time now, kept fresh so "in 5 minutes" and "Happening now" stay true */
function useNow(every = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), every);
    return () => window.clearInterval(timer);
  }, [every]);
  return now;
}

export function ScheduleTab({
  club,
  isOwner,
  onChanged,
}: {
  club: ClubDetail;
  isOwner: boolean;
  onChanged: () => void;
}) {
  const [schedules, setSchedules] = useState<Schedule[] | null>(null);
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const now = useNow();
  const today = isoDay(new Date(now));
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [direction, setDirection] = useState<"next" | "prev" | null>(null);

  const loadedOn = useRef(today);
  useEffect(() => {
    const today = loadedOn.current;
    const controller = new AbortController();
    Promise.all([fetchSchedules(club.id, controller.signal), fetchEvents(club.id, controller.signal)])
      .then(([list, clubEvents]) => {
        setEvents(clubEvents);
        setSchedules(list);
        const active = list.find((s) => s.is_active);
        // Open on the window's first month unless today is inside it
        if (active && !(active.start_date <= today && today <= active.end_date)) {
          const start = parseDay(active.start_date);
          setCursor({ y: start.getFullYear(), m: start.getMonth() });
        }
      })
      .catch((err) => !controller.signal.aborted && setError(err.message));
    return () => controller.abort();
  }, [club.id]);

  // Only the live schedule: ones for books the club set down stay as records
  const schedule = schedules?.find((s) => s.is_active) ?? null;
  const sorted = useMemo(() => [...events].sort((a, b) => a.starts_at.localeCompare(b.starts_at)), [events]);
  const byDay = useMemo(() => {
    const map = new Map<string, ClubEvent[]>();
    for (const event of sorted) map.set(eventDay(event), [...(map.get(eventDay(event)) ?? []), event]);
    return map;
  }, [sorted]);
  const past = sorted.filter((e) => isOver(e.starts_at, now)).reverse(); // latest first
  const [next, ...later] = sorted.filter((e) => !isOver(e.starts_at, now));

  const opened = useRef(0);
  const open = useCallback((what: Omit<Editing, "n">) => setEditing({ ...what, n: ++opened.current }), []);
  const openEvent = useCallback(
    (event: ClubEvent) => {
      const d = new Date(event.starts_at);
      setCursor({ y: d.getFullYear(), m: d.getMonth() });
      open({ event });
    },
    [open]
  );

  const { reply, failed, viewerId } = useReplies(
    club.id,
    useCallback((id, replies) => setEvents((list) => list.map((e) => (e.id === id ? { ...e, replies } : e))), [])
  );
  const replying = (id?: number) => ({ viewerId, onReply: reply, failed: failed && failed.id === id ? failed.message : null });

  // ?event=<id>: open it, then drop it from the address so it can be followed again
  const askedEvent = useSearchParams().get("event");
  useEffect(() => {
    if (!askedEvent || !schedules) return;
    const event = events.find((e) => String(e.id) === askedEvent);
    if (event) openEvent(event);
    const url = new URL(window.location.href);
    url.searchParams.delete("event");
    window.history.replaceState(null, "", url);
  }, [askedEvent, schedules, events, openEvent]);

  function replace(next: Schedule | null, removedId?: number) {
    setSchedules((list) => {
      const rest = (list ?? []).filter((s) => s.id !== (next?.id ?? removedId));
      return next ? [next, ...rest.map((s) => ({ ...s, is_active: false }))] : rest;
    });
    onChanged();
  }

  function step(delta: number) {
    setDirection(delta > 0 ? "next" : "prev");
    setCursor(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  }

  if (error && !schedules) return <p className={styles.error}>{error}</p>;
  if (!schedules) return <ScheduleSkeleton />;

  const days = monthGrid(cursor.y, cursor.m);
  const monthName = new Date(cursor.y, cursor.m, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const inWindow = (d: string) => !!schedule && schedule.start_date <= d && d <= schedule.end_date;

  return (
    <div className={styles.schedule}>
      {next && (
        <NextUp key={next.id} event={next} now={now} clubId={club.id} clubName={club.name} onOpen={() => openEvent(next)} {...replying(next.id)} />
      )}

      <section className={styles.calendar} aria-label="The club's calendar">
        <header className={styles.calHead}>
          <h2 className={styles.month} aria-live="polite">
            {monthName}
          </h2>
          <div className={styles.nav}>
            <button type="button" className={styles.navButton} onClick={() => step(-1)} aria-label="Previous month">
              <ChevronLeft aria-hidden />
            </button>
            <button
              type="button"
              className={styles.todayButton}
              onClick={() => {
                const d = new Date();
                setDirection(null);
                setCursor({ y: d.getFullYear(), m: d.getMonth() });
              }}
            >
              Today
            </button>
            <button type="button" className={styles.navButton} onClick={() => step(1)} aria-label="Next month">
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
            const canAdd = isOwner && iso >= today; // events are ahead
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
                    onClick={() => open({ date: iso })}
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
                    onClick={() => open({ event })}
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
        {(schedule || isOwner) && (
          <p className={styles.legend}>
            {schedule && (
              <span>
                <i className={styles.legendBand} aria-hidden /> Reading window
              </span>
            )}
            {isOwner && <span className={styles.legendHint}>Pick a day to add an event.</span>}
          </p>
        )}
      </section>

      <Plan
        club={club}
        schedule={schedule}
        later={later}
        past={past}
        hasNext={!!next}
        isOwner={isOwner}
        today={today}
        onSaved={(s) => replace(s)}
        onRemoved={(id) => replace(null, id)}
        onAdd={() => open({ date: today })}
        onOpen={openEvent}
      />

      <EventDialog
        editing={editing}
        events={events}
        replying={replying(editing?.event?.id)}
        isOwner={isOwner}
        clubId={club.id}
        clubName={club.name}
        onClose={() => setEditing(null)}
        onSaved={(e, isNew) => setEvents((list) => (isNew ? [...list, e] : list.map((x) => (x.id === e.id ? e : x))))}
        onDeleted={(id) => setEvents((list) => list.filter((x) => x.id !== id))}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ the plan card */

function Plan({
  club,
  schedule,
  later,
  past,
  hasNext,
  isOwner,
  today,
  onSaved,
  onRemoved,
  onAdd,
  onOpen,
}: {
  club: ClubDetail;
  schedule: Schedule | null;
  /** The events after the one on NextUp, soonest first */
  later: ClubEvent[];
  past: ClubEvent[];
  hasNext: boolean;
  isOwner: boolean;
  today: string;
  onSaved: (s: Schedule) => void;
  onRemoved: (id: number) => void;
  onAdd: () => void;
  onOpen: (event: ClubEvent) => void;
}) {
  const id = useId();
  const [editingDates, setEditingDates] = useState(false);
  const [start, setStart] = useState(schedule?.start_date ?? today);
  const [end, setEnd] = useState(schedule?.end_date ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  // The form and the question before deleting open in place of the dates, and
  // the card grows to fit
  const windowBox = useSmoothHeight<HTMLDivElement>(editingDates ? "dates" : confirmRemove ? "delete" : "");
  const updateButton = useRef<HTMLButtonElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);

  const book = schedule?.book_details ?? club.book_details;
  const authors = book?.authors?.length ? joinAuthors(book.authors) : null;

  useEffect(() => {
    setStart(schedule?.start_date ?? today);
    setEnd(schedule?.end_date ?? "");
  }, [schedule, today]);

  function stopEditing() {
    setEditingDates(false);
    setError(null);
    setStart(schedule?.start_date ?? today);
    setEnd(schedule?.end_date ?? "");
    requestAnimationFrame(() => updateButton.current?.focus({ preventScroll: true }));
  }

  async function saveDates(e: FormEvent) {
    e.preventDefault();
    if (!start || !end || end < start) {
      setError("The finish has to come after the start.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const saved = schedule
        ? await updateSchedule(club.id, schedule.id, { start_date: start, end_date: end })
        : await createSchedule(club.id, { book: club.book!, start_date: start, end_date: end });
      onSaved(saved);
      setEditingDates(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the dates.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!schedule) return;
    setBusy(true);
    try {
      await deleteSchedule(club.id, schedule.id);
      onRemoved(schedule.id);
      setConfirmRemove(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete it.");
    } finally {
      setBusy(false);
    }
  }

  const dateForm = (
    <form className={styles.dateForm} onSubmit={saveDates} noValidate>
      <div className={styles.dateRow}>
        <label htmlFor={`${id}-s`}>Start</label>
        <DatePicker
          id={`${id}-s`}
          label="Start"
          value={start}
          onChange={(day) => {
            setStart(day);
            setError(null);
            if (end && end < day) setEnd("");
          }}
        />
      </div>
      <div className={styles.dateRow}>
        <label htmlFor={`${id}-e`}>Finish</label>
        <DatePicker
          id={`${id}-e`}
          label="Finish"
          value={end}
          min={start || undefined}
          onChange={(day) => {
            setEnd(day);
            setError(null);
          }}
        />
      </div>
      {error && (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      )}
      <div className={styles.dateActions}>
        {schedule && (
          <button type="button" className={styles.secondary} onClick={stopEditing} disabled={busy}>
            Cancel
          </button>
        )}
        <button type="submit" className={styles.primary} disabled={busy}>
          {busy ? "Saving" : schedule ? "Save the window" : "Set the schedule"}
        </button>
      </div>
    </form>
  );

  if (!schedule) {
    return (
      <aside className={styles.plan} aria-label="The plan">
        <h3 className={styles.planTitle}>No schedule yet</h3>
        {!club.book ? (
          <p className={styles.planNote}>
            {isOwner ? "Pick the club's book first (Books tab), then set its dates here." : "The club hasn't picked a book yet."}
          </p>
        ) : isOwner ? (
          <>
            <p className={styles.planNote}>
              Give everyone a window to read <em>{club.book_details?.title}</em> in.
            </p>
            {dateForm}
          </>
        ) : (
          <p className={styles.planNote}>The owners haven&apos;t set dates yet. Read at your own pace for now.</p>
        )}
        <EventList later={later} past={past} hasNext={hasNext} isOwner={isOwner} onAdd={onAdd} onOpen={onOpen} />
      </aside>
    );
  }

  const total = daysBetween(schedule.start_date, schedule.end_date) + 1;
  const elapsed = Math.min(Math.max(daysBetween(schedule.start_date, today) + 1, 0), total);
  const pages = book?.page_count ?? null;
  const pace = pages ? Math.max(1, Math.round(pages / total)) : null;
  const percent = Math.round((elapsed / total) * 100);

  return (
    <aside className={styles.plan} aria-label="The plan">
      {book && (
        <div className={styles.planBook}>
          <span className={styles.planCover}>
            <BookCover src={book.cover_url} title={book.title} author={authors ?? undefined} />
          </span>
          <div>
            <h3 className={styles.planTitle}>{book.title}</h3>
            {authors && <p className={styles.planBy}>{authors}</p>}
          </div>
        </div>
      )}

      <div ref={windowBox} className={styles.window}>
        {editingDates ? (
          dateForm
        ) : confirmRemove ? (
          <div className={styles.confirm} role="group" aria-label="Delete the reading window?">
            <p>Delete the reading window? The club&apos;s events stay. This can&apos;t be undone.</p>
            {error && (
              <p className={styles.formError} role="alert">
                {error}
              </p>
            )}
            <button
              ref={keepButton}
              type="button"
              className={styles.secondary}
              onClick={() => {
                setConfirmRemove(false);
                setError(null);
                requestAnimationFrame(() => deleteButton.current?.focus({ preventScroll: true }));
              }}
              disabled={busy}
            >
              Keep it
            </button>
            <button data-danger="solid" type="button" className={styles.primary} onClick={remove} disabled={busy}>
              {busy ? "Deleting" : "Delete it"}
            </button>
          </div>
        ) : (
          <div className={styles.windowFacts}>
            <div className={styles.windowHead}>
              <h4>Reading window</h4>
              {isOwner && (
                <button
                  ref={deleteButton}
                  data-action="delete"
                  data-danger="text"
                  type="button"
                  className={styles.deleteWindow}
                  aria-label="Delete reading window"
                  onClick={() => {
                    setConfirmRemove(true);
                    requestAnimationFrame(() => keepButton.current?.focus({ preventScroll: true }));
                  }}
                >
                  <Trash2 aria-hidden />
                  <span>Delete</span>
                </button>
              )}
            </div>
            <dl className={styles.facts}>
              <div>
                <dt>Dates</dt>
                <dd>
                  {dayLabel(schedule.start_date)} – {dayLabel(schedule.end_date)}
                </dd>
              </div>
              <div>
                <dt>Length</dt>
                <dd>{total} days</dd>
              </div>
              {pace && (
                <div>
                  <dt>Pace</dt>
                  <dd>about {pace} pages a day</dd>
                </div>
              )}
            </dl>
            {isOwner && (
              <button
                ref={updateButton}
                data-action="edit"
                type="button"
                className={styles.updateWindow}
                onClick={() => {
                  setEditingDates(true);
                  requestAnimationFrame(() => document.getElementById(`${id}-s`)?.focus({ preventScroll: true }));
                }}
              >
                <Pencil aria-hidden />
                Update reading window
              </button>
            )}
          </div>
        )}
      </div>

      <div className={styles.time} aria-label={`Day ${elapsed} of ${total}`}>
        <div className={styles.timeTrack}>
          <span style={{ width: `${percent}%` }} />
        </div>
        <p>
          {today < schedule.start_date
            ? `Starts in ${daysBetween(today, schedule.start_date) === 1 ? "a day" : `${daysBetween(today, schedule.start_date)} days`}`
            : today > schedule.end_date
              ? "The window has closed"
              : `Day ${elapsed} of ${total}`}
        </p>
      </div>

      <EventList later={later} past={past} hasNext={hasNext} isOwner={isOwner} onAdd={onAdd} onOpen={onOpen} />
    </aside>
  );
}

/* ------------------------------------------------------------------ the events after the next */

function EventList({
  later,
  past,
  hasNext,
  isOwner,
  onAdd,
  onOpen,
}: {
  later: ClubEvent[];
  past: ClubEvent[];
  hasNext: boolean;
  isOwner: boolean;
  onAdd: () => void;
  onOpen: (event: ClubEvent) => void;
}) {
  const [showPast, setShowPast] = useState(false);

  const row = (event: ClubEvent) => {
    const links = event.links?.length ?? 0;
    return (
      <li key={event.id}>
        <button type="button" className={styles.eventRow} data-event-color={event.color} onClick={() => onOpen(event)}>
          <span className={styles.eventDay} aria-hidden>
            {new Date(event.starts_at).getDate()}
          </span>
          <span className={styles.eventText}>
            <span className={styles.eventName}>{event.title}</span>
            <span className={styles.eventMeta}>
              {dayLabel(event.starts_at, { weekday: true })}, {timeLabel(event.starts_at)}
              {event.replies.going > 0 && !past.includes(event) && ` · ${event.replies.going} going`}
              {links > 0 && ` · ${links} ${links === 1 ? "link" : "links"}`}
            </span>
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className={styles.events}>
      <h4 className={styles.eventsTitle}>{hasNext && later.length ? "After that" : "Events"}</h4>
      {later.length ? (
        <ol className={styles.eventRows}>{later.map(row)}</ol>
      ) : (
        <p className={styles.planNote}>
          {hasNext
            ? "Nothing planned after the next one."
            : isOwner
              ? "Set a night to meet, and link what everyone needs."
              : "Nothing coming up yet."}
        </p>
      )}
      {isOwner && (
        <button data-action="add" type="button" className={styles.addEvent} onClick={onAdd}>
          <CalendarPlus aria-hidden />
          Add an event
        </button>
      )}
      {past.length > 0 && (
        <div className={styles.past}>
          <button type="button" className={styles.pastToggle} aria-expanded={showPast} onClick={() => setShowPast((v) => !v)}>
            Past events
            <span className={styles.pastCount}>{past.length}</span>
            <ChevronDown aria-hidden />
          </button>
          <div className={styles.pastDrawer} data-open={showPast || undefined} inert={!showPast}>
            <ol className={styles.eventRows}>{past.map(row)}</ol>
          </div>
        </div>
      )}
    </div>
  );
}
