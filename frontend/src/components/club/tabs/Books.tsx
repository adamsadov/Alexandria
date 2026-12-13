"use client";

/**
 * The club's books: what it's reading now, lit up on its own stand, then
 * everything it has finished, on a shelf of covers that tip toward you on
 * hover (ShelfBook + the "about this book" card).
 *
 *   ┌ ✦ Now reading ✦ ───────────────────────────────────────────┐
 *   │  [cover, glowing]  Dune                                    │
 *   │                    Frank Herbert · 1965                    │
 *   │                    summary…           [Change the book]    │
 *   └────────────────────────────────────────────────────────────┘
 *   Finished together · 4
 *   [cover] [cover] [cover] [cover]
 *    Dec 26  Nov 26  …
 *
 * Owners change the book from here; the one it replaces moves to the shelf.
 */
import { useEffect, useState } from "react";
import { ArrowRightLeft, BookOpen, Sparkles } from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { BookPeek } from "@/components/books/BookPeek";
import { ShelfBook } from "@/components/books/ShelfBook";
import { useBookPeek } from "@/components/books/useBookPeek";
import { BookSearch } from "@/components/search/BookSearch";
import { fromClubBook, joinAuthors } from "@/lib/books";
import type { BookResult } from "@/lib/search";
import type { ClubDetail } from "@/lib/clubs";
import { fetchHistory, setClubBook, type HistoryEntry } from "@/lib/clubRoom";
import { BooksSkeleton } from "./TabSkeletons";
import styles from "./Books.module.css";

function finishedLabel(date: string | null | undefined) {
  if (!date) return null;
  const d = new Date(`${date}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

export function BooksTab({ club, isOwner, onChanged }: { club: ClubDetail; isOwner: boolean; onChanged: () => Promise<void> }) {
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const [pick, setPick] = useState<BookResult | null>(null);
  const [busy, setBusy] = useState(false);
  const peek = useBookPeek();
  const book = club.book_details;

  useEffect(() => {
    const controller = new AbortController();
    fetchHistory(club.id, controller.signal)
      .then(setHistory)
      .catch((err) => !controller.signal.aborted && setError(err.message));
    return () => controller.abort();
  }, [club.id, club.book]);

  async function confirmChange() {
    if (!pick) return;
    setBusy(true);
    setError(null);
    try {
      await setClubBook(club.id, pick.book_id);
      await onChanged();
      setChanging(false);
      setPick(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't change the book.");
    } finally {
      setBusy(false);
    }
  }

  if (!history && !error) return <BooksSkeleton />;
  const authors = book?.authors?.length ? joinAuthors(book.authors) : null;
  const finished = (history ?? []).filter((h) => h.book !== club.book);

  return (
    <div className={styles.books}>
      <section className={styles.now} data-empty={!book || undefined} aria-labelledby="now-reading">
        <p className={styles.kicker} id="now-reading">
          <Sparkles aria-hidden />
          Now reading
        </p>
        {book ? (
          <div className={styles.nowInner}>
            <a href={`/book/${book.book_id}`} className={styles.nowCover} aria-label={`Open ${book.title}`}>
              <span className={styles.halo} aria-hidden />
              <BookCover src={book.cover_url} title={book.title} author={authors ?? undefined} priority>
                <span className={styles.ribbon} aria-hidden />
              </BookCover>
            </a>
            <div className={styles.nowText}>
              <h2 className={styles.nowTitle}>
                <a href={`/book/${book.book_id}`}>{book.title}</a>
              </h2>
              <p className={styles.nowBy}>
                {authors}
                {book.year_published ? ` · ${book.year_published}` : ""}
                {book.page_count ? ` · ${book.page_count} pages` : ""}
              </p>
              {book.summary && <p className={styles.summary}>{book.summary}</p>}
            </div>
          </div>
        ) : (
          <div className={styles.nowInner}>
            <span className={styles.emptyCover} aria-hidden>
              <BookOpen />
            </span>
            <div className={styles.nowText}>
              <h2 className={styles.nowTitle}>The lectern is empty</h2>
              <p className={styles.nowBy}>
                {isOwner ? "Choose the club's first book below." : "The owners haven't picked a book yet."}
              </p>
            </div>
          </div>
        )}

        {isOwner && (
          <div className={styles.change}>
            {changing ? (
              <div className={styles.changeForm}>
                <BookSearch
                  mode="pick"
                  label={book ? "The next book" : "The club's book"}
                  showLabel
                  placeholder="Search the catalogue"
                  selected={pick}
                  onSelect={setPick}
                  onClear={() => setPick(null)}
                  disabled={busy}
                  limit={6}
                />
                {pick && book && (
                  <p className={styles.changeNote}>
                    <em>{book.title}</em> moves to the finished shelf, and everyone starts <em>{pick.title}</em>.
                  </p>
                )}
                {error && (
                  <p className={styles.error} role="alert">
                    {error}
                  </p>
                )}
                <div className={styles.changeActions}>
                  <button
                    type="button"
                    className={styles.secondary}
                    onClick={() => {
                      setChanging(false);
                      setPick(null);
                    }}
                    disabled={busy}
                  >
                    Cancel
                  </button>
                  <button type="button" className={styles.primary} onClick={confirmChange} disabled={!pick || busy}>
                    {busy ? "Changing" : book ? "Start this book" : "Choose this book"}
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className={styles.changeButton} onClick={() => setChanging(true)}>
                <ArrowRightLeft aria-hidden />
                {book ? "Change the book" : "Choose a book"}
              </button>
            )}
          </div>
        )}
      </section>

      <section className={styles.shelf} aria-labelledby="finished-heading">
        <div className={styles.shelfHead}>
          <h2 id="finished-heading" className={styles.heading}>
            Finished together
          </h2>
          {finished.length > 0 && <span className={styles.count}>{finished.length}</span>}
        </div>
        {finished.length ? (
          <ol className={styles.grid}>
            {finished.map((entry, i) => {
              const data = fromClubBook(entry.book_details, `history-${entry.id}`);
              const when = finishedLabel(entry.end_date);
              return (
                <li key={entry.id} style={{ "--i": Math.min(i, 10) } as React.CSSProperties}>
                  <ShelfBook book={data} peek={peek} />
                  {(when || entry.club_rating) && (
                    <p className={styles.when}>
                      {when && <span>Finished {when}</span>}
                      {entry.club_rating && Number(entry.club_rating) > 0 && (
                        <span className={styles.rating}>★ {Number(entry.club_rating).toFixed(1)}</span>
                      )}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className={styles.quiet}>
            No finished books yet. When the club moves on to its next book, this one takes its place on the shelf.
          </p>
        )}
      </section>
      <BookPeek target={peek.target} id={peek.id} />
    </div>
  );
}
