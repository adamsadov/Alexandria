"use client";

/**
 * Start a journal: pick the book, choose who can read it.
 *
 *   A new journal                                   [×]
 *   The book   [search the catalogue…]
 *   [public/private padlock switch]
 *                              [Cancel] [Open the notebook →]
 *
 * A book you already keep a journal for says so and offers to open it
 * instead (the server allows one journal per book).
 */
import { FormEvent, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, X } from "lucide-react";
import { useModalDialog } from "@/components/ui/useModalDialog";
import { BookSearch } from "@/components/search/BookSearch";
import { PrivacySwitch } from "@/components/shelves/ShelfFormDialog";
import type { BookResult } from "@/lib/search";
import { createJournal, type JournalColor, type JournalSummary } from "@/lib/journals";
import { CoverPicker } from "./CoverPicker";
import form from "@/components/shelves/ShelfFormDialog.module.css";
import styles from "./NewJournalDialog.module.css";

export const JOURNAL_PRIVACY = {
  label: "Keep this journal private",
  public: "Public journal",
  private: "Private journal",
  publicHint: "Others can read it and every entry in it.",
  privateHint: "Only you can read it. Write freely.",
};

type Phase = "idle" | "saving" | "saved";

export function NewJournalDialog({
  open,
  onClose,
  journals,
}: {
  open: boolean;
  onClose: () => void;
  /** Your journals, to spot a book that already has one */
  journals: JournalSummary[];
}) {
  const id = useId();
  const router = useRouter();
  const [book, setBook] = useState<BookResult | null>(null);
  // Journals start private; sharing one is a choice
  const [isPrivate, setIsPrivate] = useState(true);
  const [color, setColor] = useState<JournalColor>("green");
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [shake, setShake] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const busy = phase !== "idle";

  const { close, dialogProps } = useModalDialog({
    open,
    canClose: !busy,
    focus: "input",
    onOpen: () => {
      setBook(null);
      setIsPrivate(true);
      setColor("green");
      setError(null);
      setPhase("idle");
    },
  });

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

  const existing = book ? journals.find((j) => j.book_id === book.book_id) : undefined;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!book) {
      setError("Choose the book this journal is for.");
      setShake((n) => n + 1);
      return;
    }
    if (existing) {
      router.push(`/journals/journal/${existing.id}`);
      return;
    }
    setPhase("saving");
    setError(null);
    try {
      const journal = await createJournal(book.book_id, isPrivate, color);
      setPhase("saved");
      window.setTimeout(() => router.push(`/journals/journal/${journal.id}?write=1`), 380);
    } catch (err) {
      setPhase("idle");
      setError(err instanceof Error ? err.message : "Couldn't start the journal. Try again.");
      setShake((n) => n + 1);
    }
  }

  const label = existing ? "Open its journal" : { idle: "Open the notebook", saving: "Binding it", saved: "Ready" }[phase];

  return (
    <dialog {...dialogProps} className={`${form.dialog} ${styles.dialog}`} aria-labelledby={`${id}-title`} onClose={onClose}>
      <div className={form.panel} ref={panel}>
        <header className={form.head}>
          <h2 id={`${id}-title`} className={form.title}>
            A new journal
          </h2>
          <button type="button" className={form.close} onClick={close} aria-label="Close" disabled={busy}>
            <X aria-hidden />
          </button>
        </header>

        <form className={form.form} onSubmit={onSubmit} noValidate>
          <p className={styles.lede}>One notebook per book. Write as you read, and mark the page you were on.</p>
          <div className={form.field}>
            <BookSearch
              mode="pick"
              label="The book"
              showLabel
              placeholder="Search by title, author or ISBN"
              selected={book}
              onSelect={(b) => {
                setBook(b);
                setError(null);
              }}
              onClear={() => setBook(null)}
              disabled={busy}
              limit={5}
            />
          </div>

          {existing ? (
            <p className={styles.already} role="status">
              You already keep a journal for <em>{book?.title}</em>
              {existing.entry_count ? `, with ${existing.entry_count} ${existing.entry_count === 1 ? "entry" : "entries"}` : ""}.{" "}
              <Link href={`/journals/journal/${existing.id}`}>Open it</Link>
            </p>
          ) : (
            <>
              <CoverPicker value={color} onChange={setColor} disabled={busy} />
              <PrivacySwitch value={isPrivate} onChange={setIsPrivate} copy={JOURNAL_PRIVACY} />
            </>
          )}

          {error && (
            <p className={form.alert} role="alert">
              {error}
            </p>
          )}

          <div className={form.actions}>
            <button type="button" className={form.secondary} onClick={close} disabled={busy}>
              Cancel
            </button>
            <button
              type="submit"
              className={form.primary}
              disabled={busy}
              data-state={phase === "saved" ? "done" : phase === "saving" ? "busy" : undefined}
            >
              <span>{label}</span>
              <span className={form.primaryIcon} aria-hidden>
                {phase === "saved" ? (
                  <Check />
                ) : phase === "saving" ? (
                  <span className={form.dots}>
                    <i />
                    <i />
                    <i />
                  </span>
                ) : (
                  <ArrowRight />
                )}
              </span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
