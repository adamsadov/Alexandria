"use client";

/**
 * Setting your page from the shelves, for the books on your Reading shelf.
 *
 * - Mouse: rest on a book and, instead of the "about this book" card, a small
 *   popover opens with your page (the shared PageProgress card). It stays
 *   open while the pointer is on the book or the popover, or you're typing.
 * - Phones: press and hold a book (a little haptic tap where the phone has
 *   one) and it opens as a sheet from the bottom. A normal tap still opens
 *   the book, and scrolling the shelf never opens it.
 * - Keyboard (and taps): the bookmark button on the cover opens it with the
 *   page field focused. Escape closes it and puts focus back.
 *
 *   const pages = usePagePopover();
 *   <li {...pages.bind(book)}> … <button onClick={(e) => pages.openFrom(book, e.currentTarget)}> …
 *   <PagePopover controls={pages} onFinish={…} />
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { PageProgress } from "@/components/books/PageProgress";
import { fetchReadingPage, knownReadingPage, type ReadingPage } from "@/lib/readingPage";
import type { ShelfItem } from "@/lib/shelves";
import styles from "./PagePopover.module.css";

/** Rest this long on a book before the popover opens (a little longer than the peek) */
const OPEN_MS = 420;
/** Leave the book and the popover this long before it closes */
const CLOSE_MS = 280;
/** Press and hold this long on a phone */
const HOLD_MS = 450;
/** A finger that moves this far is scrolling, not holding */
const HOLD_SLOP = 10;

const GAP = 12;
const MARGIN = 12;

export type PageTarget = {
  book: ShelfItem & { bookId: string };
  /** The book's slot, to place the popover by */
  anchor: HTMLElement;
  /** Where focus goes back to when it closes (the bookmark button), if anywhere */
  returnTo: HTMLElement | null;
  /** A bottom sheet (phones) rather than a popover by the book */
  sheet: boolean;
  /** Opened from the keyboard: focus the page field */
  focus: boolean;
};

export type PagePopoverControls = ReturnType<typeof usePagePopover>;

export function usePagePopover() {
  const [target, setTarget] = useState<PageTarget | null>(null);
  const current = useRef<PageTarget | null>(null);
  current.current = target;
  const openTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);
  const holdTimer = useRef<number | undefined>(undefined);
  const holdFrom = useRef<{ x: number; y: number } | null>(null);
  const swallowClick = useRef(false);
  /** Typing a page: pointer comings and goings don't close it */
  const pinned = useRef(false);

  const clearTimers = () => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
    window.clearTimeout(holdTimer.current);
  };

  const close = useCallback((restoreFocus = false) => {
    clearTimers();
    pinned.current = false;
    const was = current.current;
    setTarget(null);
    if (restoreFocus) was?.returnTo?.focus();
  }, []);

  const open = useCallback((next: PageTarget) => {
    clearTimers();
    pinned.current = next.focus;
    setTarget(next);
  }, []);

  /** The pointer is over the book or the popover: stay open */
  const keep = useCallback(() => window.clearTimeout(closeTimer.current), []);

  /** The pointer left: close in a moment, unless it comes back or you're typing */
  const leave = useCallback(() => {
    window.clearTimeout(openTimer.current);
    if (pinned.current || current.current?.sheet) return;
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => close(), CLOSE_MS);
  }, [close]);

  const pin = useCallback((on: boolean) => {
    pinned.current = on;
  }, []);

  const cancelHold = () => {
    window.clearTimeout(holdTimer.current);
    holdFrom.current = null;
  };

  useEffect(() => () => clearTimers(), []);

  /** Props for a Reading-shelf book's slot */
  const bind = useCallback(
    (book: ShelfItem) => {
      if (!book.bookId) return {};
      const item = book as PageTarget["book"];
      return {
        onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
          if (e.pointerType !== "mouse") return;
          keep();
          if (current.current?.book.key === book.key) return;
          const anchor = e.currentTarget;
          window.clearTimeout(openTimer.current);
          openTimer.current = window.setTimeout(
            () => open({ book: item, anchor, returnTo: null, sheet: false, focus: false }),
            OPEN_MS
          );
        },
        onPointerLeave: (e: React.PointerEvent<HTMLElement>) => {
          if (e.pointerType === "mouse") leave();
        },
        onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
          if (e.pointerType === "mouse") return;
          holdFrom.current = { x: e.clientX, y: e.clientY };
          const anchor = e.currentTarget;
          window.clearTimeout(holdTimer.current);
          holdTimer.current = window.setTimeout(() => {
            holdFrom.current = null;
            swallowClick.current = true;
            navigator.vibrate?.(12);
            open({ book: item, anchor, returnTo: null, sheet: true, focus: false });
          }, HOLD_MS);
        },
        onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
          const from = holdFrom.current;
          if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > HOLD_SLOP) cancelHold();
        },
        onPointerUp: () => {
          cancelHold();
          // the tap that ends a hold shouldn't open the book; if no click comes, forget it
          if (swallowClick.current) window.setTimeout(() => (swallowClick.current = false), 400);
        },
        onPointerCancel: cancelHold,
        onContextMenu: (e: React.MouseEvent) => {
          // the phone's own long-press menu would cover the sheet
          if (swallowClick.current || holdFrom.current) e.preventDefault();
        },
        onClickCapture: (e: React.MouseEvent) => {
          if (!swallowClick.current) return;
          swallowClick.current = false;
          e.preventDefault();
          e.stopPropagation();
        },
      };
    },
    [keep, leave, open]
  );

  /** The bookmark button: open with the page field focused */
  const openFrom = useCallback(
    (book: ShelfItem, button: HTMLElement) => {
      if (!book.bookId) return;
      const anchor = (button.closest("li") as HTMLElement | null) ?? button;
      const sheet = window.matchMedia("(hover: none)").matches;
      open({ book: book as PageTarget["book"], anchor, returnTo: button, sheet, focus: true });
    },
    [open]
  );

  return { target, bind, openFrom, close, keep, leave, pin };
}

