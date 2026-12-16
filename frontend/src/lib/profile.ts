/**
 * A reader's profile page.
 *
 *   GET    /api/auth/users/<id>/                    name, picture, bio, counts, shelves summary, currently reading
 *   GET    /api/auth/users/book-clubs/?user_id=     their clubs (the ones you may see)
 *   GET    /api/reviews/?user_id=                   their reviews, newest first
 *   POST   /api/auth/user/profile/update/           {displayName, bio} or {bannerColor, bannerEngraving} or {favoriteBook}
 *   POST   /api/auth/user/profile/update-picture/   multipart profilePicture
 *   DELETE /api/auth/user/delete/                   {confirm: "farewell"}
 *
 * Achievements, reading stats and streaks aren't served yet (issues #63, #64,
 * #68): the page shows placeholders for them from SAMPLE_* below.
 */
import { apiFetch, mediaUrl } from "./api";
import type { components } from "./api-types";

export type Profile = components["schemas"]["ProfilePage"];
export type ProfileShelf = components["schemas"]["ProfileShelf"];
export type ProfileReading = components["schemas"]["ProfileReading"];
export type ProfileClub = components["schemas"]["UserClub"];
export type ProfileReview = components["schemas"]["Review"];
export type ProfileBook = components["schemas"]["ProfileBook"];
export type Banner = components["schemas"]["ProfileBanner"];
export type BannerColor = components["schemas"]["BannerColor"];
export type BannerEngraving = components["schemas"]["BannerEngraving"];

/**
 * The banner presets. Every colour is deep enough for the name to read in
 * parchment on top of it; the hero uses it as its --ax-deep.
 */
export const BANNER_COLORS: { id: BannerColor; label: string; deep: string; surface: string }[] = [
  { id: "forest", label: "Alexandria green", deep: "#1d3a2c", surface: "#264837" },
  { id: "oxblood", label: "Oxblood", deep: "#4a1c22", surface: "#5c2830" },
  { id: "navy", label: "Navy", deep: "#16263f", surface: "#20334f" },
  { id: "plum", label: "Plum", deep: "#35203f", surface: "#452c51" },
  { id: "ink", label: "Ink", deep: "#181b21", surface: "#252a32" },
  { id: "ochre", label: "Ochre", deep: "#4f3812", surface: "#62481c" },
];

/** The engravings, all public domain (credits in public/banners/CREDITS.md) */
export const BANNER_ENGRAVINGS: { id: BannerEngraving; label: string; src: string; position: string }[] = [
  { id: "library", label: "The Library", src: "/landing/library-engraving.jpg", position: "50% 40%" },
  { id: "pharos", label: "The Pharos", src: "/banners/pharos.jpg", position: "50% 35%" },
  { id: "reading_room", label: "Reading room", src: "/banners/reading-room.jpg", position: "50% 45%" },
  { id: "scriptorium", label: "Scriptorium", src: "/banners/scriptorium.jpg", position: "50% 40%" },
  { id: "stars", label: "Star chart", src: "/banners/stars.jpg", position: "50% 50%" },
];

export const bannerColor = (id: BannerColor | undefined) =>
  BANNER_COLORS.find((c) => c.id === id) ?? BANNER_COLORS[0];
export const bannerEngraving = (id: BannerEngraving | undefined) =>
  BANNER_ENGRAVINGS.find((e) => e.id === id) ?? BANNER_ENGRAVINGS[0];

/** The word you type to close your account (the server checks it too) */
export const FAREWELL_WORD = "farewell";
/** Matches BIO_MAX_LENGTH in accounts/profile_page.py */
export const BIO_MAX_LENGTH = 300;

export class ProfileNotFoundError extends Error {}

async function message(response: Response, fallback: string): Promise<string> {
  const data = await response.json().catch(() => null);
  if (data && typeof data.message === "string") return data.message;
  if (data && typeof data.detail === "string") return data.detail;
  return fallback;
}

function list<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  return (data as { results?: T[] } | null)?.results ?? [];
}

export async function fetchProfile(id: string, signal?: AbortSignal): Promise<Profile> {
  const response = await apiFetch(`/api/auth/users/${encodeURIComponent(id)}/`, { signal, cache: "no-store" });
  if (response.status === 404) throw new ProfileNotFoundError();
  if (!response.ok) throw new Error("Couldn't load the profile");
  return response.json();
}

export async function fetchProfileClubs(id: number, signal?: AbortSignal): Promise<ProfileClub[]> {
  const response = await apiFetch(`/api/auth/users/book-clubs/?user_id=${id}`, { signal });
  if (!response.ok) return [];
  return list<ProfileClub>(await response.json());
}

export async function fetchProfileReviews(id: number, signal?: AbortSignal): Promise<ProfileReview[]> {
  const response = await apiFetch(`/api/reviews/?user_id=${id}&sort_by=created_on&sort_order=desc`, { signal });
  if (!response.ok) return [];
  return list<ProfileReview>(await response.json());
}

export type ProfileDraft = { username: string; bio: string };
/** A save that the server refused, with the field it refused */
export class ProfileFieldError extends Error {
  constructor(message: string, readonly field: "username" | "bio" | "picture" | null) {
    super(message);
  }
}

export async function saveProfile(draft: ProfileDraft): Promise<void> {
  const response = await apiFetch("/api/auth/user/profile/update/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ displayName: draft.username.trim(), bio: draft.bio.trim() }),
  });
  if (response.ok) return;
  const data = await response.json().catch(() => null);
  const field = data?.field === "displayName" ? "username" : data?.field === "bio" ? "bio" : null;
  throw new ProfileFieldError(data?.message ?? "Your changes didn't save. Try again.", field);
}

