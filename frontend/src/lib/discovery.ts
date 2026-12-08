/**
 * The Discover page's data: featured shelves and curated collections, both
 * from /api/discovery/featured-shelves/ (public, no sign-in needed).
 */
import { apiFetch } from "./api";
import type { components } from "./api-types";

export type FeaturedBook = components["schemas"]["FeaturedBook"];
export type FeaturedShelf = components["schemas"]["FeaturedShelf"];

/** Where a book links to: its book page, or the edition page for old data. */
export function bookHref(book: Pick<FeaturedBook, "book_id" | "isbn">): string | null {
  if (book.book_id) return `/book/${book.book_id}`;
  if (book.isbn) return `/edition/${book.isbn}`;
  return null;
}

export function authorLine(book: Pick<FeaturedBook, "authors">): string {
  const names = (book.authors ?? []).map((a) => a.name);
  if (names.length === 0) return "Unknown author";
  return names.length > 2 ? `${names.slice(0, 2).join(", ")} and others` : names.join(" and ");
}

/** "4.0" -> "4.0", null/"0.00" -> null */
export function ratingLabel(rating: string | null | undefined): string | null {
  const value = rating == null ? NaN : Number(rating);
  return Number.isFinite(value) && value > 0 ? value.toFixed(1) : null;
}

export async function fetchFeaturedShelves(signal?: AbortSignal): Promise<FeaturedShelf[]> {
  const response = await apiFetch("/api/discovery/featured-shelves/", { signal });
  if (!response.ok) throw new Error(`Featured shelves failed (${response.status})`);
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}
