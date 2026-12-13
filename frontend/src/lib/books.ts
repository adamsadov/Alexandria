/**
 * One shape for a book on screen, whichever API it came from. The shared book
 * components (components/books: ShelfBook, BookPeek) take this, so Discover,
 * search and later pages can all show the same hoverable book.
 */
import type { FeaturedBook } from "./discovery";
import type { BookResult } from "./search";

export type ShelfBookData = {
  /** Unique within a list (used for React keys and the hover card) */
  key: string;
  title: string;
  /** Ready to print: "Ursula K. Le Guin", "A and B", "A, B and others" */
  author: string;
  cover: string | null;
  /** Where the book links to; null when there's no page for it */
  href: string | null;
  year?: number | null;
  /** Average rating as the API sends it ("4.20"); see ratingLabel */
  rating?: string | null;
  summary?: string | null;
  genres?: string[];
};

/** ["A", "B", "C"] -> "A, B and others" */
export function joinAuthors(names: string[]): string {
  const clean = names.filter(Boolean);
  if (clean.length === 0) return "Unknown author";
  return clean.length > 2 ? `${clean.slice(0, 2).join(", ")} and others` : clean.join(" and ");
}

/** "4.0" -> "4.0", null/"0.00" -> null */
export function ratingLabel(rating: string | null | undefined): string | null {
  const value = rating == null ? NaN : Number(rating);
  return Number.isFinite(value) && value > 0 ? value.toFixed(1) : null;
}

/** A book from a Discover shelf or collection */
export function fromFeatured(book: FeaturedBook): ShelfBookData {
  const href = book.book_id ? `/book/${book.book_id}` : book.isbn ? `/edition/${book.isbn}` : null;
  return {
    key: `featured-${book.id}`,
    title: book.title,
    author: joinAuthors((book.authors ?? []).map((a) => a.name)),
    cover: book.cover_image,
    href,
    year: book.year_published,
    rating: book.average_rating,
    summary: book.summary,
    genres: book.genres ?? [],
  };
}

/** A book from catalog search (/api/search/) */
export function fromSearch(book: BookResult): ShelfBookData {
  return {
    key: `search-${book.id ?? book.book_id}`,
    title: book.title,
    author: joinAuthors(book.authors ?? []),
    cover: book.cover_image,
    href: book.book_id ? `/book/${book.book_id}` : null,
    year: book.year_published,
    summary: book.summary,
    genres: book.genres ?? [],
  };
}

/** A book as the club pages get it (the club's book, its history and schedules) */
export function fromClubBook(
  book: { id: number; book_id: string; title: string; authors: string[]; cover_url: string | null; summary?: string | null; year_published?: number | null },
  key = `club-${book.id}`
): ShelfBookData {
  return {
    key,
    title: book.title,
    author: joinAuthors(book.authors ?? []),
    cover: book.cover_url,
    href: book.book_id ? `/book/${book.book_id}` : null,
    year: book.year_published ?? null,
    summary: book.summary,
  };
}
