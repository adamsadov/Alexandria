/**
 * Reading journals: one per book, each a notebook of dated entries that can
 * cite the page you were on.
 *
 *   GET    /api/journals/my_journals/     your journals, with the book (cover, authors, length)
 *          ?user_id=<id>                  another reader's public journals
 *   POST   /api/journals/                 {book: "<book_id>", is_private, color}   start one
 *   GET    /api/journals/<id>/            a journal (yours, or someone's public one)
 *   PATCH  /api/journals/<id>/            {is_private} or {color}
 *   DELETE /api/journals/<id>/
 *   GET    /api/journals/<id>/entries/    its entries (others see only the public ones)
 *   POST   /api/journal-entries/          {journal, title, content, page_num}   (as private as its journal)
 *   PATCH  /api/journal-entries/<id>/
 *   DELETE /api/journal-entries/<id>/
 */
import { apiFetch } from "./api";
import type { components } from "./api-types";
import { SignedOutError } from "./shelves";

export type JournalSummary = components["schemas"]["JournalList"];
export type Journal = Omit<components["schemas"]["Journal"], "entries">;
export type JournalBook = components["schemas"]["JournalBook"];
export type JournalEntry = components["schemas"]["JournalEntry"];
export type EntryDraft = { title: string; content: string; page_num: number | null };
export type JournalColor = components["schemas"]["JournalColor"];

/** The cloths a notebook can be bound in, house green first (library.models.JournalColor) */
export const JOURNAL_COLORS: { id: JournalColor; label: string }[] = [
  { id: "green", label: "Alexandria green" },
  { id: "rose", label: "Rose" },
  { id: "lavender", label: "Lavender" },
  { id: "sky", label: "Sky" },
  { id: "mint", label: "Mint" },
  { id: "butter", label: "Butter" },
  { id: "peach", label: "Peach" },
];

export { SignedOutError };
/** The journal doesn't exist, or it's someone else's private one */
export class JournalNotFoundError extends Error {}

/** The first readable message in a DRF error body */
async function problem(response: Response, fallback: string): Promise<string> {
  const data = await response.json().catch(() => null);
  if (!data) return fallback;
  if (typeof data === "string") return data;
  if (Array.isArray(data)) return typeof data[0] === "string" ? data[0] : fallback;
  if (typeof data.detail === "string") return data.detail;
  const first = Object.values(data).flat()[0];
  return typeof first === "string" ? first : fallback;
}

function list<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  const results = (data as { results?: T[] } | null)?.results;
  return results ?? [];
}

export async function fetchMyJournals(signal?: AbortSignal, userId?: number | string): Promise<JournalSummary[]> {
  const url = userId ? `/api/journals/my_journals/?user_id=${encodeURIComponent(userId)}` : "/api/journals/my_journals/";
  const response = await apiFetch(url, { signal, cache: "no-store" });
  if (response.status === 401 || response.status === 403) throw new SignedOutError();
  if (!response.ok) throw new Error(`Couldn't load your journals (${response.status})`);
  return list<JournalSummary>(await response.json());
}

export async function fetchJournal(id: string, signal?: AbortSignal): Promise<Journal> {
  const response = await apiFetch(`/api/journals/${id}/`, { signal, cache: "no-store" });
  if (response.status === 401) throw new SignedOutError();
  if (response.status === 403 || response.status === 404) throw new JournalNotFoundError();
  if (!response.ok) throw new Error(`Couldn't open the journal (${response.status})`);
  // The entries come from their own (sortable) endpoint
  const journal: Record<string, unknown> = await response.json();
  delete journal.entries;
  return journal as unknown as Journal;
}

export async function fetchEntries(journalId: number | string, signal?: AbortSignal): Promise<JournalEntry[]> {
  const response = await apiFetch(`/api/journals/${journalId}/entries/?sort_by=created_on&order=asc`, {
    signal,
    cache: "no-store",
  });
  if (response.status === 401) throw new SignedOutError();
  if (response.status === 403 || response.status === 404) throw new JournalNotFoundError();
  if (!response.ok) throw new Error(`Couldn't load the entries (${response.status})`);
  return list<JournalEntry>(await response.json());
}

/** Start a journal for a book (by its Open Library id) */
export async function createJournal(bookId: string, isPrivate: boolean, color: JournalColor = "green"): Promise<Journal> {
  const response = await apiFetch("/api/journals/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ book: bookId, is_private: isPrivate, color }),
  });
  if (!response.ok) throw new Error(await problem(response, "Couldn't start the journal. Try again."));
  return response.json();
}

export async function setJournalPrivate(id: number, isPrivate: boolean): Promise<void> {
  const response = await apiFetch(`/api/journals/${id}/`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ is_private: isPrivate }),
  });
  if (!response.ok) throw new Error(await problem(response, "Couldn't change who can read it."));
}

export async function setJournalColor(id: number, color: JournalColor): Promise<void> {
  const response = await apiFetch(`/api/journals/${id}/`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ color }),
  });
  if (!response.ok) throw new Error(await problem(response, "Couldn't rebind it in that colour."));
}

export async function deleteJournal(id: number): Promise<void> {
  const response = await apiFetch(`/api/journals/${id}/`, { method: "DELETE" });
  if (!response.ok) throw new Error(await problem(response, "Couldn't throw the journal away. Try again."));
}

export async function createEntry(journalId: number, draft: EntryDraft): Promise<JournalEntry> {
  const response = await apiFetch("/api/journal-entries/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ journal: journalId, ...draft }),
  });
  if (!response.ok) throw new Error(await problem(response, "Couldn't save the entry. Try again."));
  return response.json();
}

export async function updateEntry(id: number, draft: Partial<EntryDraft>): Promise<JournalEntry> {
  const response = await apiFetch(`/api/journal-entries/${id}/`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(draft),
  });
  if (!response.ok) throw new Error(await problem(response, "Couldn't save the entry. Try again."));
  return response.json();
}

export async function deleteEntry(id: number): Promise<void> {
  const response = await apiFetch(`/api/journal-entries/${id}/`, { method: "DELETE" });
  if (!response.ok) throw new Error(await problem(response, "Couldn't tear out the entry. Try again."));
}

/** Entries as the notebook's index tabs run: by the page they cite, then when they were written */
export function inBookOrder(entries: JournalEntry[]): JournalEntry[] {
  return [...entries].sort((a, b) => {
    const pa = a.page_num ?? Number.POSITIVE_INFINITY;
    const pb = b.page_num ?? Number.POSITIVE_INFINITY;
    return pa - pb || a.created_on.localeCompare(b.created_on);
  });
}

/** "3 Dec" this year, "3 Dec 2024" otherwise */
export function writtenOn(iso: string, withWeekday = false): string {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("en-GB", {
    weekday: withWeekday ? "long" : undefined,
    day: "numeric",
    month: withWeekday ? "long" : "short",
    year: sameYear ? undefined : "numeric",
  });
}

/** "today", "yesterday", "4 days ago", "3 weeks ago", then the date */
export function sinceWritten(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 7) return `${days} days ago`;
  if (days < 35) return `${Math.round(days / 7)} week${Math.round(days / 7) === 1 ? "" : "s"} ago`;
  return `on ${writtenOn(iso)}`;
}
