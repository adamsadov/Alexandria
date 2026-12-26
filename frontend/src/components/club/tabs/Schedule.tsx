"use client";

/**
 * The reading schedule as a big calendar.
 *
 *   December 2026                         [‹] [Today] [›]
 *   Mon  Tue  Wed  Thu  Fri  Sat  Sun     ┌ The plan ───────────────┐
 *   ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░     │ [cover] Dune            │
 *    1    2    3    4    5    6    7      │ 1 Dec – 31 Jan · 62 days│
 *   ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░     │ ~7 pages a day          │
 *    8    9   (10)  11   12   13   14     │ Stops                   │
 *             [Part one, pp. 1–80]        │ ✓ Part one   10 Dec     │
 *                  [19:30 Book night]     │ ▪ Book night 11 Dec     │
 *                                         │ ○ Part two   24 Dec     │
 *                                         │ Past events ▾           │
 *                                         └─────────────────────────┘
 *
 * The shaded band is the reading window. Gold tabs are stops (milestones of
 * the schedule); green ones are events (#61), which are the club's own and
 * need no schedule. Owners click any day to add either, and set or move the
 * window from the plan card. ?event=<id> opens that event (the bell uses it).
 */
import { FormEvent, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarClock, CalendarPlus, Check, ChevronDown, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { joinAuthors } from "@/lib/books";
import type { ClubDetail } from "@/lib/clubs";
import {
  createSchedule,
  dayLabel,
  deleteSchedule,
  fetchEvents,
  fetchSchedules,
  isoDay,
  timeLabel,
  updateSchedule,
  type ClubEvent,
  type Milestone,
  type Schedule,
} from "@/lib/clubRoom";
import { EntryDialog, type Editing } from "./EntryDialog";
import { ScheduleSkeleton } from "./TabSkeletons";
import styles from "./Schedule.module.css";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function parseDay(d: string) {
  return new Date(`${d}T00:00:00`);
}

function daysBetween(a: string, b: string) {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86400000);
}

/** The 42 days (6 weeks, Monday first) the month grid shows */
function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - offset + i));
}

/** A stop or an event, on its day */
type Entry = { kind: "stop"; day: string; stop: Milestone } | { kind: "event"; day: string; event: ClubEvent };

