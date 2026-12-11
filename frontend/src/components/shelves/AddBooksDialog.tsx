"use client";

/**
 * Put books on one shelf from search, without leaving /shelves.
 *
 *   Add to Reading                                        ✕
 *   [ Search for a book to add                     ]
 *   Just added
 *     [cover] Dune · Frank Herbert                    ✓
 *     [cover] Emma · Jane Austen      Already on this shelf
 *                                                  [Done]
 *
 * Each pick goes straight onto the shelf (the search clears, ready for the
 * next one); the page behind updates as you go.
 */
import { useId, useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { BookSearch } from "@/components/search/BookSearch";
import { useModalDialog } from "@/components/ui/useModalDialog";
import { joinAuthors } from "@/lib/books";
import type { BookResult } from "@/lib/search";
import { addToShelf, isStatusType, STATUS_TYPES, type Shelf, type ShelfItem } from "@/lib/shelves";
import frame from "./ShelfFormDialog.module.css";
import styles from "./AddBooksDialog.module.css";

type Pick = { book: BookResult; state: "adding" | "added" | "failed"; message?: string };

export function AddBooksDialog({
  shelf,
  onClose,
  onAdded,
}: {
  /** The shelf to add to; null keeps the dialog closed */
  shelf: Shelf | null;
  onClose: () => void;
  onAdded: (shelf: Shelf, item: ShelfItem) => void;
}) {
  const titleId = useId();
  // Keep showing the shelf while the dialog animates closed
  const [target, setTarget] = useState<Shelf | null>(shelf);
  const [picks, setPicks] = useState<Pick[]>([]);
  const { close, dialogProps } = useModalDialog({
    open: shelf != null,
    focus: "input",
    onOpen: () => {
      setTarget(shelf);
      setPicks([]);
    },
  });

  const update = (id: number, change: Partial<Pick>) =>
    setPicks((list) => list.map((p) => (p.book.id === id ? { ...p, ...change } : p)));

  async function add(book: BookResult) {
    if (!target || picks.some((p) => p.book.id === book.id && p.state !== "failed")) return;
    setPicks((list) => [{ book, state: "adding" }, ...list.filter((p) => p.book.id !== book.id)]);
    try {
      const item = await addToShelf(target.id, { book: book.id });
      update(book.id, { state: "added" });
      onAdded(target, item);
    } catch (err) {
      update(book.id, { state: "failed", message: err instanceof Error ? err.message : "Couldn't add it. Try again." });
    }
  }

  const others = target && isStatusType(target.shelf_type) ? STATUS_TYPES.filter((t) => t !== target.shelf_type) : [];

  return (
    <dialog {...dialogProps} className={frame.dialog} aria-labelledby={titleId} onClose={onClose}>
      <div className={frame.panel}>
        <header className={frame.head}>
          <h2 id={titleId} className={`${frame.title} ${styles.title}`}>
            Add to <span className={styles.shelfName}>{target?.name}</span>
          </h2>
          <button type="button" className={frame.close} onClick={close} aria-label="Close">
            <X aria-hidden />
          </button>
        </header>

        <div className={styles.body}>
          {others.length > 0 && (
            <p className={styles.hint}>
              A book sits on one of Want to Read, Reading and Read at a time, so adding it here takes it off{" "}
              {others.join(" or ")}.
            </p>
          )}
          <BookSearch
            mode="pick"
            variant="inline"
            label={`Search for a book to add to ${target?.name ?? "this shelf"}`}
            placeholder="Search for a book to add"
            onSelect={add}
          />

          {picks.length > 0 && (
            <section className={styles.added} aria-label="Just added">
              <h3 className={styles.addedTitle}>Just added</h3>
              <ul className={styles.list} aria-live="polite">
                {picks.map((p) => (
                  <li key={p.book.id} className={styles.item} data-state={p.state}>
                    <span className={styles.thumb} aria-hidden>
                      <BookCover src={p.book.cover_image} title={p.book.title} />
                    </span>
                    <span className={styles.text}>
                      <span className={styles.bookTitle}>{p.book.title}</span>
                      <span className={styles.author}>
                        {p.state === "failed" ? p.message : joinAuthors(p.book.authors)}
                      </span>
                    </span>
                    <span className={styles.status}>
                      {p.state === "adding" && <Loader2 className={styles.spin} aria-label="Adding" />}
                      {p.state === "added" && <Check className={styles.tick} aria-label="Added" />}
                      {p.state === "failed" && <X className={styles.cross} aria-label="Not added" />}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div className={frame.actions}>
            <button type="button" className={frame.primary} onClick={close}>
              <span>Done</span>
              <span className={frame.primaryIcon} aria-hidden>
                <Check />
              </span>
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
