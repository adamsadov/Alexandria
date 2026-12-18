/**
 * Your page in a book. One endpoint for every place you can set it (the club
 * page, the book page, your profile's reading stand and your shelves); saving
 * sets your own page and your page in every club of yours reading the book.
 *
 *   GET   /api/progress/<book_id>/
 *   PATCH /api/progress/<book_id>/  {"page": 120}
 */
import { apiFetch } from "./api";
import type { components } from "./api-types";

export type ReadingPage = components["schemas"]["ReadingPage"];

/** The highest page the server keeps */
export const MAX_PAGE = 20000;

const url = (bookId: string) => `/api/progress/${encodeURIComponent(bookId)}/`;

/** Pages fetched this visit, so a shelf's popover opens with the page already there */
const known = new Map<string, ReadingPage>();

export function knownReadingPage(bookId: string): ReadingPage | undefined {
  return known.get(bookId);
}

export async function fetchReadingPage(bookId: string, signal?: AbortSignal): Promise<ReadingPage> {
  const response = await apiFetch(url(bookId), { signal });
  if (!response.ok) throw new Error(`Couldn't find your page (${response.status})`);
  const data = (await response.json()) as ReadingPage;
  known.set(bookId, data);
  return data;
}

export async function saveReadingPage(bookId: string, page: number): Promise<ReadingPage> {
  const response = await apiFetch(url(bookId), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ page }),
  });
  if (!response.ok) throw new Error("Couldn't save your page.");
  const data = (await response.json()) as ReadingPage;
  known.set(bookId, data);
  return data;
}

/** 0–100, or null when the book's length is unknown */
export function percentOf(page: number, total: number | null | undefined): number | null {
  if (!total) return null;
  return Math.min(100, Math.round((Math.max(page, 0) / total) * 100));
}