/* ------------------------------------------------------------ the popover */

type Load = { state: "loading" } | { state: "failed" } | { state: "ready"; page: ReadingPage };

export function PagePopover({
  controls,
  onFinish,
}: {
  controls: PagePopoverControls;
  /** Move the book to the Read shelf */
  onFinish?: (book: ShelfItem) => void;
}) {
  const { target } = controls;
  if (!target || typeof document === "undefined") return null;
  // keyed by book, so each book starts fresh
  return createPortal(
    <Popover key={target.book.key} target={target} controls={controls} onFinish={onFinish} />,
    document.body
  );
}

function Popover({
  target,
  controls,
  onFinish,
}: {
  target: PageTarget;
  controls: PagePopoverControls;
  onFinish?: (book: ShelfItem) => void;
}) {
  const { book, sheet } = target;
  const ref = useRef<HTMLDivElement>(null);
  const known = knownReadingPage(book.bookId);
  const [load, setLoad] = useState<Load>(known ? { state: "ready", page: known } : { state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [pos, setPos] = useState<{ top: number; left: number; below: boolean } | null>(null);
  const { close, keep, leave, pin } = controls;

  // Always ask for the latest (another tab, the club page), showing what we knew meanwhile
  useEffect(() => {
    const controller = new AbortController();
    fetchReadingPage(book.bookId, controller.signal)
      .then((page) => setLoad({ state: "ready", page }))
      .catch((err) => {
        if (err.name !== "AbortError") setLoad((l) => (l.state === "ready" ? l : { state: "failed" }));
      });
    return () => controller.abort();
  }, [book.bookId, attempt]);

  // Beside the book: above it if there's room, otherwise below; kept on screen
  useLayoutEffect(() => {
    if (sheet || !ref.current) return;
    const rect = (target.anchor.querySelector<HTMLElement>("[data-book]") ?? target.anchor).getBoundingClientRect();
    const box = ref.current.getBoundingClientRect();
    const below = rect.top - box.height - GAP < MARGIN;
    const top = below ? rect.bottom + GAP : rect.top - box.height - GAP;
    const centre = rect.left + rect.width / 2 - box.width / 2;
    const left = Math.min(Math.max(centre, MARGIN), window.innerWidth - box.width - MARGIN);
    setPos({ top, left, below });
  }, [sheet, target.anchor, load.state]);

  // Escape closes; a press outside closes; scrolling the page puts a popover away (not a sheet)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close(true);
      }
    };
    const onDown = (e: PointerEvent) => {
      const node = e.target as Node;
      if (ref.current?.contains(node) || (!sheet && target.anchor.contains(node))) return;
      close();
    };
    const onScroll = (e: Event) => {
      if (sheet || ref.current?.contains(e.target as Node)) return;
      close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [close, sheet, target.anchor]);

  // A sheet takes focus so Escape and screen readers land in it
  useEffect(() => {
    if (sheet && !target.focus) ref.current?.focus();
  }, [sheet, target.focus]);

  const body = (
    <div
      ref={ref}
      role="dialog"
      aria-label={`Your page in ${book.title}`}
      tabIndex={-1}
      className={sheet ? styles.sheet : styles.popover}
      data-below={pos?.below || undefined}
      data-ready={sheet || pos ? true : undefined}
      style={sheet ? undefined : pos ? { top: pos.top, left: pos.left } : { top: -9999, left: -9999 }}
      onPointerEnter={(e) => e.pointerType === "mouse" && keep()}
      onPointerLeave={(e) => e.pointerType === "mouse" && leave()}
      // Typing a page keeps it open whatever the pointer does; clicking − or + doesn't
      onFocus={(e) => pin(e.target instanceof HTMLInputElement)}
      onBlur={(e) => {
        if (!(e.relatedTarget instanceof HTMLInputElement && e.currentTarget.contains(e.relatedTarget))) pin(false);
      }}
    >
      {sheet && <span className={styles.handle} aria-hidden />}
      <div className={styles.head}>
        <div className={styles.headText}>
          <p className={styles.kicker}>Your page</p>
          <p className={styles.title}>{book.title}</p>
          {book.author && <p className={styles.author}>{book.author}</p>}
        </div>
        <button type="button" className={styles.close} onClick={() => close(true)} aria-label="Close">
          <X aria-hidden />
        </button>
      </div>

      {load.state === "ready" ? (
        <PageProgress
          bookId={book.bookId}
          page={load.page.page}
          total={load.page.total_pages}
          clubs={load.page.clubs}
          compact
          autoFocus={target.focus}
          onSaved={(page) => setLoad({ state: "ready", page })}
          onFinish={onFinish ? () => onFinish(book) : undefined}
        />
      ) : load.state === "failed" ? (
        <p className={styles.failed}>
          Your page didn&apos;t load.{" "}
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </p>
      ) : (
        <div className={styles.skeleton} aria-label="Finding your page" role="status">
          <span />
          <span />
          <span />
        </div>
      )}
    </div>
  );

  if (!sheet) return body;
  return (
    <>
      <div className={styles.scrim} aria-hidden onClick={() => close()} />
      {body}
    </>
  );
}