const eventDay = (e: ClubEvent) => isoDay(new Date(e.starts_at));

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
  const today = isoDay(new Date());
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [editing, setEditing] = useState<Editing | null>(null);
  const [direction, setDirection] = useState<"next" | "prev" | null>(null);

  useEffect(() => {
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
  }, [club.id, today]);

  // Only the live schedule: ones for books the club set down stay as records
  const schedule = schedules?.find((s) => s.is_active) ?? null;
  const milestones = useMemo(
    () => [...(schedule?.milestones ?? [])].sort((a, b) => a.target_date.localeCompare(b.target_date)),
    [schedule]
  );
  // Both kinds in one line, by day; on the same day, the stop and then events by time
  const entries = useMemo<Entry[]>(
    () =>
      [
        ...milestones.map((stop): Entry => ({ kind: "stop", day: stop.target_date, stop })),
        ...[...events]
          .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
          .map((event): Entry => ({ kind: "event", day: eventDay(event), event })),
      ].sort((a, b) => a.day.localeCompare(b.day)),
    [milestones, events]
  );
  const byDay = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const entry of entries) map.set(entry.day, [...(map.get(entry.day) ?? []), entry]);
    return map;
  }, [entries]);

  const opened = useRef(0);
  const open = useCallback((what: Omit<Editing, "n">) => setEditing({ ...what, n: ++opened.current }), []);
  const openEntry = useCallback(
    (entry: Entry) => {
      const d = parseDay(entry.day);
      setCursor({ y: d.getFullYear(), m: d.getMonth() });
      open({ ...entry, date: entry.day });
    },
    [open]
  );

  // ?event=<id>: open it, then drop it from the address so it can be followed again
  const askedEvent = useSearchParams().get("event");
  useEffect(() => {
    if (!askedEvent || !schedules) return;
    const event = events.find((e) => String(e.id) === askedEvent);
    if (event) openEntry({ kind: "event", day: eventDay(event), event });
    const url = new URL(window.location.href);
    url.searchParams.delete("event");
    window.history.replaceState(null, "", url);
  }, [askedEvent, schedules, events, openEntry]);

  function replace(next: Schedule | null, removedId?: number) {
    setSchedules((list) => {
      const rest = (list ?? []).filter((s) => s.id !== (next?.id ?? removedId));
      return next ? [next, ...rest.map((s) => ({ ...s, is_active: false }))] : rest;
    });
    onChanged();
  }

  function patchMilestones(change: (list: Milestone[]) => Milestone[]) {
    if (!schedule) return;
    replace({ ...schedule, milestones: change(schedule.milestones) });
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
      <section className={styles.calendar} aria-label="Reading calendar">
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
            }${here.length ? `, ${here.map((e) => (e.kind === "stop" ? e.stop : e.event).title).join(", ")}` : ""}`;
            const prevIn = inWindow(isoDay(new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1)));
            const nextIn = inWindow(isoDay(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)));
            const canAdd = isOwner && (!!schedule || iso >= today); // with no schedule, only events, and those are ahead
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
                    aria-label={`${label}. Add to this day`}
                    onClick={() => open({ kind: schedule ? "stop" : "event", date: iso })}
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
                {here.map((entry) => {
                  const { title } = entry.kind === "stop" ? entry.stop : entry.event;
                  const small =
                    entry.kind === "event"
                      ? timeLabel(entry.event.starts_at)
                      : entry.stop.page_end
                        ? `pp. ${entry.stop.page_start ?? 1}–${entry.stop.page_end}`
                        : null;
                  return (
                    <button
                      key={`${entry.kind}-${(entry.kind === "stop" ? entry.stop : entry.event).id}`}
                      type="button"
                      className={styles.tab}
                      data-kind={entry.kind}
                      data-done={entry.day < today || undefined}
                      title={title}
                      onClick={() => open({ ...entry, date: entry.day })}
                    >
                      <span className={styles.tabTitle}>{title}</span>
                      {small && <span className={styles.tabSmall}>{small}</span>}
                    </button>
                  );
                })}
                {iso === schedule?.start_date && <span className={styles.edgeTag}>Start</span>}
                {iso === schedule?.end_date && <span className={styles.edgeTag}>Finish</span>}
              </div>
            );
          })}
        </div>
        <p className={styles.legend}>
          <span>
            <i className={styles.legendBand} aria-hidden /> Reading window
          </span>
          <span>
            <i className={styles.legendTab} data-kind="stop" aria-hidden /> A stop
          </span>
          <span>
            <i className={styles.legendTab} data-kind="event" aria-hidden /> An event
          </span>
          {isOwner && (
            <span className={styles.legendHint}>
              {schedule ? "Pick a day to add a stop or an event." : "Pick a day to add an event."}
            </span>
          )}
        </p>
      </section>

      <Plan
        club={club}
        schedule={schedule}
        entries={entries}
        isOwner={isOwner}
        today={today}
        onSaved={(s) => replace(s)}
        onRemoved={(id) => replace(null, id)}
        onAdd={(kind) => open({ kind, date: today })}
        onOpen={openEntry}
      />

      <EntryDialog
        editing={editing}
        isOwner={isOwner}
        schedule={schedule}
        clubId={club.id}
        onClose={() => setEditing(null)}
        onStopSaved={(m, isNew) => {
          patchMilestones((list) => (isNew ? [...list, m] : list.map((x) => (x.id === m.id ? m : x))));
          // events about it carry its name and day
          setEvents((list) => list.map((e) => (e.milestone === m.id ? { ...e, stop: m } : e)));
        }}
        onStopDeleted={(id) => {
          patchMilestones((list) => list.filter((x) => x.id !== id));
          setEvents((list) => list.map((e) => (e.milestone === id ? { ...e, milestone: null, stop: null } : e)));
        }}
        onEventSaved={(e, isNew) => setEvents((list) => (isNew ? [...list, e] : list.map((x) => (x.id === e.id ? e : x))))}
        onEventDeleted={(id) => setEvents((list) => list.filter((x) => x.id !== id))}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ the plan card */

function Plan({
  club,
  schedule,
  entries,
  isOwner,
  today,
  onSaved,
  onRemoved,
  onAdd,
  onOpen,
}: {
  club: ClubDetail;
  schedule: Schedule | null;
  entries: Entry[];
  isOwner: boolean;
  today: string;
  onSaved: (s: Schedule) => void;
  onRemoved: (id: number) => void;
  onAdd: (kind: Entry["kind"]) => void;
  onOpen: (entry: Entry) => void;
}) {
  const id = useId();
  const [editingDates, setEditingDates] = useState(false);
  const [start, setStart] = useState(schedule?.start_date ?? today);
  const [end, setEnd] = useState(schedule?.end_date ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const book = schedule?.book_details ?? club.book_details;
  const authors = book?.authors?.length ? joinAuthors(book.authors) : null;

  useEffect(() => {
    setStart(schedule?.start_date ?? today);
    setEnd(schedule?.end_date ?? "");
  }, [schedule, today]);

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
      onSaved({ ...saved, milestones: saved.milestones ?? schedule?.milestones ?? [] });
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
      setError(err instanceof Error ? err.message : "Couldn't take it down.");
    } finally {
      setBusy(false);
    }
  }

  const dateForm = (
    <form className={styles.dateForm} onSubmit={saveDates} noValidate>
      <label htmlFor={`${id}-s`}>
        <span>Start</span>
        <input id={`${id}-s`} type="date" value={start} onChange={(e) => setStart(e.target.value)} />
      </label>
      <label htmlFor={`${id}-e`}>
        <span>Finish</span>
        <input id={`${id}-e`} type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
      </label>
      {error && (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      )}
      <div className={styles.dateActions}>
        {schedule && (
          <button type="button" className={styles.secondary} onClick={() => setEditingDates(false)} disabled={busy}>
            Cancel
          </button>
        )}
        <button type="submit" className={styles.primary} disabled={busy}>
          {busy ? "Saving" : schedule ? "Save dates" : "Set the schedule"}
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
              Give everyone a window to read <em>{club.book_details?.title}</em> in. You can add stops on the way after.
            </p>
            {dateForm}
          </>
        ) : (
          <p className={styles.planNote}>The owners haven&apos;t set dates yet. Read at your own pace for now.</p>
        )}
        {(isOwner || entries.length > 0) && (
          <Timeline entries={entries} hasSchedule={false} isOwner={isOwner} today={today} onAdd={onAdd} onOpen={onOpen} />
        )}
      </aside>
    );
  }

  const total = daysBetween(schedule.start_date, schedule.end_date) + 1;
  const elapsed = Math.min(Math.max(daysBetween(schedule.start_date, today) + 1, 0), total);
  const pages = book?.page_count ?? null;
  const pace = pages ? Math.max(1, Math.round(pages / total)) : null;
  const nextStop = entries.find((e) => e.kind === "stop" && e.day >= today);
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

      {editingDates ? (
        dateForm
      ) : (
        <dl className={styles.facts}>
          <div>
            <dt>Window</dt>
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
      )}

      <div className={styles.time} aria-label={`Day ${elapsed} of ${total}`}>
        <div className={styles.timeTrack}>
          <span style={{ width: `${percent}%` }} />
        </div>
        <p>
          {today < schedule.start_date
            ? `Starts in ${daysBetween(today, schedule.start_date)} days`
            : today > schedule.end_date
              ? "The window has closed"
              : `Day ${elapsed} of ${total}`}
          {nextStop && <span> · next stop {dayLabel(nextStop.day)}</span>}
        </p>
      </div>

      <Timeline entries={entries} hasSchedule isOwner={isOwner} today={today} onAdd={onAdd} onOpen={onOpen} />

      {isOwner && !editingDates && (
        <div className={styles.planTools}>
          <button data-action="edit" type="button" className={styles.textButton} data-motion="edit" onClick={() => setEditingDates(true)}>
            <Pencil aria-hidden />
            Change dates
          </button>
          {confirmRemove ? (
            <span className={styles.confirm} role="alert">
              <span>Remove the schedule and all its stops? This can&apos;t be undone.</span>
              <button type="button" className={styles.dangerSmall} onClick={remove} disabled={busy}>
                {busy ? "Removing" : "Remove it"}
              </button>
              <button type="button" className={styles.textButton} onClick={() => setConfirmRemove(false)}>
                Keep
              </button>
            </span>
          ) : (
            <button data-action="delete" type="button" className={styles.textButton} data-motion="remove" onClick={() => setConfirmRemove(true)}>
              <Trash2 aria-hidden />
              Remove schedule
            </button>
          )}
        </div>
      )}
    </aside>
  );
}

/* ------------------------------------------------------------------ stops and events, in order */

function Timeline({
  entries,
  hasSchedule,
  isOwner,
  today,
  onAdd,
  onOpen,
}: {
  entries: Entry[];
  hasSchedule: boolean;
  isOwner: boolean;
  today: string;
  onAdd: (kind: Entry["kind"]) => void;
  onOpen: (entry: Entry) => void;
}) {
  const [showPast, setShowPast] = useState(false);
  // stops you've passed stay as ticks; events that are over fold away, latest first
  const past = entries.filter((e) => e.kind === "event" && e.day < today).reverse();
  const listed = entries.filter((e) => e.kind === "stop" || e.day >= today);
  const next = listed.find((e) => e.day >= today);

  const row = (entry: Entry) => {
    const done = entry.day < today;
    const state = done ? "done" : entry === next ? "next" : "later";
    const { id, title } = entry.kind === "stop" ? entry.stop : entry.event;
    return (
      <li key={`${entry.kind}-${id}`} data-state={state} data-kind={entry.kind}>
        <button type="button" className={styles.stopRow} onClick={() => onOpen(entry)}>
          <span className={styles.stopMark} aria-hidden>
            {entry.kind === "event" ? <CalendarClock /> : done ? <Check /> : null}
          </span>
          <span className={styles.stopText}>
            <span className={styles.stopName}>{title}</span>
            <span className={styles.stopMeta}>
              {dayLabel(entry.day, { weekday: true })}
              {entry.kind === "stop" ? (
                <>
                  {entry.stop.page_end ? ` · pp. ${entry.stop.page_start ?? 1}–${entry.stop.page_end}` : ""}
                  {entry.stop.chapter_end ? ` · to ch. ${entry.stop.chapter_end}` : ""}
                </>
              ) : (
                <>
                  {`, ${timeLabel(entry.event.starts_at)}`}
                  {entry.event.links?.length ? ` · ${entry.event.links.length} ${entry.event.links.length === 1 ? "link" : "links"}` : ""}
                </>
              )}
            </span>
          </span>
          {state === "next" && <span className={styles.nextTag}>Next</span>}
        </button>
      </li>
    );
  };

  return (
    <div className={styles.timeline}>
      <h4 className={styles.timelineTitle}>{hasSchedule ? "Stops and events" : "Events"}</h4>
      {isOwner && (
        <div className={styles.addTools}>
          {hasSchedule && (
            <button data-action="add" type="button" className={styles.textButton} data-motion="add" onClick={() => onAdd("stop")}>
              <CalendarPlus aria-hidden />
              Add a stop
            </button>
          )}
          <button data-action="add" type="button" className={styles.textButton} data-motion="add" onClick={() => onAdd("event")}>
            <CalendarPlus aria-hidden />
            Add an event
          </button>
        </div>
      )}
      {listed.length ? (
        <ol className={styles.stops}>{listed.map(row)}</ol>
      ) : (
        <p className={styles.planNote}>
          {!hasSchedule
            ? past.length
              ? "Nothing coming up."
              : "Set a night to meet, and link what everyone needs."
            : isOwner
              ? "Break the book into stops so everyone knows where to be by when."
              : "No stops set: just the finish line."}
        </p>
      )}
      {past.length > 0 && (
        <div className={styles.past}>
          <button type="button" className={styles.pastToggle} aria-expanded={showPast} onClick={() => setShowPast((v) => !v)}>
            Past events
            <span className={styles.pastCount}>{past.length}</span>
            <ChevronDown aria-hidden />
          </button>
          <div className={styles.pastDrawer} data-open={showPast || undefined} inert={!showPast}>
            <ol className={styles.stops}>{past.map(row)}</ol>
          </div>
        </div>
      )}
    </div>
  );
}
