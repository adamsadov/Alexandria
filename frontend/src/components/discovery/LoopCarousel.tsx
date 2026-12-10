"use client";

/**
 * A shelf of books that scrolls sideways and loops: past the last book you're
 * back at the first. Scroll with a trackpad, touch, the arrow buttons or the
 * keyboard (Tab moves through the books).
 *
 * How the loop works: the books are rendered five times in a row and the view
 * starts on the middle copy. When scrolling settles outside the middle copy,
 * the track jumps by exactly one copy's width, which looks identical, so the
 * shelf never runs out. Only the middle copy is visible to screen readers and
 * the keyboard; the copies still take the pointer, so every book you can see
 * responds to hover.
 *
 * When every book already fits on screen there's nothing to loop, so it's a
 * plain row.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { FeaturedBook } from "@/lib/discovery";
import { fromFeatured, ShelfBookData } from "@/lib/books";
import { BookPeek } from "@/components/books/BookPeek";
import { ShelfBook } from "@/components/books/ShelfBook";
import { useBookPeek } from "@/components/books/useBookPeek";
import styles from "./LoopCarousel.module.css";

const COPIES = 5;
const MIDDLE = 2;

export function LoopCarousel({
  books,
  items,
  title,
  description,
  headingId,
  tone = "paper",
  headingLevel = 2,
}: {
  /** Discover shelves pass their books... */
  books?: FeaturedBook[];
  /** ...other pages pass ready-made items (e.g. editions) */
  items?: ShelfBookData[];
  title: string;
  description?: string;
  headingId?: string;
  tone?: "paper" | "deep";
  headingLevel?: 2 | 3;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const setWidthRef = useRef(0);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [loop, setLoop] = useState(false);
  const peek = useBookPeek();
  const shelfBooks = useMemo(() => items ?? (books ?? []).map(fromFeatured), [items, books]);
  const autoId = useId();
  const id = headingId ?? `${autoId}-heading`;
  const Heading = headingLevel === 2 ? "h2" : "h3";

  // Measure one copy of the shelf, and loop only if it's wider than the view.
  const measure = useCallback(() => {
    const track = trackRef.current;
    const first = track?.querySelector<HTMLElement>("[data-item]");
    if (!track || !first) return;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const setWidth = shelfBooks.length * (first.offsetWidth + gap);
    setWidthRef.current = setWidth;
    setLoop(shelfBooks.length > 2 && setWidth > track.clientWidth + first.offsetWidth);
  }, [shelfBooks.length]);

  useLayoutEffect(() => {
    measure();
    const track = trackRef.current;
    if (!track) return;
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [measure]);

  // Start on the middle copy whenever looping turns on or the books change.
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (track && loop) track.scrollLeft = setWidthRef.current * MIDDLE;
  }, [loop, shelfBooks]);

  // Once scrolling settles, hop back into the middle copy.
  const recentre = useCallback(() => {
    const track = trackRef.current;
    const width = setWidthRef.current;
    if (!track || !loop || !width) return;
    let x = track.scrollLeft;
    while (x < width * (MIDDLE - 0.5)) x += width;
    while (x >= width * (MIDDLE + 0.5)) x -= width;
    if (Math.abs(x - track.scrollLeft) > 1) track.scrollLeft = x;
  }, [loop]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || !loop) return;
    const supportsScrollEnd = "onscrollend" in window;
    const onScroll = () => {
      const width = setWidthRef.current;
      // A very long fling: don't let it reach the real ends.
      if (track.scrollLeft < width * 0.5 || track.scrollLeft > width * (COPIES - 1.5)) {
        recentre();
      }
      if (!supportsScrollEnd) {
        clearTimeout(settleTimer.current);
        settleTimer.current = setTimeout(recentre, 160);
      }
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    if (supportsScrollEnd) track.addEventListener("scrollend", recentre);
    return () => {
      track.removeEventListener("scroll", onScroll);
      track.removeEventListener("scrollend", recentre);
      clearTimeout(settleTimer.current);
    };
  }, [loop, recentre]);

  const step = (direction: 1 | -1) => {
    const track = trackRef.current;
    const first = track?.querySelector<HTMLElement>("[data-item]");
    if (!track || !first) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const distance = Math.max(track.clientWidth - first.offsetWidth * 1.5, first.offsetWidth);
    track.scrollBy({ left: direction * distance, behavior: reduce ? "auto" : "smooth" });
  };

  const copies = loop ? COPIES : 1;
  const canStep = loop;

  return (
    <section
      className={styles.shelf}
      data-tone={tone}
      aria-labelledby={id}
      onMouseLeave={peek.hide}
    >
      <div className={styles.head}>
        <div className={styles.headText}>
          <Heading id={id} className={styles.title}>
            {title}
          </Heading>
          {description && <p className={styles.description}>{description}</p>}
        </div>
        {canStep && (
          <div className={styles.controls}>
            <button
              type="button"
              className={styles.arrow}
              aria-label={`Scroll ${title} back`}
              onClick={() => step(-1)}
            >
              <ChevronLeft aria-hidden />
            </button>
            <button
              type="button"
              className={styles.arrow}
              aria-label={`Scroll ${title} forward`}
              onClick={() => step(1)}
            >
              <ChevronRight aria-hidden />
            </button>
          </div>
        )}
      </div>

      <div className={styles.viewport} data-loop={loop || undefined}>
        <span className={styles.ledge} aria-hidden />
        <div ref={trackRef} className={styles.track}>
          {Array.from({ length: copies }, (_, copy) => {
            const real = !loop || copy === MIDDLE;
            return shelfBooks.map((book, index) => (
              <div
                key={`${copy}-${book.key}-${index}`}
                className={styles.slot}
                data-item
                aria-hidden={real ? undefined : true}
              >
                {/* copies stay hoverable and clickable, but Tab only visits the real shelf */}
                <ShelfBook book={book} peek={peek} copy={!real} priority={real && index < 6} />
              </div>
            ));
          })}
        </div>
      </div>
      <BookPeek target={peek.target} id={peek.id} />
    </section>
  );
}

export default LoopCarousel;
