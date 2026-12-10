"use client";

/**
 * "Add to shelf": every shelf you have, grouped (reading status, collections,
 * your own shelves), with a tick on the ones this book is on. Tap a shelf to
 * put the book on it or take it off; make a new shelf at the bottom.
 *
 * It's a native <dialog>, so focus stays inside, Escape closes it and the page
 * behind can't be scrolled or clicked.
 */
import { FormEvent, useEffect, useRef, useState } from "react";
import { Lock, Plus, X } from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { BookShelf, BookShelvesControls, STATUS_TYPES } from "./useBookShelves";
import styles from "./ShelfDialog.module.css";

const COLLECTION_TYPES = ["Owned", "Favorites", "Available", "Lent Out"];
const CLOSE_MS = 180;

function groups(shelves: BookShelf[]) {
  const status = STATUS_TYPES.map((t) => shelves.find((s) => s.shelf_type === t)).filter(Boolean) as BookShelf[];
  const collections = shelves.filter((s) => COLLECTION_TYPES.includes(s.shelf_type));
  const own = shelves.filter((s) => s.shelf_type === "Custom");
  return [
    { title: "Reading status", hint: "One at a time", shelves: status },
    { title: "Collections", shelves: collections },
    { title: "Your shelves", shelves: own },
  ].filter((g) => g.shelves.length > 0 || g.title === "Your shelves");
}

export function ShelfDialog({
  open,
  onClose,
  shelves,
  bookTitle,
  cover,
}: {
  open: boolean;
  onClose: () => void;
  shelves: BookShelvesControls;
  bookTitle: string;
  cover: string | null;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setClosing(false);
      dialog.showModal();
    }
  }, [open]);

  const close = () => {
    const dialog = ref.current;
    if (!dialog?.open || closing) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setClosing(true);
    window.setTimeout(
      () => {
        dialog.close();
        setClosing(false);
      },
      reduce ? 0 : CLOSE_MS
    );
  };

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      data-closing={closing || undefined}
      aria-labelledby="shelf-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClose={onClose}
      onClick={(e) => {
        // a click on the backdrop (the dialog element itself, outside the panel)
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className={styles.panel}>
        <header className={styles.head}>
          <span className={styles.thumb} aria-hidden>
            <BookCover src={cover} title={bookTitle} />
          </span>
          <div className={styles.headText}>
            <h2 id="shelf-dialog-title" className={styles.title}>
              Shelve this book
            </h2>
            <p className={styles.bookTitle}>{bookTitle}</p>
          </div>
          <button type="button" className={styles.close} onClick={close} aria-label="Close">
            <X aria-hidden />
          </button>
        </header>

        <div className={styles.body}>
          {shelves.loading ? (
            <ul className={styles.list} aria-hidden>
              {[0, 1, 2, 3, 4].map((i) => (
                <li key={i} className={styles.skeleton} />
              ))}
            </ul>
          ) : (
            groups(shelves.shelves).map((group) => (
              <section key={group.title} className={styles.group} aria-label={group.title}>
                <h3 className={styles.groupTitle}>
                  {group.title}
                  {group.hint && <span>{group.hint}</span>}
                </h3>
                {group.shelves.length === 0 ? (
                  <p className={styles.empty}>No shelves of your own yet. Make one below.</p>
                ) : (
                  <ul className={styles.list}>
                    {group.shelves.map((shelf, i) => {
                      const on = shelf.edition_ids.length > 0;
                      const busy = shelves.pending.includes(shelf.id);
                      return (
                        <li key={shelf.id} style={{ "--i": i } as React.CSSProperties}>
                          <button
                            type="button"
                            className={styles.shelf}
                            aria-pressed={on}
                            aria-busy={busy || undefined}
                            disabled={busy}
                            onClick={() => shelves.toggle(shelf)}
                          >
                            <span className={styles.shelfText}>
                              <span className={styles.shelfName}>{shelf.name}</span>
                              {shelf.is_private && (
                                <span className={styles.shelfMeta}>
                                  <Lock aria-hidden /> Private
                                </span>
                              )}
                            </span>
                            <span className={styles.tick} aria-hidden>
                              <svg viewBox="0 0 20 20">
                                <path d="M5 10.5l3.2 3.2L15 6.5" />
                              </svg>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            ))
          )}
        </div>

        <NewShelf onCreate={shelves.createShelf} />

        <p className={styles.notice} aria-live="polite">
          {shelves.notice && (
            <span key={shelves.notice.id} data-tone={shelves.notice.tone}>
              {shelves.notice.text}
            </span>
          )}
        </p>
      </div>
    </dialog>
  );
}

function NewShelf({ onCreate }: { onCreate: (name: string, isPrivate: boolean) => Promise<string | null> }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    setSaving(true);
    setError(null);
    const problem = await onCreate(clean, isPrivate);
    setSaving(false);
    if (problem) setError(problem);
    else {
      setName("");
      setOpen(false);
    }
  };

  if (!open) {
    return (
      <button type="button" className={styles.newButton} onClick={() => setOpen(true)}>
        <Plus aria-hidden /> New shelf
      </button>
    );
  }

  return (
    <form className={styles.newForm} onSubmit={submit}>
      <label htmlFor="new-shelf-name" className={styles.newLabel}>
        New shelf
      </label>
      <div className={styles.newRow}>
        <input
          id="new-shelf-name"
          className={styles.input}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Summer by the sea"
          maxLength={250}
          autoFocus
          required
        />
        <button type="submit" className={styles.create} disabled={saving || !name.trim()}>
          {saving ? "Making…" : "Make it"}
        </button>
      </div>
      <label className={styles.private}>
        <input type="checkbox" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
        Only I can see it
      </label>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export default ShelfDialog;
