"use client";

/**
 * A book you can pick up: the cover, and on hover (or keyboard focus) it tips
 * out of the shelf toward you, showing its pages. Pass a `peek` from
 * useBookPeek to also show the "about this book" card after a moment.
 *
 * Use it anywhere books appear (shelves, grids, lists). It fills the width it
 * is given, at 2:3; the caption underneath is optional.
 *
 * Colours can be set by the parent through CSS variables:
 *   --book-fg, --book-fg-muted (caption), --book-focus (focus ring)
 */
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { ShelfBookData } from "@/lib/books";
import { BookCover } from "./BookCover";
import type { BookPeekControls } from "./useBookPeek";
import styles from "./ShelfBook.module.css";

export function ShelfBook({
  book,
  peek,
  caption = true,
  priority = false,
  copy = false,
  className,
  style,
  children,
}: {
  book: ShelfBookData;
  peek?: BookPeekControls;
  /** Title and author under the cover */
  caption?: boolean;
  /** Load the cover straight away (books in the first screen) */
  priority?: boolean;
  /** A visual duplicate (e.g. a looping carousel's copies): skipped by Tab */
  copy?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Drawn on the cover, so it tilts with the book (e.g. a ribbon) */
  children?: ReactNode;
}) {
  const content = (
    <>
      <BookCover src={book.cover} title={book.title} author={book.author} priority={priority}>
        {children}
      </BookCover>
      {caption && book.title && (
        <span className={styles.caption}>
          <span className={styles.title}>{book.title}</span>
          <span className={styles.author}>{book.author}</span>
        </span>
      )}
    </>
  );
  const classes = [styles.book, className].filter(Boolean).join(" ");

  if (!book.href) {
    return (
      <span className={classes} style={style}>
        {content}
      </span>
    );
  }

  return (
    <Link
      href={book.href}
      className={classes}
      style={style}
      tabIndex={copy ? -1 : undefined}
      aria-describedby={!copy && peek ? peek.describes(book) : undefined}
      {...(peek ? peek.bind(book) : {})}
    >
      {content}
    </Link>
  );
}

export default ShelfBook;