async function update(body: Record<string, unknown>, fallback: string): Promise<void> {
  const response = await apiFetch("/api/auth/user/profile/update/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await message(response, fallback));
}

export const saveBanner = (banner: Banner) =>
  update({ bannerColor: banner.color, bannerEngraving: banner.engraving }, "Your banner didn't save. Try again.");

/** Pin a book (by its book_id), or pass null to take the pin out */
export const saveFavoriteBook = (bookId: string | null) =>
  update({ favoriteBook: bookId }, "Your favourite didn't save. Try again.");

export const PICTURE_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
export const PICTURE_MAX_BYTES = 5 * 1024 * 1024;

/** Checks a picture before uploading it; returns the problem, or null if it's fine */
export function pictureProblem(file: File): string | null {
  if (!PICTURE_TYPES.includes(file.type)) return "Pick a JPEG, PNG, GIF or WebP image.";
  if (file.size > PICTURE_MAX_BYTES) return "That picture is over 5 MB.";
  if (file.size < 1024) return "That picture is too small to use.";
  return null;
}

export async function uploadPicture(file: File): Promise<string | null> {
  const form = new FormData();
  form.append("profilePicture", file);
  const response = await apiFetch("/api/auth/user/profile/update-picture/", { method: "POST", body: form });
  if (!response.ok) throw new ProfileFieldError(await message(response, "Your picture didn't upload."), "picture");
  const data = await response.json();
  return data.profile_pic_url ?? null;
}

export async function closeAccount(word: string): Promise<void> {
  const response = await apiFetch("/api/auth/user/delete/", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: word }),
  });
  if (!response.ok) throw new Error(await message(response, "Your account wasn't closed. Try again."));
}

export const avatarUrl = (profile: Pick<Profile, "profile_pic">) => mediaUrl(profile.profile_pic);

/** Where a reader's shelves and journals live: your own, or a read-only view of theirs */
export const shelvesHref = (profile: Pick<Profile, "is_you" | "username">) =>
  profile.is_you ? "/shelves" : `/shelves/${encodeURIComponent(profile.username)}`;
export const journalsHref = (profile: Pick<Profile, "is_you" | "id">) =>
  profile.is_you ? "/journals" : `/journals/by/${profile.id}`;

export function memberSince(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

// ---------------------------------------------------------------------------
// Placeholders until the backends exist (#63 achievements, #64 reading stats, #68 streaks)

export type Medal = {
  id: string;
  name: string;
  hint: string;
  tier: "bronze" | "silver" | "gold";
  icon: "first-book" | "ten-books" | "reviewer" | "journal" | "club" | "streak" | "genres" | "century" | "founder" | "night";
  earned: boolean;
};

/** How many medals a reader shows off at once */
export const SHOWCASE_SLOTS = 3;

export const SAMPLE_MEDALS: Medal[] = [
  { id: "first-book", name: "First volume", hint: "Finish a book", tier: "bronze", icon: "first-book", earned: true },
  { id: "reviewer", name: "Critic", hint: "Write your first review", tier: "bronze", icon: "reviewer", earned: true },
  { id: "journal", name: "Scribe", hint: "Write a journal entry", tier: "silver", icon: "journal", earned: true },
  { id: "club", name: "Fellow", hint: "Join a book club", tier: "bronze", icon: "club", earned: true },
  { id: "ten-books", name: "Shelf-filler", hint: "Read 10 books", tier: "silver", icon: "ten-books", earned: true },
  { id: "streak", name: "Lamp-lighter", hint: "Read seven days running", tier: "silver", icon: "streak", earned: true },
  { id: "genres", name: "Wanderer", hint: "Read in five genres", tier: "silver", icon: "genres", earned: false },
  { id: "founder", name: "Founder", hint: "Start a book club", tier: "gold", icon: "founder", earned: false },
  { id: "night", name: "Night owl", hint: "Keep a 30-day streak", tier: "gold", icon: "night", earned: false },
  { id: "century", name: "Centurion", hint: "Read 100 books", tier: "gold", icon: "century", earned: false },
];

/** Until a reader picks, the showcase holds their three most recent medals (#63) */
export const SAMPLE_SHOWCASE = ["streak", "ten-books", "journal"];

export type Streak = {
  current: number;
  longest: number;
  /** Has today counted yet? (The streak lasts until the day is over.) */
  today: boolean;
  /** Reading days in the last 28 days, as YYYY-MM-DD */
  days: string[];
};

const isoDay = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() - offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** A twelve-day streak that hasn't been fed today, with a few older days scattered behind it */
export const SAMPLE_STREAK: Streak = {
  current: 12,
  longest: 31,
  today: false,
  days: [...Array.from({ length: 12 }, (_, i) => isoDay(i + 1)), ...[15, 16, 18, 19, 20, 23, 24, 26].map(isoDay)],
};

/** The streak marks a reader works towards, and what each one is called */
export const STREAK_MILESTONES = [
  { days: 7, name: "A week" },
  { days: 30, name: "A month" },
  { days: 100, name: "A hundred days" },
  { days: 365, name: "A year" },
];

export const SAMPLE_STATS = {
  year: new Date().getFullYear(),
  goal: 24,
  finished: 14,
  pagesThisMonth: 1240,
  /** Books finished each month, January first */
  months: [1, 2, 1, 0, 2, 3, 1, 2, 1, 1, 0, 0],
  genres: ["Literary fiction", "Fantasy", "History"],
};
