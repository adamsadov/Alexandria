"use client";

/**
 * Your page in a book, and changing it. The same card everywhere a page can
 * be set: the club page, the book page, the profile's reading stand and the
 * shelves' popover.
 *
 *   I'M ON PAGE                    ✓ Saved
 *   ( −  1 2 0  + )  of 412
 *   ████████████░░░░░░░░░░░░░░░░░░░░
 *   29% of the way · 292 pages to go
 *   (Reading with The Night Owls →)
 *
 * The counter rolls like an odometer; focus it to type. There's no Save
 * button: it saves by itself a moment after you stop changing it, and
 * straight away on Enter or leaving the field. "Saved" pops up beside the
 * label and fades away; if a save fails, "Try again" stays there instead. Clubs are only mentioned when you're reading the book in
 * one; on the club page (`spoilers`) the line underneath talks about the
 * club's spoiler veils instead.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Minus, Plus, Users } from "lucide-react";
import { Odometer } from "@/components/club/room/Odometer";
import { MAX_PAGE, percentOf, saveReadingPage, type ReadingPage } from "@/lib/readingPage";
import styles from "./PageProgress.module.css";

/** How long after the last change it saves by itself */
const AUTOSAVE_MS = 900;
/** How far the − and + buttons move */
const STEP = 10;

type SaveState = "idle" | "saving" | "saved" | "error";

