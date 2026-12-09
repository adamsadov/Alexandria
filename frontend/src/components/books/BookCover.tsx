"use client";

/**
 * A book cover drawn as a book: spine shading on the left, a sliver of page
 * edges on the right, a soft shadow under it. With no image (or a broken one)
 * it prints the title and author on a green cloth cover instead.
 *
 * It takes the size of its container (2:3). The tilt-out-of-the-shelf hover
 * lives in the parent's CSS, which targets `.book`.
 */
import { ReactNode, useState } from "react";
import styles from "./BookCover.module.css";

export function BookCover({
  src,
  title,
  author,
  priority = false,
  className,
  children,
}: {
  src: string | null | undefined;
  title?: string;
  author?: string;
  priority?: boolean;
  className?: string;
  /** Drawn on the book (e.g. a bookmark ribbon), so it moves with it */
  children?: ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = !!src && !failed;
  return (
    <span className={[styles.book, className].filter(Boolean).join(" ")} data-book>
      <span className={styles.cover}>
        {showImage ? (
          <img
            src={src!}
            alt=""
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            draggable={false}
            onError={() => setFailed(true)}
          />
        ) : (
          <span className={styles.cloth} aria-hidden>
            <span className={styles.clothTitle}>{title || "Untitled"}</span>
            {author && <span className={styles.clothAuthor}>{author}</span>}
          </span>
        )}
      </span>
      {children}
    </span>
  );
}

export default BookCover;
