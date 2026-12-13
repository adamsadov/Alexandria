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
 * Owners change the book from here, or end it early. Either way the old book
 * moves to the shelf, everyone's page goes back to 0, and if there's a live
 * schedule the owner says whether it's deleted or kept (for the new book, or
 * as a record when ending early).
 */
import { useEffect, useState } from "react";
import { ArrowRightLeft, BookOpen, Flag, Sparkles } from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { BookPeek } from "@/components/books/BookPeek";
import { ShelfBook } from "@/components/books/ShelfBook";
import { useBookPeek } from "@/components/books/useBookPeek";
import { BookSearch } from "@/components/search/BookSearch";
import { fromClubBook, joinAuthors } from "@/lib/books";
import type { BookResult } from "@/lib/search";
import type { ClubDetail } from "@/lib/clubs";
import { dayLabel, endClubBook, fetchHistory, setClubBook, type HistoryEntry, type ScheduleChoice } from "@/lib/clubRoom";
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
  const [mode, setMode] = useState<"idle" | "change" | "end">("idle");
  const [pick, setPick] = useState<BookResult | null>(null);
  const [choice, setChoice] = useState<ScheduleChoice | null>(null);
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

  const schedule = club.reading_schedules;
  // With a live schedule the owner has to say what happens to it
  const needsChoice = !!schedule && !!book;

  function reset(next: typeof mode = "idle") {
    setMode(next);
    setPick(null);
    setChoice(null);
    setError(null);
  }

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await onChanged();
      reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work.");
    } finally {
      setBusy(false);
    }
  }

  const scheduleChoice = (ending: boolean) =>
    needsChoice && schedule ? (
      <fieldset className={styles.choice}>
        <legend>
          The schedule ({dayLabel(schedule.start_date)} – {dayLabel(schedule.end_date)}
          {schedule.milestones?.length ? `, ${schedule.milestones.length} stops` : ""})
        </legend>
        <label>
          <input type="radio" name="schedule-choice" checked={choice === "keep"} onChange={() => setChoice("keep")} />
          <span>
            {ending ? "Keep it as a record" : "Keep its dates and stops"}
            <small>{ending ? "It's closed off today." : `They carry over to ${pick ? pick.title : "the new book"}.`}</small>
          </span>
        </label>
        <label>
          <input type="radio" name="schedule-choice" checked={choice === "delete"} onChange={() => setChoice("delete")} />
          <span>
            Delete it
            <small>The dates and every stop go.</small>
          </span>
        </label>
      </fieldset>
    ) : null;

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
            {mode === "change" ? (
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
                    <em>{book.title}</em> moves to the finished shelf. Everyone&apos;s page goes back to 0 and the club
                    starts <em>{pick.title}</em>.
                  </p>
                )}
                {pick && scheduleChoice(false)}
                {error && (
                  <p className={styles.error} role="alert">
                    {error}
                  </p>
                )}
                <div className={styles.changeActions}>
                  <button type="button" className={styles.secondary} onClick={() => reset()} disabled={busy}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className={styles.primary}
                    onClick={() => pick && run(() => setClubBook(club.id, pick.book_id, choice ?? "keep"))}
                    disabled={!pick || busy || (needsChoice && !choice)}
                  >
                    {busy ? "Changing" : book ? "Start this book" : "Choose this book"}
                  </button>
                </div>
              </div>
            ) : mode === "end" && book ? (
              <div className={styles.endBox} role="alert">
                <p className={styles.endText}>
                  End <em>{book.title}</em> early? It goes on the finished shelf marked as ended early, everyone&apos;s
                  page goes back to 0, and the club goes back to choosing its next book.
                </p>
                {scheduleChoice(true)}
                {error && (
                  <p className={styles.error} role="alert">
                    {error}
                  </p>
                )}
                <div className={styles.changeActions}>
                  <button type="button" className={styles.secondary} onClick={() => reset()} disabled={busy}>
                    Keep reading
                  </button>
                  <button
                    type="button"
                    className={styles.danger}
                    onClick={() => run(() => endClubBook(club.id, choice ?? "keep"))}
                    disabled={busy || (needsChoice && !choice)}
                  >
                    {busy ? "Ending it" : "End it early"}
                  </button>
                </div>
              </div>
            ) : (
              <div className={styles.ownerTools}>
                <button type="button" className={styles.changeButton} onClick={() => reset("change")}>
                  <ArrowRightLeft aria-hidden />
                  {book ? "Change the book" : "Choose a book"}
                </button>
                {book && (
                  <button type="button" className={styles.endButton} onClick={() => reset("end")}>
                    <Flag aria-hidden />
                    End this book early
                  </button>
                )}
              </div>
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
                      {when && <span>{entry.ended_early ? "Ended early" : "Finished"} {when}</span>}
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
