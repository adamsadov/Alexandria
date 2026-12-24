/**
 * Book clubs: what the clubs pages read and send.
 *
 * The list (GET /api/bookclubs/clubs/) is every club you can see: public ones
 * and the private ones you belong to, each with the book it's reading.
 */
import { apiFetch, mediaUrl } from "./api";
import type { components } from "./api-types";
import { appendCrop, type CropBox } from "./pictures";
import { SignedOutError } from "./shelves";

export type ClubSummary = components["schemas"]["BookClubList"];
export type ClubDetail = components["schemas"]["BookClubDetail"];
export type ClubBook = components["schemas"]["ClubBook"];

export { SignedOutError };
/** The club doesn't exist, or it's private and you're not in it */
export class ClubNotFoundError extends Error {}

export async function fetchClubs(signal?: AbortSignal): Promise<ClubSummary[]> {
  const response = await apiFetch("/api/bookclubs/clubs/", { signal });
  if (response.status === 401 || response.status === 403) throw new SignedOutError();
  if (!response.ok) throw new Error(`Couldn't load clubs (${response.status})`);
  const data = await response.json();
  return Array.isArray(data) ? data : (data.results ?? []);
}

/**
 * Clubs you can see (public ones, and private ones you're in) by name,
 * description, or the book they're reading: title or author. Best match first.
 */
export async function searchClubs(q: string, signal?: AbortSignal): Promise<ClubSummary[]> {
  const response = await apiFetch(`/api/bookclubs/clubs/search/?q=${encodeURIComponent(q)}`, { signal });
  if (response.status === 401 || response.status === 403) throw new SignedOutError();
  if (!response.ok) throw new Error(`Couldn't search the clubs (${response.status})`);
  return response.json();
}

export async function fetchClub(id: string, signal?: AbortSignal): Promise<ClubDetail> {
  const response = await apiFetch(`/api/bookclubs/clubs/${id}/`, { signal, cache: "no-store" });
  if (response.status === 401) throw new SignedOutError();
  if (response.status === 403 || response.status === 404) throw new ClubNotFoundError();
  if (!response.ok) throw new Error(`Couldn't load the club (${response.status})`);
  return response.json();
}

/** Join, or leave. Leaving as the last member closes the club: `closed` says so. */
export async function setMembership(id: number | string, join: boolean): Promise<{ closed: boolean }> {
  const response = await apiFetch(`/api/bookclubs/clubs/${id}/${join ? "join" : "leave"}/`, { method: "POST" });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.detail || data?.error || (join ? "Couldn't join the club." : "Couldn't leave the club."));
  }
  const data = await response.json().catch(() => ({}));
  return { closed: typeof data?.message === "string" && data.message.includes("deleted") };
}

/** Your mute on a club: when it ends by itself, or null for "until I unmute" */
export type ClubMute = components["schemas"]["Mute"];

/** Sent on window when you mute or unmute a club, so the club page and the bell agree */
export const CLUB_MUTE_CHANGED = "ax:club-mute-changed";

/** Stop a club's notifications for you ("week" or "forever"), or bring them back (null) */
export async function muteClub(id: number, until: "week" | "forever" | null): Promise<ClubMute | null> {
  const response = await apiFetch(
    `/api/bookclubs/clubs/${id}/mute/`,
    until
      ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ until }) }
      : { method: "DELETE" }
  );
  if (!response.ok) throw new Error(until ? "Couldn't mute the club." : "Couldn't unmute the club.");
  const { mute } = (await response.json()) as components["schemas"]["MuteState"];
  window.dispatchEvent(new Event(CLUB_MUTE_CHANGED));
  return mute;
}

export type ClubDraft = { name: string; club_desc: string; is_private: boolean; book: number | null };

/** Make a club (you become its first admin), then upload its picture if there is one */
export async function createClub(
  draft: ClubDraft,
  image: { file: File; crop: CropBox } | null
): Promise<{ id: number; imageFailed: boolean }> {
  const response = await apiFetch("/api/bookclubs/clubs/create/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(draft),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const first = data && typeof data === "object" ? Object.values(data).flat()[0] : null;
    throw new Error(typeof first === "string" ? first : "Couldn't start the club. Try again.");
  }
  const club = await response.json();
  let imageFailed = false;
  if (image) {
    const form = new FormData();
    form.append("club_image", image.file);
    appendCrop(form, image.crop);
    const upload = await apiFetch(`/api/bookclubs/clubs/${club.id}/update-image/`, { method: "POST", body: form }).catch(
      () => null
    );
    imageFailed = !upload?.ok;
  }
  return { id: club.id, imageFailed };
}

export function clubImage(club: { club_image?: string | null }): string | null {
  return mediaUrl(club.club_image);
}

/** "The Night Owls" -> "NO": the crest a club without a picture wears */
export function monogram(name: string): string {
  const words = name
    .replace(/^the\s+/i, "")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w));
  const letters = words.slice(0, 2).map((w) => w.match(/[\p{L}\p{N}]/u)![0]);
  return (letters.join("") || "?").toUpperCase();
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}
