"use client";

/**
 * A book cover drawn as a book: spine shading on the left, a sliver of page
 * edges on the right, a soft shadow under it. Under the picture is a green
 * cloth cover with the title and author printed on it: that's what shows with
 * no image, a broken one, or one that's slow or never arrives (Open Library's
 * cover server sometimes stalls). The picture fades in over it once loaded.
 *
 * It takes the size of its container (2:3). The tilt-out-of-the-shelf hover
 * lives in the parent's CSS, which targets [data-book] (and [data-board], the
 * front cover, for its shadow).
 */
import { ReactNode, useEffect, useRef, useState } from "react";
import { PageEdges } from "./PageEdges";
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
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const showImage = !!src && !failed;

  // A cached image can finish before React attaches onLoad
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) setLoaded(true);
  }, [src]);
  return (
    <span className={[styles.book, className].filter(Boolean).join(" ")} data-book>
      <PageEdges />
      <span className={styles.cover} data-board>
        <span className={styles.cloth} data-waiting={showImage || undefined} aria-hidden>
          <span className={styles.clothTitle}>{title || "Untitled"}</span>
          {author && <span className={styles.clothAuthor}>{author}</span>}
        </span>
        {showImage && (
          <img
            ref={imgRef}
            src={src!}
            alt=""
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            draggable={false}
            data-loaded={loaded || undefined}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
          />
        )}
      </span>
      {children}
    </span>
  );
}

export default BookCover;
