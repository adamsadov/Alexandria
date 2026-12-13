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
 *             ◆ Part one, pp. 1–80        │ ✓ Part one   10 Dec     │
 *                                         │ → Part two   24 Dec     │
 *                                         └─────────────────────────┘
 *
 * The shaded band is the reading window; ◆ marks a milestone (a "stop").
 * Owners click any day to add a stop there, click a stop to change it, and
 * set or move the window from the plan card.
 */
import { FormEvent, useEffect, useId, useMemo, useState } from "react";
import { CalendarPlus, Check, ChevronLeft, ChevronRight, Flag, Pencil, Plus, Trash2, X } from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { useModalDialog } from "@/components/ui/useModalDialog";
import { joinAuthors } from "@/lib/books";
import type { ClubDetail } from "@/lib/clubs";
import {
  createMilestone,
  createSchedule,
  dayLabel,
  deleteMilestone,
  deleteSchedule,
  fetchSchedules,
  isoDay,
  updateMilestone,
  updateSchedule,
  type Milestone,
  type MilestoneDraft,
  type Schedule,
} from "@/lib/clubRoom";
import form from "@/components/shelves/ShelfFormDialog.module.css";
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

type Editing = { milestone: Milestone | null; date: string } | null;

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
  const [error, setError] = useState<string | null>(null);
  const today = isoDay(new Date());
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [editing, setEditing] = useState<Editing>(null);
  const [direction, setDirection] = useState<"next" | "prev" | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchSchedules(club.id, controller.signal)
      .then((list) => {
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
  const byDay = useMemo(() => {
    const map = new Map<string, Milestone[]>();
    for (const m of milestones) map.set(m.target_date, [...(map.get(m.target_date) ?? []), m]);
    return map;
  }, [milestones]);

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
            const stops = byDay.get(iso) ?? [];
            const inside = inWindow(iso);
            const label = `${date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}${
              inside ? ", reading" : ""
            }${stops.length ? `, ${stops.map((s) => s.title).join(", ")}` : ""}`;
            const prevIn = inWindow(isoDay(new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1)));
            const nextIn = inWindow(isoDay(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)));
            const canAdd = isOwner && !!schedule;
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
                    aria-label={`${label}. Add a stop`}
                    onClick={() => setEditing({ milestone: null, date: iso })}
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
                {stops.map((stop) => (
                  <button
                    key={stop.id}
                    type="button"
                    className={styles.stop}
                    data-done={stop.target_date < today || undefined}
                    onClick={() => setEditing({ milestone: stop, date: stop.target_date })}
                  >
                    <Flag aria-hidden />
                    <span className={styles.stopTitle}>{stop.title}</span>
                    {stop.page_end ? (
                      <span className={styles.stopPages}>
                        pp. {stop.page_start ?? 1}–{stop.page_end}
                      </span>
                    ) : null}
                  </button>
                ))}
                {iso === schedule?.start_date && <span className={styles.edgeTag}>Start</span>}
                {iso === schedule?.end_date && <span className={styles.edgeTag}>Finish</span>}
              </div>
            );
          })}
        </div>
        <p className={styles.legend}>
          <span className={styles.legendBand} aria-hidden /> Reading window
          <span className={styles.legendStop} aria-hidden /> A stop on the way
          {isOwner && schedule && <span className={styles.legendHint}>Pick a day to add a stop.</span>}
        </p>
      </section>

      <Plan
        club={club}
        schedule={schedule}
        milestones={milestones}
        isOwner={isOwner}
        today={today}
        onSaved={(s) => replace(s)}
        onRemoved={(id) => replace(null, id)}
        onAddStop={() => setEditing({ milestone: null, date: today })}
        onOpenStop={(m) => {
          const d = parseDay(m.target_date);
          setCursor({ y: d.getFullYear(), m: d.getMonth() });
          setEditing({ milestone: m, date: m.target_date });
        }}
      />

      {schedule && (
        <StopDialog
          editing={editing}
          isOwner={isOwner}
          schedule={schedule}
          clubId={club.id}
          onClose={() => setEditing(null)}
          onSaved={(m, isNew) => patchMilestones((list) => (isNew ? [...list, m] : list.map((x) => (x.id === m.id ? m : x))))}
          onDeleted={(id) => patchMilestones((list) => list.filter((x) => x.id !== id))}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ the plan card */

function Plan({
  club,
  schedule,
  milestones,
  isOwner,
  today,
  onSaved,
  onRemoved,
  onAddStop,
  onOpenStop,
}: {
  club: ClubDetail;
  schedule: Schedule | null;
  milestones: Milestone[];
  isOwner: boolean;
  today: string;
  onSaved: (s: Schedule) => void;
  onRemoved: (id: number) => void;
  onAddStop: () => void;
  onOpenStop: (m: Milestone) => void;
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
      </aside>
    );
  }

  const total = daysBetween(schedule.start_date, schedule.end_date) + 1;
  const elapsed = Math.min(Math.max(daysBetween(schedule.start_date, today) + 1, 0), total);
  const pages = book?.page_count ?? null;
  const pace = pages ? Math.max(1, Math.round(pages / total)) : null;
  const next = milestones.find((m) => m.target_date >= today);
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
          {next && <span> · next stop {dayLabel(next.target_date)}</span>}
        </p>
      </div>

      <div className={styles.stopsHead}>
        <h4>Stops on the way</h4>
        {isOwner && (
          <button data-action="add" type="button" className={styles.textButton} data-motion="add" onClick={onAddStop}>
            <CalendarPlus aria-hidden />
            Add a stop
          </button>
        )}
      </div>
      {milestones.length ? (
        <ol className={styles.stops}>
          {milestones.map((m) => {
            const state = m.target_date < today ? "done" : m.id === next?.id ? "next" : "later";
            return (
              <li key={m.id} data-state={state}>
                <button type="button" className={styles.stopRow} onClick={() => onOpenStop(m)}>
                  <span className={styles.stopMark} aria-hidden>
                    {state === "done" ? <Check /> : null}
                  </span>
                  <span className={styles.stopText}>
                    <span className={styles.stopName}>{m.title}</span>
                    <span className={styles.stopMeta}>
                      {dayLabel(m.target_date, { weekday: true })}
                      {m.page_end ? ` · pp. ${m.page_start ?? 1}–${m.page_end}` : ""}
                      {m.chapter_end ? ` · to ch. ${m.chapter_end}` : ""}
                    </span>
                  </span>
                  {state === "next" && <span className={styles.nextTag}>Next</span>}
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className={styles.planNote}>
          {isOwner ? "Break the book into stops so everyone knows where to be by when." : "No stops set: just the finish line."}
        </p>
      )}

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

/* ------------------------------------------------------------------ add / change a stop */

function StopDialog({
  editing,
  isOwner,
  schedule,
  clubId,
  onClose,
  onSaved,
  onDeleted,
}: {
  editing: Editing;
  isOwner: boolean;
  schedule: Schedule;
  clubId: number;
  onClose: () => void;
  onSaved: (m: Milestone, isNew: boolean) => void;
  onDeleted: (id: number) => void;
}) {
  const id = useId();
  const [shown, setShown] = useState<Editing>(editing);
  const [draft, setDraft] = useState<MilestoneDraft>({ title: "", target_date: "", page_start: null, page_end: null, description: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { close, finish, dialogProps } = useModalDialog({
    open: !!editing,
    canClose: !busy,
    focus: isOwner ? "input" : undefined,
    onOpen: () => {
      setShown(editing);
      const m = editing?.milestone;
      setDraft({
        title: m?.title ?? "",
        target_date: m?.target_date ?? editing?.date ?? "",
        page_start: m?.page_start ?? null,
        page_end: m?.page_end ?? null,
        description: m?.description ?? "",
      });
      setError(null);
      setConfirmDelete(false);
      setBusy(false);
    },
  });

  const milestone = shown?.milestone ?? null;
  const num = (v: string) => (v === "" ? null : Math.max(0, Math.min(20000, Number(v.replace(/\D/g, "")) || 0)));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft.title.trim() || !draft.target_date) {
      setError("A stop needs a name and a date.");
      return;
    }
    if (draft.page_start != null && draft.page_end != null && draft.page_end < draft.page_start) {
      setError("The last page comes after the first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = { ...draft, title: draft.title.trim(), description: draft.description.trim() };
      const saved = milestone
        ? await updateMilestone(clubId, schedule.id, milestone.id, body)
        : await createMilestone(clubId, schedule.id, body);
      onSaved(saved, !milestone);
      finish();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that stop.");
      setBusy(false);
    }
  }

  async function remove() {
    if (!milestone) return;
    setBusy(true);
    try {
      await deleteMilestone(clubId, schedule.id, milestone.id);
      onDeleted(milestone.id);
      finish();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove it.");
      setBusy(false);
    }
  }

  return (
    <dialog {...dialogProps} className={form.dialog} aria-labelledby={`${id}-t`} onClose={onClose}>
      <div className={form.panel}>
        <header className={form.head}>
          <h2 id={`${id}-t`} className={form.title}>
            {!isOwner ? milestone?.title : milestone ? "Change this stop" : "A new stop"}
          </h2>
          <button type="button" className={form.close} onClick={close} aria-label="Close" disabled={busy}>
            <X aria-hidden />
          </button>
        </header>
        {!isOwner && milestone ? (
          <div className={form.form}>
            <p className={styles.readOnly}>
              By <strong>{dayLabel(milestone.target_date, { weekday: true })}</strong>
              {milestone.page_end ? `, read pages ${milestone.page_start ?? 1} to ${milestone.page_end}` : ""}
              {milestone.chapter_end ? `, up to chapter ${milestone.chapter_end}` : ""}.
            </p>
            {milestone.description && <p className={styles.readOnly}>{milestone.description}</p>}
          </div>
        ) : (
          <form className={form.form} onSubmit={submit} noValidate>
            <div className={form.field}>
              <label htmlFor={`${id}-n`} className={form.label}>
                Name
              </label>
              <div className={form.inputWrap}>
                <input
                  id={`${id}-n`}
                  className={form.input}
                  value={draft.title}
                  maxLength={100}
                  placeholder="Part one: Dune"
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                />
              </div>
            </div>
            <div className={styles.dialogRow}>
              <div className={form.field}>
                <label htmlFor={`${id}-d`} className={form.label}>
                  Read by
                </label>
                <div className={form.inputWrap}>
                  <input
                    id={`${id}-d`}
                    type="date"
                    className={form.input}
                    value={draft.target_date}
                    onChange={(e) => setDraft({ ...draft, target_date: e.target.value })}
                  />
                </div>
              </div>
              <div className={form.field}>
                <label htmlFor={`${id}-ps`} className={form.label}>
                  Pages <span className={form.optional}>optional</span>
                </label>
                <div className={styles.pageRange}>
                  <div className={form.inputWrap}>
                    <input
                      id={`${id}-ps`}
                      className={form.input}
                      inputMode="numeric"
                      placeholder="1"
                      aria-label="From page"
                      value={draft.page_start ?? ""}
                      onChange={(e) => setDraft({ ...draft, page_start: num(e.target.value) })}
                    />
                  </div>
                  <span aria-hidden>–</span>
                  <div className={form.inputWrap}>
                    <input
                      className={form.input}
                      inputMode="numeric"
                      placeholder="80"
                      aria-label="To page"
                      value={draft.page_end ?? ""}
                      onChange={(e) => setDraft({ ...draft, page_end: num(e.target.value) })}
                    />
                  </div>
                </div>
              </div>
            </div>
            <div className={form.field}>
              <label htmlFor={`${id}-x`} className={form.label}>
                A note <span className={form.optional}>optional</span>
              </label>
              <div className={form.inputWrap}>
                <textarea
                  id={`${id}-x`}
                  className={form.input}
                  rows={2}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  placeholder="We'll meet on the Friday to talk it over"
                />
              </div>
            </div>
            {error && (
              <p className={form.alert} role="alert">
                {error}
              </p>
            )}
            <div className={form.actions}>
              {milestone &&
                (confirmDelete ? (
                  <button type="button" className={form.danger} onClick={remove} disabled={busy}>
                    Remove it
                  </button>
                ) : (
                  <button type="button" className={form.secondary} onClick={() => setConfirmDelete(true)} disabled={busy}>
                    Remove
                  </button>
                ))}
              <button type="button" className={form.secondary} onClick={close} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className={`${form.primary} ${styles.even}`} disabled={busy}>
                {busy ? "Saving" : milestone ? "Save" : "Add"}
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
