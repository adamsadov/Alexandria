/**
 * The author page's data: /api/authors/<author_id>/ shaped for the page, plus
 * a few things worked out from the author's books.
 */
import { apiFetch } from "./api";
import type { components } from "./api-types";
import { ShelfBookData } from "./books";

type ApiAuthor = components["schemas"]["AuthorPage"];
type ApiAuthorBook = components["schemas"]["AuthorBook"];

export type AuthorBook = ShelfBookData & {
  id: string;
  yearValue: number | null;
  ratingValue: number | null;
};

export type AuthorPageData = {
  id: string;
  name: string;
  biography: string;
  image: string | null;
  books: AuthorBook[];
  /** earliest and latest year among the books, if any are dated */
  years: [number, number] | null;
  /** mean of the books' average ratings (rated books only) */
  averageRating: number | null;
  /** the genres they write in most, most common first */
  genres: string[];
  /** the best-rated book, as somewhere to begin (only when there's a choice) */
  startHere: AuthorBook | null;
};

export class AuthorNotFoundError extends Error {}

export async function fetchAuthorPage(id: string, signal?: AbortSignal): Promise<AuthorPageData> {
  const r = await apiFetch(`/api/authors/${encodeURIComponent(id)}/`, { signal });
  if (r.status === 404) throw new AuthorNotFoundError(id);
  if (!r.ok) throw new Error(`Author request failed (${r.status})`);
  return fromAuthorApi((await r.json()) as ApiAuthor);
}

/** Usable portrait URL (Open Library sends placeholder images for some authors) */
export function portraitUrl(url: string | null | undefined): string | null {
  if (!url || url.includes("placeholder.com")) return null;
  return url;
}

/** "Ursula K. Le Guin" -> "UL" */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter((w) => /^[\p{L}]/u.test(w));
  if (!words.length) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}

export function fromAuthorApi(api: ApiAuthor): AuthorPageData {
  const books = (api.books ?? []).map((b) => toBook(b, api.name));

  const dated = books.map((b) => b.yearValue).filter((y): y is number => y != null);
  const rated = books.map((b) => b.ratingValue).filter((r): r is number => r != null);

  const genreCounts = new Map<string, number>();
  for (const b of books) for (const g of b.genres ?? []) genreCounts.set(g, (genreCounts.get(g) ?? 0) + 1);
  const genres = [...genreCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .map(([g]) => g);

  const startHere =
    books.length > 1
      ? [...books]
          .filter((b) => b.ratingValue != null)
          .sort((a, b) => b.ratingValue! - a.ratingValue! || (a.yearValue ?? 9999) - (b.yearValue ?? 9999))[0] ?? null
      : null;

  return {
    id: api.author_id,
    name: api.name,
    biography: (api.biography ?? "").trim(),
    image: portraitUrl(api.author_image),
    books,
    years: dated.length ? [Math.min(...dated), Math.max(...dated)] : null,
    averageRating: rated.length ? rated.reduce((s, r) => s + r, 0) / rated.length : null,
    genres,
    startHere,
  };
}

function toBook(b: ApiAuthorBook, authorName: string): AuthorBook {
  const rating = b.average_rating == null ? NaN : Number(b.average_rating);
  return {
    key: `author-book-${b.id}`,
    id: b.id,
    title: b.title,
    author: authorName,
    cover: b.cover_image,
    href: `/book/${b.id}`,
    year: b.year_published,
    rating: b.average_rating,
    summary: b.summary,
    genres: b.genres ?? [],
    yearValue: b.year_published ?? null,
    ratingValue: Number.isFinite(rating) && rating > 0 ? rating : null,
  };
}
