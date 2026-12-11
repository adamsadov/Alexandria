"use client";

/**
 * Make a shelf, or change or take down one of your own. A native <dialog>:
 * focus stays inside, Escape and the backdrop close it.
 *
 *   New shelf:   name, description, public/private      [Cancel] [Make shelf]
 *   Edit shelf:  the same, filled in              [Take down]  [Cancel] [Save]
 *                "Take down" asks once more before it removes the shelf.
 */
import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { ArrowRight, Check, Trash2, X } from "lucide-react";
import { createShelf, deleteShelf, updateShelf, type Shelf } from "@/lib/shelves";
import styles from "./ShelfFormDialog.module.css";

const CLOSE_MS = 180;
const NAME_MAX = 250;

type Phase = "idle" | "saving" | "saved" | "deleting";

export function ShelfFormDialog({
  open,
  shelf,
  bookCount,
  onClose,
  onSaved,
  onDeleted,
}: {
  open: boolean;
  /** The shelf to edit; null to make a new one */
  shelf: Shelf | null;
  bookCount: number;
  onClose: () => void;
  onSaved: (shelf: Shelf) => void;
  onDeleted: (id: number) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [closing, setClosing] = useState(false);
  // What the dialog shows stays put while it animates closed
  const [editing, setEditing] = useState<Shelf | null>(shelf);
  const [count, setCount] = useState(bookCount);

  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [confirming, setConfirming] = useState(false);
  const [shake, setShake] = useState(0);
  const panel = useRef<HTMLDivElement>(null);

  // Open: fill the form from the shelf (or blank) and show the dialog
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setEditing(shelf);
      setCount(bookCount);
      setName(shelf?.name ?? "");
      setDesc(shelf?.shelf_desc ?? "");
      setIsPrivate(shelf?.is_private ?? false);
      setError(null);
      setNameError(null);
      setPhase("idle");
      setConfirming(false);
      setClosing(false);
      dialog.showModal();
    } else if (!open && dialog.open) {
      animateClose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when `open` flips
  }, [open]);

  useEffect(() => {
    if (!shake || !panel.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    panel.current.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-7px)" },
        { transform: "translateX(6px)" },
        { transform: "translateX(-3px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 380, easing: "cubic-bezier(0.36, 0.07, 0.19, 0.97)" }
    );
  }, [shake]);

  function animateClose() {
    const dialog = ref.current;
    if (!dialog?.open) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setClosing(true);
    window.setTimeout(() => {
      dialog.close();
      setClosing(false);
    }, reduce ? 0 : CLOSE_MS);
  }

  const busy = phase !== "idle";
  const close = () => {
    if (!busy) animateClose();
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("Give the shelf a name.");
      setShake((n) => n + 1);
      return;
    }
    setPhase("saving");
    setError(null);
    setNameError(null);
    try {
      const draft = { name: trimmed, shelf_desc: desc.trim(), is_private: isPrivate };
      const saved = editing ? await updateShelf(editing.id, draft) : await createShelf(draft);
      setPhase("saved");
      // a beat for the tick, then the shelf takes its place in the case
      window.setTimeout(() => onSaved(saved), 420);
    } catch (err) {
      setPhase("idle");
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      setShake((n) => n + 1);
    }
  }

  async function onDelete() {
    if (!editing) return;
    setPhase("deleting");
    setError(null);
    try {
      await deleteShelf(editing.id);
      onDeleted(editing.id);
    } catch (err) {
      setPhase("idle");
      setError(err instanceof Error ? err.message : "Couldn't take that shelf down. Try again.");
    }
  }

  const label = editing
    ? { idle: "Save changes", saving: "Saving", saved: "Saved", deleting: "Save changes" }[phase]
    : { idle: "Make shelf", saving: "Making it", saved: "Made", deleting: "Make shelf" }[phase];

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      data-closing={closing || undefined}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className={styles.panel} ref={panel}>
        <header className={styles.head}>
          <h2 id={titleId} className={styles.title}>
            {editing ? "Edit shelf" : "A new shelf"}
          </h2>
          <button type="button" className={styles.close} onClick={close} aria-label="Close" disabled={busy}>
            <X aria-hidden />
          </button>
        </header>

        <form className={styles.form} onSubmit={onSubmit} noValidate>
          <div className={styles.field} data-invalid={nameError ? "" : undefined}>
            <label htmlFor={`${titleId}-name`} className={styles.label}>
              Name
            </label>
            <div className={styles.inputWrap}>
              <input
                id={`${titleId}-name`}
                className={styles.input}
                value={name}
                maxLength={NAME_MAX}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                placeholder="Books for a rainy afternoon"
                autoComplete="off"
                aria-invalid={!!nameError}
                aria-describedby={nameError ? `${titleId}-name-error` : undefined}
                autoFocus
              />
            </div>
            {nameError && (
              <span id={`${titleId}-name-error`} className={styles.fieldError}>
                {nameError}
              </span>
            )}
          </div>

          <div className={styles.field}>
            <label htmlFor={`${titleId}-desc`} className={styles.label}>
              Description <span className={styles.optional}>optional</span>
            </label>
            <div className={styles.inputWrap}>
              <textarea
                id={`${titleId}-desc`}
                className={styles.input}
                value={desc}
                rows={3}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="What belongs here?"
              />
            </div>
          </div>

          <PrivacySwitch value={isPrivate} onChange={setIsPrivate} />

          {error && (
            <p className={styles.alert} role="alert">
              {error}
            </p>
          )}

          {confirming && editing ? (
            <div className={styles.confirm} role="group" aria-label="Take down this shelf?">
              <p className={styles.confirmText}>
                Take down <strong>{editing.name}</strong>?{" "}
                {count > 0
                  ? `The ${count === 1 ? "book" : `${count} books`} on it stay in the catalogue and on any other shelves.`
                  : "It's empty, so nothing else changes."}{" "}
                This can&apos;t be undone.
              </p>
              <div className={styles.actions}>
                <button type="button" className={styles.secondary} onClick={() => setConfirming(false)} disabled={busy} autoFocus>
                  Keep it
                </button>
                <button type="button" className={styles.danger} onClick={onDelete} disabled={busy}>
                  <Trash2 aria-hidden />
                  <span>{phase === "deleting" ? "Taking it down" : "Take it down"}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className={styles.actions}>
              {editing && (
                <button type="button" className={styles.remove} onClick={() => setConfirming(true)} disabled={busy}>
                  <Trash2 aria-hidden />
                  <span>Take down</span>
                </button>
              )}
              <button type="button" className={styles.secondary} onClick={close} disabled={busy}>
                Cancel
              </button>
              <button
                type="submit"
                className={styles.primary}
                disabled={busy}
                data-state={phase === "saved" ? "done" : phase === "saving" ? "busy" : undefined}
              >
                <span>{label}</span>
                <span className={styles.primaryIcon} aria-hidden>
                  {phase === "saved" ? <Check /> : phase === "saving" ? <span className={styles.dots}><i /><i /><i /></span> : <ArrowRight />}
                </span>
              </button>
            </div>
          )}
        </form>
      </div>
    </dialog>
  );
}

