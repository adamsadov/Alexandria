"use client";

/**
 * The schedule's one dialog: add a stop or an event, or open one.
 *
 *   New:   [ A stop | An event ]  then the form for that one. What you've
 *          typed for the name and the day stays when you switch.
 *   Stop:  the form for owners, the details for everyone else.
 *   Event: the details, with Edit and Remove for owners (Events.tsx).
 */
import { FormEvent, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { useModalDialog } from "@/components/ui/useModalDialog";
import {
  createMilestone,
  dayLabel,
  deleteMilestone,
  updateMilestone,
  type ClubEvent,
  type Milestone,
  type Schedule,
} from "@/lib/clubRoom";
import form from "@/components/shelves/ShelfFormDialog.module.css";
import { EventForm, EventView } from "./Events";
import styles from "./Schedule.module.css";

type EntryKind = "stop" | "event";

/** What the dialog is about. `date` is the day a new one starts out on; `n` tells one opening from the next. */
export type Editing = { n: number; kind: EntryKind; date: string; stop?: Milestone; event?: ClubEvent };

type Shared = {
  isOwner: boolean;
  /** The live schedule: stops need one, events don't */
  schedule: Schedule | null;
  clubId: number;
  onStopSaved: (m: Milestone, isNew: boolean) => void;
  onStopDeleted: (id: number) => void;
  onEventSaved: (e: ClubEvent, isNew: boolean) => void;
  onEventDeleted: (id: number) => void;
};

export function EntryDialog({ editing, onClose, ...shared }: Shared & { editing: Editing | null; onClose: () => void }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  // stays up while the dialog animates shut
  const last = useRef<Editing | null>(null);
  if (editing) last.current = editing;
  const current = editing ?? last.current;

  const { close, finish, dialogProps } = useModalDialog({
    open: !!editing,
    canClose: !busy,
    focus: "input",
    onOpen: () => setBusy(false),
  });

  return (
    <dialog {...dialogProps} className={form.dialog} aria-labelledby={`${id}-t`} onClose={onClose}>
      <div className={form.panel}>
        {current && (
          <Entry
            key={current.n}
            editing={current}
            titleId={`${id}-t`}
            busy={busy}
            setBusy={setBusy}
            close={close}
            finish={finish}
            {...shared}
          />
        )}
      </div>
    </dialog>
  );
}

function Entry({
  editing,
  titleId,
  busy,
  setBusy,
  close,
  finish,
  isOwner,
  schedule,
  clubId,
  onStopSaved,
  onStopDeleted,
  onEventSaved,
  onEventDeleted,
}: Shared & {
  editing: Editing;
  titleId: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  close: () => void;
  finish: () => void;
}) {
  const { stop } = editing;
  const [kind, setKind] = useState<EntryKind>(editing.kind);
  const [event, setEvent] = useState(editing.event ?? null);
  const [changing, setChanging] = useState(false); // an event you've opened, now being edited
  const [title, setTitle] = useState(stop?.title ?? event?.title ?? "");
  const [date, setDate] = useState(editing.date);
  const isNew = !stop && !event;

  const heading = isNew
    ? kind === "stop"
      ? "A new stop"
      : "A new event"
    : stop
      ? isOwner
        ? "Change this stop"
        : stop.title
      : changing
        ? "Change this event"
        : event!.title;

  const fields = { clubId, title, onTitle: setTitle, date, onDate: setDate, busy, setBusy };

  return (
    <>
      <header className={form.head}>
        <h2 id={titleId} className={form.title}>
          {heading}
        </h2>
        <button type="button" className={form.close} onClick={close} aria-label="Close" disabled={busy}>
          <X aria-hidden />
        </button>
      </header>

      {isNew && schedule && (
        <div className={styles.kinds} role="group" aria-label="What to add" data-kind={kind}>
          <button type="button" aria-pressed={kind === "stop"} onClick={() => setKind("stop")} disabled={busy}>
            A stop
          </button>
          <button type="button" aria-pressed={kind === "event"} onClick={() => setKind("event")} disabled={busy}>
            An event
          </button>
        </div>
      )}

      {kind === "stop" && schedule ? (
        stop && !isOwner ? (
          <div className={form.form}>
            <p className={styles.readOnly}>
              By <strong>{dayLabel(stop.target_date, { weekday: true })}</strong>
              {stop.page_end ? `, read pages ${stop.page_start ?? 1} to ${stop.page_end}` : ""}
              {stop.chapter_end ? `, up to chapter ${stop.chapter_end}` : ""}.
            </p>
            {stop.description && <p className={styles.readOnly}>{stop.description}</p>}
          </div>
        ) : (
          <StopForm
            {...fields}
            stop={stop ?? null}
            scheduleId={schedule.id}
            onCancel={close}
            onSaved={(m, added) => {
              onStopSaved(m, added);
              finish();
            }}
            onDeleted={(gone) => {
              onStopDeleted(gone);
              finish();
            }}
          />
        )
      ) : event && !changing ? (
        <EventView
          event={event}
          clubId={clubId}
          isOwner={isOwner}
          busy={busy}
          setBusy={setBusy}
          onEdit={() => setChanging(true)}
          onDeleted={() => {
            onEventDeleted(event.id);
            finish();
          }}
        />
      ) : (
        <EventForm
          {...fields}
          event={event}
          stops={schedule?.milestones ?? []}
          onCancel={() => {
            if (!event) return close();
            setTitle(event.title);
            setDate(editing.date);
            setChanging(false);
          }}
          onSaved={(saved, added) => {
            onEventSaved(saved, added);
            setEvent(saved);
            finish();
          }}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ add / change a stop */

function StopForm({
  stop,
  scheduleId,
  clubId,
  title,
  onTitle,
  date,
  onDate,
  busy,
  setBusy,
  onCancel,
  onSaved,
  onDeleted,
}: {
  stop: Milestone | null;
  scheduleId: number;
  clubId: number;
  title: string;
  onTitle: (title: string) => void;
  date: string;
  onDate: (date: string) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onCancel: () => void;
  onSaved: (m: Milestone, isNew: boolean) => void;
  onDeleted: (id: number) => void;
}) {
  const id = useId();
  const [pageStart, setPageStart] = useState(stop?.page_start ?? null);
  const [pageEnd, setPageEnd] = useState(stop?.page_end ?? null);
  const [description, setDescription] = useState(stop?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const num = (v: string) => (v === "" ? null : Math.max(0, Math.min(20000, Number(v.replace(/\D/g, "")) || 0)));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !date) return setError("A stop needs a name and a date.");
    if (pageStart != null && pageEnd != null && pageEnd < pageStart) return setError("The last page comes after the first.");
    setBusy(true);
    setError(null);
    try {
      const body = {
        title: title.trim(),
        target_date: date,
        page_start: pageStart,
        page_end: pageEnd,
        description: description.trim(),
      };
      const saved = stop
        ? await updateMilestone(clubId, scheduleId, stop.id, body)
        : await createMilestone(clubId, scheduleId, body);
      onSaved(saved, !stop);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that stop.");
      setBusy(false);
    }
  }

  async function remove() {
    if (!stop) return;
    setBusy(true);
    try {
      await deleteMilestone(clubId, scheduleId, stop.id);
      onDeleted(stop.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove it.");
      setBusy(false);
    }
  }

  return (
    <form className={form.form} onSubmit={submit} noValidate>
      <div className={form.field}>
        <label htmlFor={`${id}-n`} className={form.label}>
          Name
        </label>
        <div className={form.inputWrap}>
          <input
            id={`${id}-n`}
            className={form.input}
            value={title}
            maxLength={100}
            placeholder="Part one: Dune"
            onChange={(e) => onTitle(e.target.value)}
          />
        </div>
      </div>
      <div className={styles.dialogRow}>
        <div className={form.field}>
          <label htmlFor={`${id}-d`} className={form.label}>
            Read by
          </label>
          <div className={form.inputWrap}>
            <input id={`${id}-d`} type="date" className={form.input} value={date} onChange={(e) => onDate(e.target.value)} />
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
                value={pageStart ?? ""}
                onChange={(e) => setPageStart(num(e.target.value))}
              />
            </div>
            <span aria-hidden>–</span>
            <div className={form.inputWrap}>
              <input
                className={form.input}
                inputMode="numeric"
                placeholder="80"
                aria-label="To page"
                value={pageEnd ?? ""}
                onChange={(e) => setPageEnd(num(e.target.value))}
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
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Stop before the last chapter"
          />
        </div>
      </div>
      {error && (
        <p className={form.alert} role="alert">
          {error}
        </p>
      )}
      <div className={form.actions}>
        {stop &&
          (confirmDelete ? (
            <button type="button" className={form.danger} onClick={remove} disabled={busy}>
              Remove it
            </button>
          ) : (
            <button type="button" className={form.secondary} onClick={() => setConfirmDelete(true)} disabled={busy}>
              Remove
            </button>
          ))}
        <button type="button" className={form.secondary} onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="submit" className={`${form.primary} ${styles.even}`} disabled={busy}>
          {busy ? "Saving" : stop ? "Save" : "Add the stop"}
        </button>
      </div>
    </form>
  );
}
