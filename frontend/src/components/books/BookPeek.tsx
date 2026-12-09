"use client";

/**
 * The small "about this book" card that appears over a cover after the pointer
 * rests on it (or the cover gets keyboard focus). It floats in a portal so the
 * carousel's scrolling track doesn't clip it, and never takes the pointer.
 * Pages don't render it directly: useBookPeek and ShelfBook do.
 */
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Star } from "lucide-react";
import { ratingLabel, ShelfBookData } from "@/lib/books";
import styles from "./BookPeek.module.css";

export type PeekTarget = { book: ShelfBookData; rect: DOMRect };

const GAP = 12;
const MARGIN = 12;

export function BookPeek({ target, id }: { target: PeekTarget | null; id?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; below: boolean } | null>(null);

  useLayoutEffect(() => {
    if (!target || !ref.current) {
      setPos(null);
      return;
    }
    const { rect } = target;
    const box = ref.current.getBoundingClientRect();
    const below = rect.top - box.height - GAP < MARGIN;
    const top = below ? rect.bottom + GAP : rect.top - box.height - GAP;
    const centre = rect.left + rect.width / 2 - box.width / 2;
    const left = Math.min(Math.max(centre, MARGIN), window.innerWidth - box.width - MARGIN);
    setPos({ top, left, below });
  }, [target]);

  if (!target || typeof document === "undefined") return null;
  const { book } = target;
  const rating = ratingLabel(book.rating);
  const genres = (book.genres ?? []).slice(0, 3);

  return createPortal(
    <div
      ref={ref}
      id={id}
      role="tooltip"
      className={styles.peek}
      data-below={pos?.below || undefined}
      data-ready={pos ? true : undefined}
      style={pos ? { top: pos.top, left: pos.left } : { top: -9999, left: -9999 }}
    >
      <p className={styles.title}>{book.title}</p>
      <p className={styles.author}>{book.author}</p>
      {(book.year || rating) && (
        <p className={styles.meta}>
          {book.year ? <span>{book.year}</span> : null}
          {rating && (
            <span className={styles.rating}>
              <Star aria-hidden className={styles.star} />
              {rating}
            </span>
          )}
        </p>
      )}
      {book.summary && <p className={styles.summary}>{book.summary}</p>}
      {genres.length > 0 && (
        <ul className={styles.genres}>
          {genres.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      )}
    </div>,
    document.body
  );
}

export default BookPeek;
