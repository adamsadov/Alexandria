"use client";

/**
 * A bookcase and the shelves in it: the painted wood, the books standing face
 * out, the brass label. The shelves page fills it with your books; the landing
 * page with a few of its own.
 *
 *   <Bookcase>
 *     <ShelfRow shelf={shelf} index={0} peek={peek} />
 *   </Bookcase>
 *
 * Without onAdd, onEdit and onRemove a shelf is only for looking at.
 */
import { useEffect, useId, useRef, useState } from "react";
import { Bookmark, ChevronLeft, ChevronRight, Lock, Pencil, Plus, X } from "lucide-react";
import { ShelfBook } from "@/components/books/ShelfBook";
import type { BookPeekControls } from "@/components/books/useBookPeek";
import { isOwnShelf, KEPT_NOTES, type ShelfItem, type ShelfWithBooks } from "@/lib/shelves";
import { EmptyNook, sceneFor } from "./EmptyNook";
import type { PagePopoverControls } from "./PagePopover";
import styles from "./ShelvesPage.module.css";

export function Bookcase({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${styles.library} ${styles.case}`}>
      <div className={styles.cornice} aria-hidden />
      <div className={styles.shelves}>{children}</div>
      <div className={styles.plinth} aria-hidden />
    </div>
  );
}

export function ShelfRow({
  shelf,
  index,
  peek,
  pages,
  onEdit,
  onAdd,
  onRemove,
  leavingBooks = [],
  leaving = false,
  fresh = false,
}: {
  shelf: ShelfWithBooks;
  index: number;
  peek: BookPeekControls;
  /** Your Reading shelf: books open your page instead of the peek */
  pages?: PagePopoverControls;
  onEdit?: () => void;
  /** Left out on someone else's shelves */
  onAdd?: () => void;
  onRemove?: (book: ShelfItem) => void;
  leavingBooks?: string[];
  leaving?: boolean;
  fresh?: boolean;
}) {
  const labelId = useId();
  const row = useRef<HTMLUListElement>(null);
  // Which ways there are more books than fit: shows that end's arrow and fades that edge
  const [more, setMore] = useState({ back: false, forward: false });
  const note = isOwnShelf(shelf) ? shelf.shelf_desc : KEPT_NOTES[shelf.shelf_type];
  const count = shelf.books.length;
  const firstKey = shelf.books[0]?.key;

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const check = () => {
      const back = el.scrollLeft > 4;
      const forward = el.scrollWidth - el.clientWidth - el.scrollLeft > 4;
      setMore((m) => (m.back === back && m.forward === forward ? m : { back, forward }));
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    el.addEventListener("scroll", check, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", check);
    };
  }, [count]);

  // A book added at the front: bring the start of the shelf back into view
  const lastFirst = useRef(firstKey);
  useEffect(() => {
    if (firstKey && lastFirst.current && firstKey !== lastFirst.current) {
      row.current?.scrollTo({ left: 0, behavior: "smooth" });
    }
    lastFirst.current = firstKey;
  }, [firstKey]);

  /** Slide the shelf along by most of its width */
  const slide = (direction: 1 | -1) => {
    const el = row.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <section
      id={`shelf-${shelf.id}`}
      className={styles.shelf}
      aria-labelledby={labelId}
      style={{ "--row": index } as React.CSSProperties}
      data-leaving={leaving || undefined}
      data-fresh={fresh || undefined}
    >
      <div className={styles.shelfInner}>
        <div className={styles.nook} data-back={more.back || undefined} data-forward={more.forward || undefined}>
          {count ? (
            <>
              <ShelfArrow direction={-1} visible={more.back} label={`Earlier books on ${shelf.name}`} onSlide={slide} />
              <ShelfArrow direction={1} visible={more.forward} label={`More books on ${shelf.name}`} onSlide={slide} />
              <ul className={styles.row} ref={row} aria-label={`Books on ${shelf.name}`}>
                {shelf.books.map((book, i) => {
                  const paged = !!pages && !!book.bookId;
                  return (
                    <li
                      key={book.key}
                      className={styles.slot}
                      style={{ "--i": Math.min(i, 12) } as React.CSSProperties}
                      data-leaving={leavingBooks.includes(book.key) || undefined}
                      data-pages={paged || undefined}
                      {...(paged ? pages.bind(book) : {})}
                    >
                      <ShelfBook book={book} peek={paged ? undefined : peek} caption={false} priority={index < 2 && i < 6} />
                      {paged && (
                        <button
                          type="button"
                          className={styles.mark}
                          onClick={(e) => pages.openFrom(book, e.currentTarget)}
                          aria-label={`Set your page in ${book.title}`}
                          aria-haspopup="dialog"
                          title="Your page"
                        >
                          <Bookmark aria-hidden />
                        </button>
                      )}
                      {onRemove && (
                        <button
                          type="button"
                          className={styles.remove}
                          onClick={() => onRemove(book)}
                          aria-label={`Take ${book.title} off ${shelf.name}`}
                          title="Take off this shelf"
                        >
                          <X aria-hidden />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <EmptyNook scene={sceneFor(index)} />
          )}
        </div>

        <div className={styles.plank}>
          <div className={styles.label}>
            <span className={styles.plate}>
              {shelf.is_private && <Lock className={styles.plateLock} aria-label="Private" />}
              <span id={labelId} className={styles.plateName}>
                {shelf.name}
              </span>
            </span>
            <span className={styles.count}>
              {count} {count === 1 ? "book" : "books"}
            </span>
            {note && <span className={styles.note}>{note}</span>}
          </div>
          <div className={styles.tools}>
            {onAdd && (
              <button data-action="add" type="button" className={styles.edit} onClick={onAdd} aria-label={`Add books to ${shelf.name}`}>
                <Plus aria-hidden />
                <span>Add</span>
              </button>
            )}
            {onEdit && (
              <button data-action="edit" type="button" className={styles.edit} onClick={onEdit} aria-label={`Edit ${shelf.name}`}>
                <Pencil aria-hidden />
                <span>Edit</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/** An arrow at one end of a shelf that slides it along; only there when there are more books that way */
function ShelfArrow({
  direction,
  visible,
  label,
  onSlide,
}: {
  direction: 1 | -1;
  visible: boolean;
  label: string;
  onSlide: (direction: 1 | -1) => void;
}) {
  return (
    <button
      type="button"
      className={`${styles.arrow} ${direction < 0 ? styles.arrowBack : styles.arrowForward}`}
      data-visible={visible || undefined}
      onClick={() => onSlide(direction)}
      aria-label={label}
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
    >
      {direction < 0 ? <ChevronLeft aria-hidden /> : <ChevronRight aria-hidden />}
    </button>
  );
}
