"use client";

/**
 * Your page in this book, on the book page (not on edition pages). Shown when
 * the book is on your Reading shelf or a club of yours is reading it: the same
 * card as the club page's, mentioning the club only if you're reading it in
 * one. On the last page it offers to move the book to your Read shelf.
 *
 *   GET / PATCH /api/progress/<book_id>/
 */
import { useEffect, useState } from "react";
import { PageProgress } from "@/components/books/PageProgress";
import { fetchReadingPage, type ReadingPage } from "@/lib/readingPage";
import { useSession } from "@/lib/session";
import type { BookShelvesControls } from "./useBookShelves";
import styles from "./YourPage.module.css";

export function YourPage({ bookId, shelves }: { bookId: string; shelves: BookShelvesControls }) {
  const { isLoaded, isAuthenticated } = useSession();
  const [reading, setReading] = useState<ReadingPage | null>(null);

  useEffect(() => {
    if (!isLoaded || !isAuthenticated) return;
    const controller = new AbortController();
    fetchReadingPage(bookId, controller.signal)
      .then(setReading)
      .catch(() => {});
    return () => controller.abort();
  }, [isLoaded, isAuthenticated, bookId]);

  const onShelf = shelves.readStatus === "Reading";
  if (!reading || (!onShelf && reading.clubs.length === 0)) return null;

  return (
    <section className={styles.card} aria-labelledby="your-page-heading">
      <h2 id="your-page-heading" className={styles.title}>
        Where you are
      </h2>
      <PageProgress
        bookId={bookId}
        page={reading.page}
        total={reading.total_pages}
        clubs={reading.clubs}
        onSaved={setReading}
        onFinish={shelves.readStatus !== "Read" ? () => shelves.toggleType("Read") : undefined}
      />
    </section>
  );
}

export default YourPage;