/**
 * Public / private. A switch whose knob carries a padlock: sliding it across
 * snaps the shackle shut (and the lock gives a little clack); sliding it back
 * lifts the shackle open again.
 */
function PrivacySwitch({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
  const id = useId();
  return (
    <div className={styles.privacy}>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        aria-label="Keep this shelf private"
        aria-describedby={`${id}-hint`}
        className={styles.switch}
        data-on={value || undefined}
        onClick={() => onChange(!value)}
      >
        <span className={styles.knob}>
          <svg viewBox="0 0 24 24" className={styles.lock} aria-hidden>
            <path className={styles.shackle} d="M7.5 11V7.6a4.5 4.5 0 0 1 9 0V11" />
            <rect className={styles.body} x="4.5" y="10.5" width="15" height="10.5" rx="2.5" />
            <circle className={styles.keyhole} cx="12" cy="15.4" r="1.4" />
          </svg>
        </span>
      </button>
      <div className={styles.privacyText}>
        {/* The words swap with the switch; the switch has its own steady name */}
        <span className={styles.privacyLabel} aria-hidden>
          <span className={styles.swap} data-show={!value || undefined}>
            Public shelf
          </span>
          <span className={styles.swap} data-show={value || undefined}>
            Private shelf
          </span>
        </span>
        <span id={`${id}-hint`} className={styles.privacyHint}>
          {value ? "Only you can see it." : "Anyone can see it on your profile."}
        </span>
      </div>
    </div>
  );
}
