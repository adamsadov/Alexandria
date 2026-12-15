/**
 * The reader's own shelves (/shelves): load them with their books, make,
 * change or remove the ones they made themselves, and put books on any shelf
 * or take them off (the book page's shelf buttons use the same two calls).
 *
 * Shelves come in two kinds. Alexandria keeps the reading-status and
 * collection shelves (Reading, Read, Owned…) for every reader; they can't be
 * renamed or deleted. "Custom" shelves are the reader's own.
 */
import { apiFetch } from "./api";
import type { components } from "./api-types";
import { joinAuthors, type ShelfBookData } from "./books";

export type Shelf = components["schemas"]["Shelf"];
type ShelfEntry = components["schemas"]["ShelfEdition"];

/** A book on a shelf: what the cover needs, plus what adding and removing need */
export type ShelfItem = ShelfBookData & { editionId: number; bookId: string | null };

export type ShelfWithBooks = Shelf & { books: ShelfItem[] };

/** Reading status: a book is on at most one of these (the server moves it) */
export const STATUS_TYPES = ["Want to Read", "Reading", "Read"] as const;
export type ReadStatus = (typeof STATUS_TYPES)[number];
export const isStatusType = (type: string): type is ReadStatus =>
  (STATUS_TYPES as readonly string[]).includes(type);

/** The order Alexandria's own shelves stand in */
const KEPT_ORDER = ["Reading", "Want to Read", "Read", "Favorites", "Owned", "Available", "Lent Out"];

/** One line under each of Alexandria's shelves */
export const KEPT_NOTES: Record<string, string> = {
  Reading: "On the nightstand",
  "Want to Read": "Next in line",
  Read: "Finished, and remembered",
  Favorites: "The ones you'd save from a fire",
  Owned: "On your own shelves at home",
  Available: "Yours to lend",
  "Lent Out": "Somewhere out in the world",
};

export const isOwnShelf = (shelf: Shelf) => shelf.shelf_type === "Custom";

export class SignedOutError extends Error {}

function fromEntry(entry: ShelfEntry): ShelfItem {
  const href = entry.isbn ? `/edition/${entry.isbn}` : entry.book_id ? `/book/${entry.book_id}` : null;
  return {
    key: `shelf-entry-${entry.id}`,
    title: entry.edition_title,
    author: joinAuthors((entry.authors ?? []).map((a) => a.name)),
    cover: entry.cover_image ?? null,
    href,
    year: entry.year_published ?? entry.publication_year ?? null,
    rating: entry.average_rating,
    summary: entry.summary,
    genres: entry.genres ?? [],
    editionId: entry.edition_id,
    bookId: entry.book_id ?? null,
  };
}

async function fetchBooks(shelf: Shelf, signal?: AbortSignal): Promise<ShelfItem[]> {
  const response = await apiFetch(`/api/shelves/${shelf.id}/editions/`, { signal });
  if (!response.ok) throw new Error(`Shelf ${shelf.id} failed (${response.status})`);
  return ((await response.json()) as ShelfEntry[]).map(fromEntry);
}

/** There's no reader by that name */
export class ReaderNotFoundError extends Error {}

/**
 * All your shelves with their books: Alexandria's first, in a fixed order,
 * then yours, oldest first. With a username, that reader's public shelves.
 */
export async function fetchShelves(signal?: AbortSignal, username?: string): Promise<ShelfWithBooks[]> {
  const url = username ? `/api/shelves/?username=${encodeURIComponent(username)}` : "/api/shelves/";
  const response = await apiFetch(url, { signal });
  if (response.status === 401 || response.status === 403) throw new SignedOutError();
  if (response.status === 404) throw new ReaderNotFoundError();
  if (!response.ok) throw new Error(`Shelves failed (${response.status})`);
  const shelves = (await response.json()) as Shelf[];
  const withBooks = await Promise.all(
    shelves.map(async (shelf) => ({ ...shelf, books: await fetchBooks(shelf, signal) }))
  );
  return sortShelves(withBooks);
}

export function sortShelves<T extends Shelf>(shelves: T[]): T[] {
  const rank = (s: Shelf) => {
    const i = KEPT_ORDER.indexOf(s.shelf_type);
    return i === -1 ? KEPT_ORDER.length : i;
  };
  return [...shelves].sort(
    (a, b) => rank(a) - rank(b) || a.creation_date.localeCompare(b.creation_date) || a.id - b.id
  );
}

export type ShelfDraft = { name: string; shelf_desc: string; is_private: boolean };

/** The API's first error message, for showing in the form */
async function problem(response: Response, fallback: string): Promise<string> {
  const data = await response.json().catch(() => null);
  if (data && typeof data === "object") {
    const first = Object.values(data as Record<string, unknown>)[0];
    if (Array.isArray(first) && typeof first[0] === "string") return first[0];
    if (typeof first === "string") return first;
  }
  return fallback;
}

export async function createShelf(draft: ShelfDraft): Promise<Shelf> {
  const response = await apiFetch("/api/shelves/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...draft, shelf_type: "Custom" }),
  });
  if (!response.ok) throw new Error(await problem(response, "Couldn't make that shelf. Try again."));
  return (await response.json()) as Shelf;
}

export async function updateShelf(id: number, draft: ShelfDraft): Promise<Shelf> {
  const response = await apiFetch(`/api/shelves/${id}/`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(draft),
  });
  if (!response.ok) throw new Error(await problem(response, "Couldn't save your changes. Try again."));
  return (await response.json()) as Shelf;
}

export async function deleteShelf(id: number): Promise<void> {
  const response = await apiFetch(`/api/shelves/${id}/`, { method: "DELETE" });
  if (!response.ok) throw new Error(await problem(response, "Couldn't take that shelf down. Try again."));
}

/**
 * Put a book on a shelf: a particular edition, or a book from search (its
 * default edition goes on). Throws the API's message, e.g. when the book is
 * already there.
 */
/** The shelf was taken down or replaced since this page loaded */
const GONE = "This shelf isn't there any more. Refresh the page to see your shelves as they are now.";

export async function addToShelf(shelfId: number, what: { edition_id: number } | { book: number }): Promise<ShelfItem> {
  const response = await apiFetch(`/api/shelves/${shelfId}/add_edition/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(what),
  });
  if (response.status === 404) throw new Error(GONE);
  if (!response.ok) throw new Error(await problem(response, "Couldn't add that book. Try again."));
  return fromEntry((await response.json()) as ShelfEntry);
}

/** Take an edition off a shelf. Already gone counts as done. */
export async function removeFromShelf(shelfId: number, editionId: number): Promise<void> {
  const response = await apiFetch(`/api/shelves/${shelfId}/remove_edition/?edition_id=${editionId}`, {
    method: "DELETE",
  });
  if (!response.ok && response.status !== 404) {
    throw new Error(await problem(response, "Couldn't take that book off. Try again."));
  }
}
