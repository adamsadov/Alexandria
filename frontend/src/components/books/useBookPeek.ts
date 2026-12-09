"use client";

/**
 * The "about this book" card for a group of books (a shelf, a results grid).
 * One per group: resting the pointer on a book for a moment, or tabbing to it,
 * shows its card; leaving, scrolling or blurring hides it.
 *
 *   const peek = useBookPeek();
 *   ...books.map((b) => <ShelfBook key={b.key} book={b} peek={peek} />)
 *   <BookPeek target={peek.target} id={peek.id} />
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { ShelfBookData } from "@/lib/books";
import type { PeekTarget } from "./BookPeek";

const DELAY_MS = 380;

export type BookPeekControls = ReturnType<typeof useBookPeek>;

export function useBookPeek() {
  const [target, setTarget] = useState<PeekTarget | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const id = `${useId()}-peek`;

  const hide = useCallback(() => {
    clearTimeout(timer.current);
    setTarget(null);
  }, []);

  const show = useCallback((book: ShelfBookData, el: HTMLElement, delay: number) => {
    clearTimeout(timer.current);
    if (!book.title) return; // placeholder covers have nothing to say
    const cover = el.querySelector<HTMLElement>("[data-book]") ?? el;
    timer.current = setTimeout(() => setTarget({ book, rect: cover.getBoundingClientRect() }), delay);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  // The card is pinned to where the cover was; any scroll (the page or a
  // carousel track, caught on the way down) puts it away.
  useEffect(() => {
    if (!target) return;
    window.addEventListener("scroll", hide, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", hide, { capture: true });
  }, [target, hide]);

  /** Props for the element that holds the book */
  const bind = useCallback(
    (book: ShelfBookData) => ({
      onPointerEnter: (e: React.PointerEvent<HTMLElement>) => {
        if (e.pointerType === "mouse") show(book, e.currentTarget, DELAY_MS);
      },
      onPointerLeave: hide,
      onFocus: (e: React.FocusEvent<HTMLElement>) => {
        if (e.currentTarget.matches(":focus-visible")) show(book, e.currentTarget, 0);
      },
      onBlur: hide,
    }),
    [show, hide]
  );

  const describes = (book: ShelfBookData) => (target?.book.key === book.key ? id : undefined);

  return { target, id, bind, hide, describes };
}

export default useBookPeek;
