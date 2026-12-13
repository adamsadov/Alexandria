"use client";

/**
 * Your relationship to the book, in one row: Want to read / Reading / Read
 * (one at a time; a marker slides to the one you pick), Owned, the heart for
 * Favorites, and "Add to shelf" for everything else.
 *
 * Signed out, every button sends you to sign in (and back).
 */
import { useState } from "react";
import { Bookmark, BookOpen, Check, Heart, Library, Plus } from "lucide-react";
import { BookShelvesControls, ReadStatus, STATUS_TYPES } from "./useBookShelves";
import { ShelfDialog } from "./ShelfDialog";
import styles from "./ShelfActions.module.css";

const STATUS_LABEL: Record<ReadStatus, string> = {
  "Want to Read": "Want to read",
  Reading: "Reading",
  Read: "Read",
};

const STATUS_ICON = { "Want to Read": Bookmark, Reading: BookOpen, Read: Check } as const;

export function ShelfActions({
  shelves,
  bookTitle,
  cover,
}: {
  shelves: BookShelvesControls;
  bookTitle: string;
  cover: string | null;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [bursts, setBursts] = useState(0);
  const active = shelves.readStatus ? STATUS_TYPES.indexOf(shelves.readStatus) : -1;
  const busy = shelves.loading;

  return (
    <div className={styles.actions} data-busy={busy || undefined}>
      <div
        className={styles.status}
        role="group"
        aria-label="Reading status"
        style={{ "--active": Math.max(active, 0) } as React.CSSProperties}
        data-has-active={active >= 0 || undefined}
      >
        <span className={styles.marker} aria-hidden />
        {STATUS_TYPES.map((type) => {
          const Icon = STATUS_ICON[type];
          const on = shelves.readStatus === type;
          return (
            <button
              key={type}
              type="button"
              className={styles.statusButton}
              aria-pressed={on}
              disabled={busy || shelves.isPending(type)}
              onClick={() => shelves.toggleType(type)}
              title={on ? `Take off ${STATUS_LABEL[type]}` : undefined}
            >
              <Icon aria-hidden />
              <span>{STATUS_LABEL[type]}</span>
            </button>
          );
        })}
      </div>

      <div className={styles.row}>
        <button
          type="button"
          className={styles.owned}
          aria-pressed={shelves.owned}
          disabled={busy || shelves.isPending("Owned")}
          onClick={() => shelves.toggleType("Owned")}
        >
          <span className={styles.ownedBox} aria-hidden>
            <svg viewBox="0 0 16 16">
              <path d="M3.5 8.5l3 3 6-7" />
            </svg>
          </span>
          {shelves.owned ? "Owned" : "I own this"}
        </button>

        <button
          type="button"
          className={styles.heart}
          aria-pressed={shelves.favorite}
          aria-label={shelves.favorite ? "Remove from favourites" : "Add to favourites"}
          title={shelves.favorite ? "In your favourites" : "Add to favourites"}
          disabled={busy || shelves.isPending("Favorites")}
          onClick={() => {
            if (!shelves.favorite && !shelves.signedOut) setBursts((n) => n + 1);
            shelves.toggleType("Favorites");
          }}
        >
          <Heart aria-hidden />
          {bursts > 0 && shelves.favorite && (
            <span key={bursts} className={styles.burst} aria-hidden>
              {Array.from({ length: 8 }, (_, i) => (
                <span key={i} style={{ "--a": `${i * 45}deg` } as React.CSSProperties} />
              ))}
            </span>
          )}
        </button>

        <button data-action="add"
          type="button"
          className={styles.add}
          onClick={() => {
            if (!shelves.needSignIn()) setDialogOpen(true);
          }}
        >
          <Plus aria-hidden />
          <span>Add to shelf</span>
        </button>
      </div>

      <p className={styles.notice} aria-live="polite">
        {shelves.signedOut ? (
          <span className={styles.hint}>
            <Library aria-hidden /> Sign in to keep this book on your shelves.
          </span>
        ) : shelves.failed ? (
          <span className={styles.hint} data-tone="error">
            Your shelves didn&apos;t load.{" "}
            <button type="button" className={styles.retry} onClick={shelves.retry}>
              Try again
            </button>
          </span>
        ) : shelves.notice ? (
          <span key={shelves.notice.id} className={styles.toast} data-tone={shelves.notice.tone}>
            {shelves.notice.text}
          </span>
        ) : null}
      </p>

      <ShelfDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        shelves={shelves}
        bookTitle={bookTitle}
        cover={cover}
      />
    </div>
  );
}

export default ShelfActions;