export function PageProgress({
  bookId,
  page,
  total,
  clubs = [],
  spoilers = false,
  compact = false,
  autoFocus = false,
  onSaved,
  onFinish,
  className,
}: {
  bookId: string;
  /** The page saved so far */
  page: number;
  /** The book's length, when it's known */
  total: number | null | undefined;
  /** Your clubs reading this book (mentioned unless `spoilers`) */
  clubs?: { id: number; name: string }[];
  /** On the club page: the line underneath is about the club's spoilers */
  spoilers?: boolean;
  /** Smaller, for a popover */
  compact?: boolean;
  autoFocus?: boolean;
  onSaved?: (result: ReadingPage) => void;
  /** Offered once you're on the last page: "Finished it?" */
  onFinish?: () => void;
  className?: string;
}) {
  const id = useId();
  const length = total || null;
  const [saved, setSaved] = useState(page);
  const [text, setText] = useState(String(page));
  const [touched, setTouched] = useState(false);
  const [typing, setTyping] = useState(false);
  const [state, setState] = useState<SaveState>("idle");
  const timer = useRef<number | undefined>(undefined);

  // A page from outside (a refresh, another place): show it unless you're mid-change
  useEffect(() => {
    setSaved(page);
    if (!touched) setText(String(page));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the saved page changes
  }, [page]);

  const value = Math.max(0, Math.min(Number(text) || 0, length ?? MAX_PAGE));
  const dirty = touched && value !== saved;
  const percent = percentOf(touched ? value : saved, length);
  const latest = useRef(value);
  latest.current = value;

  const save = useCallback(
    async (next: number) => {
      window.clearTimeout(timer.current);
      if (next === saved) {
        setTouched(false);
        return;
      }
      setState("saving");
      try {
        const result = await saveReadingPage(bookId, next);
        setSaved(result.page);
        // changed again while it saved: the next autosave picks that up
        if (latest.current === result.page) setTouched(false);
        setState("saved");
        onSaved?.(result);
        window.setTimeout(() => setState((s) => (s === "saved" ? "idle" : s)), 2400);
      } catch {
        setState("error");
      }
    },
    [bookId, saved, onSaved]
  );

  // Save a moment after the last change (not while it's failing: Try again is there)
  useEffect(() => {
    if (!dirty || state === "saving" || state === "error") return;
    timer.current = window.setTimeout(() => void save(value), AUTOSAVE_MS);
    return () => window.clearTimeout(timer.current);
  }, [dirty, value, state, save]);

  // Closed with a change still waiting (a popover put away): save it anyway
  const pending = useRef<() => void>(() => {});
  pending.current = () => {
    if (dirty && state !== "saving") void save(value);
  };
  useEffect(() => () => pending.current(), []);

  const change = (next: string) => {
    setText(next);
    setTouched(true);
    if (state === "error" || state === "saved") setState("idle");
  };
  const nudge = (delta: number) => change(String(Math.max(0, Math.min(value + delta, length ?? MAX_PAGE))));

  const shown = touched ? value : saved;
  const left = length ? Math.max(length - shown, 0) : null;
  const finished = !!length && saved >= length;

  let note: string;
  if (spoilers) {
    note =
      state === "saved"
        ? `Discussions up to page ${saved} are clear for you now.`
        : shown
          ? `${percent != null ? `${percent}% of the way. ` : ""}Talk past page ${saved} stays blurred.`
          : "Set your page so the club's spoilers stay hidden.";
  } else if (!shown) {
    note = clubs.length ? "Set your page as you read. Your clubs see the same one." : "Set your page as you read.";
  } else if (left === 0) {
    note = "That's the last page.";
  } else if (left != null) {
    note = `${percent}% of the way · ${left} ${left === 1 ? "page" : "pages"} to go`;
  } else {
    note = "This edition's length isn't known, so there's no bar.";
  }

  return (
    <form
      className={[styles.progress, className].filter(Boolean).join(" ")}
      data-compact={compact || undefined}
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty || state === "error") void save(value);
      }}
    >
      <div className={styles.head}>
        <label className={styles.label} htmlFor={`${id}-page`}>
          I&apos;m on page
        </label>
        {/* Saving, then "Saved" (it fades by itself), or a way to try again */}
        <span className={styles.status} aria-live="polite">
          {state === "saving" ? (
            <span className={styles.saving}>Saving…</span>
          ) : state === "saved" ? (
            <span className={styles.saved}>
              <Check aria-hidden /> Saved
            </span>
          ) : state === "error" ? (
            <button type="button" className={styles.retry} onClick={() => void save(value)}>
              Didn&apos;t save · Try again
            </button>
          ) : null}
        </span>
      </div>
      <div className={styles.control}>
        <div className={styles.counter}>
          <button type="button" className={styles.step} onClick={() => nudge(-STEP)} aria-label={`Back ${STEP} pages`}>
            <Minus aria-hidden />
          </button>
          {/* The counter rolls its digits; focus it to type a page */}
          <span className={styles.field} data-typing={typing || undefined}>
            <input
              id={`${id}-page`}
              className={styles.input}
              inputMode="numeric"
              autoComplete="off"
              enterKeyHint="done"
              autoFocus={autoFocus}
              value={text}
              onFocus={(e) => {
                setTyping(true);
                e.currentTarget.select();
              }}
              onBlur={() => {
                setTyping(false);
                setText(String(value));
                if (dirty && state !== "saving") void save(value);
              }}
              onChange={(e) => change(e.target.value.replace(/\D/g, "").slice(0, 5))}
              aria-describedby={length ? `${id}-of` : undefined}
            />
            <Odometer value={value} className={styles.reels} />
          </span>
          <button type="button" className={styles.step} onClick={() => nudge(STEP)} aria-label={`Forward ${STEP} pages`}>
            <Plus aria-hidden />
          </button>
        </div>
        {length && (
          <span className={styles.of} id={`${id}-of`}>
            of <span className={styles.total}>{length}</span>
          </span>
        )}
      </div>

      {percent != null && (
        <div
          className={styles.track}
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label="How far you've read"
        >
          <span style={{ width: `${percent}%` }} />
        </div>
      )}

      <p className={styles.note}>{note}</p>

      {finished && onFinish && (
        <button type="button" className={styles.finish} onClick={onFinish}>
          <Check aria-hidden />
          Finished it? Move it to Read
        </button>
      )}

      {!spoilers && clubs.length > 0 && (
        <Link href={`/club/${clubs[0].id}`} className={styles.club}>
          <Users aria-hidden />
          <span>
            Reading with <strong>{clubs[0].name}</strong>
            {clubs.length > 1 && ` and ${clubs.length - 1} more`}
          </span>
          <ArrowRight aria-hidden className={styles.clubArrow} />
        </Link>
      )}
    </form>
  );
}

export default PageProgress;
