"use client";

/**
 * The schedule's dialog: a new event, or one you've opened. Opened, it shows
 * the details, with Edit and Remove for owners (Events.tsx).
 */
import { useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { useModalDialog } from "@/components/ui/useModalDialog";
import type { ClubEvent } from "@/lib/clubRoom";
import { isoDay } from "@/lib/dates";
import form from "@/components/shelves/ShelfFormDialog.module.css";
import type { ReplyProps } from "./EventReplies";
import { EventForm, EventView } from "./Events";

/** What the dialog is about: an event, or the day a new one starts out on. `n` tells one opening from the next. */
export type Editing = { n: number; event?: ClubEvent; date?: string };

type Shared = {
  /** The club's events as they are now: replies change while one is open */
  events: ClubEvent[];
  replying: ReplyProps;
  isOwner: boolean;
  clubId: number;
  clubName: string;
  /** Offer "Add to my calendar" (not for the landing page's made-up events) */
  exportable?: boolean;
  onSaved: (e: ClubEvent, isNew: boolean) => void;
  onDeleted: (id: number) => void;
};

export function EventDialog({ editing, onClose, ...shared }: Shared & { editing: Editing | null; onClose: () => void }) {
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
          <Inside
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

function Inside({
  editing,
  events,
  replying,
  titleId,
  busy,
  setBusy,
  close,
  finish,
  isOwner,
  clubId,
  clubName,
  exportable,
  onSaved,
  onDeleted,
}: Shared & {
  editing: Editing;
  titleId: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  close: () => void;
  finish: () => void;
}) {
  const [opened, setEvent] = useState(editing.event ?? null);
  const event = opened && (events.find((e) => e.id === opened.id) ?? opened);
  const [changing, setChanging] = useState(false);

  return (
    <>
      <header className={form.head}>
        <h2 id={titleId} className={form.title}>
          {!event ? "A new event" : changing ? "Change this event" : event.title}
        </h2>
        <button type="button" className={form.close} onClick={close} aria-label="Close" disabled={busy}>
          <X aria-hidden />
        </button>
      </header>

      {event && !changing ? (
        <EventView
          event={event}
          replying={replying}
          clubId={clubId}
          clubName={clubName}
          exportable={exportable}
          isOwner={isOwner}
          busy={busy}
          setBusy={setBusy}
          onEdit={() => setChanging(true)}
          onDeleted={() => {
            onDeleted(event.id);
            finish();
          }}
        />
      ) : (
        <EventForm
          clubId={clubId}
          event={event}
          startOn={editing.date ?? isoDay(new Date())}
          busy={busy}
          setBusy={setBusy}
          onCancel={() => (event ? setChanging(false) : close())}
          onSaved={(saved, added) => {
            onSaved(saved, added);
            setEvent(saved);
            finish();
          }}
        />
      )}
    </>
  );
}
