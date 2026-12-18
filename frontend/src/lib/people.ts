/**
 * Other readers: finding them by name, and your friends.
 *
 *   GET /api/auth/users/search/?q=&limit=   readers by name (or a word in their bio), best first
 *   GET /api/auth/friends/                  your friends, by name
 *
 * Both answer with reader cards (accounts/people.py). Making friends comes
 * with friend requests (#74).
 */
import { apiFetch } from "./api";
import type { components } from "./api-types";

export type ReaderCard = components["schemas"]["ReaderCard"];

/** The search is rate-limited per reader; typing fast can hit it */
export class SlowDownError extends Error {}

const searched = new Map<string, ReaderCard[]>();

/** Results already fetched for this query (so going back a letter is instant) */
export function knownSearch(query: string): ReaderCard[] | undefined {
  return searched.get(query.trim().toLowerCase());
}

export async function searchReaders(query: string, signal?: AbortSignal): Promise<ReaderCard[]> {
  const q = query.trim();
  const resp = await apiFetch(`/api/auth/users/search/?${new URLSearchParams({ q, limit: "20" })}`, { signal });
  if (resp.status === 429) throw new SlowDownError("Too many searches at once.");
  if (!resp.ok) throw new Error("Couldn't search for readers.");
  const results = (await resp.json()) as ReaderCard[];
  searched.set(q.toLowerCase(), results);
  return results;
}

export async function fetchFriends(signal?: AbortSignal): Promise<ReaderCard[]> {
  const resp = await apiFetch("/api/auth/friends/", { signal });
  if (!resp.ok) throw new Error("Couldn't load your friends.");
  return (await resp.json()) as ReaderCard[];
}

