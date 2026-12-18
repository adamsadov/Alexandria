/**
 * Alexandria's voice: the small lines that make the app sound like a library
 * with scholars in it, rather than a database. Keep the plain facts (what was
 * searched, how many were found) next to these lines; the voice is the
 * flourish, never the only place the information lives.
 *
 * Lines are picked from a pool with a seed (usually the query), so the same
 * search always reads the same way and the line doesn't change on re-render.
 */

/** Pick one line from a pool, the same one every time for the same seed. */
export function lineFor(pool: readonly string[], seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return pool[Math.abs(hash) % pool.length];
}

export const voice = {
  /** Above a page of search results */
  searchFound: [
    "One of our scholars fetched the following",
    "Recovered from the ashes of Alexandria",
    "Brought up from the stacks, still dusty",
    "Our librarians unrolled these for you",
    "Found on the shelves of the Great Library",
  ],
  /** While a search is running */
  searchLooking: [
    "A scholar is searching the stacks",
    "Our librarians are climbing the ladders",
    "Unrolling the scrolls",
  ],
  /** When a search finds nothing */
  searchEmpty: [
    "Lost to the fire, it seems",
    "Not a scroll on the shelves",
    "The scholars came back empty-handed",
  ],
  /** When a search for a reader finds no one */
  readersEmpty: [
    "No one by that name has signed the register",
    "The reading room has no one by that name",
    "Not a reader by that name in the stacks",
  ],
} as const;
