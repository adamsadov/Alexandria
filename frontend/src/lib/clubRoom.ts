/**
 * Inside a club: what the club page's tabs read and send.
 *
 * Owners are called "admins" by the API (`is_admin`, `viewer_is_admin`); the
 * app calls them owners everywhere a reader can see.
 *
 * Discussions and comments come a page at a time:
 *   posts     GET /clubs/<id>/posts/?page=N        {count, next, results}
 *   comments  GET /posts/<id>/comments/?offset=N   {count, next_offset, results}
 *   replies   GET /comments/<id>/replies/?offset=N  (the rest of one comment's replies)
 * Each comment arrives with a preview of its replies; `more_replies` says how
 * many of its direct replies are still to fetch.
 */
import { apiFetch } from "./api";
import type { components } from "./api-types";
import { appendCrop, type CropBox } from "./pictures";
import { SignedOutError } from "./shelves";

type S = components["schemas"];
export type Post = S["ClubPost"];
export type Comment = S["PostComment"];
export type Reaction = S["Reaction"];
export type Announcement = S["Announcement"];
export type Member = S["ClubMember"];
export type HistoryEntry = S["BookClubHistory"];
export type Schedule = S["ReadingSchedule"];
export type Milestone = S["ScheduleMilestone"];
export type ClubEvent = S["ClubEvent"];
export type CommentPage = S["CommentPage"];

/** The emoji a comment can wear (the server accepts only these) */
export const REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥", "📚", "🤯"] as const;

export const REPORT_REASONS = [
  { value: "spam", label: "Spam or advertising" },
  { value: "harassment", label: "Harassment or hate" },
  { value: "spoilers", label: "Unmarked spoilers" },
  { value: "inappropriate", label: "Inappropriate content" },
  { value: "other", label: "Something else" },
] as const;
export type ReportReason = (typeof REPORT_REASONS)[number]["value"];

const B = "/api/bookclubs";

/** The message a DRF error body carries, or `fallback` */
async function failure(response: Response, fallback: string): Promise<Error> {
  if (response.status === 401) return new SignedOutError();
  const data = await response.json().catch(() => null);
  if (data && typeof data === "object") {
    const first = data.error ?? data.detail ?? Object.values(data).flat()[0];
    if (typeof first === "string") return new Error(first);
  }
  return new Error(fallback);
}

async function getJson<T>(url: string, fallback: string, signal?: AbortSignal): Promise<T> {
  const response = await apiFetch(url, { signal, cache: "no-store" });
  if (!response.ok) throw await failure(response, fallback);
  return response.json();
}

async function send<T>(url: string, method: string, body: unknown, fallback: string): Promise<T> {
  const response = await apiFetch(url, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw await failure(response, fallback);
  return response.status === 204 ? (undefined as T) : response.json().catch(() => undefined as T);
}

function list<T>(data: T[] | { results?: T[] }): T[] {
  return Array.isArray(data) ? data : (data.results ?? []);
}

/* ------------------------------------------------------------------ discussions */

export type PostPage = { count: number; next: string | null; results: Post[] };

export function fetchPosts(clubId: number, page = 1, signal?: AbortSignal) {
  return getJson<PostPage>(`${B}/clubs/${clubId}/posts/?page=${page}`, "Couldn't load the discussions.", signal);
}

export function fetchPost(postId: number | string, signal?: AbortSignal) {
  return getJson<Post>(`${B}/posts/${postId}/`, "Couldn't open that discussion.", signal);
}

export function createPost(clubId: number, draft: { title: string; content: string; page_num: number | null }) {
  return send<Post>(`${B}/clubs/${clubId}/posts/create/`, "POST", draft, "Couldn't start the discussion.");
}

export type CommentSort = "new" | "old" | "top";

export function fetchComments(postId: number, offset = 0, sort: CommentSort = "old", signal?: AbortSignal) {
  return getJson<CommentPage>(
    `${B}/posts/${postId}/comments/?offset=${offset}&sort=${sort}`,
    "Couldn't load the replies.",
    signal
  );
}

export function fetchReplies(commentId: number, offset: number) {
  return getJson<CommentPage>(`${B}/comments/${commentId}/replies/?offset=${offset}`, "Couldn't load more replies.");
}

export function createComment(postId: number, draft: { content: string; parent?: number | null; page_num?: number | null }) {
  return send<Comment>(`${B}/posts/${postId}/comments/create/`, "POST", draft, "Couldn't post that. Try again.");
}

export type Liked = { like_count: number; liked: boolean };

export function toggleLike(kind: "post" | "comment", id: number) {
  return send<Liked>(`${B}/${kind === "post" ? "posts" : "comments"}/${id}/like/`, "POST", undefined, "Couldn't like that.");
}

export function toggleReaction(commentId: number, emoji: string) {
  return send<Reaction[]>(`${B}/comments/${commentId}/react/`, "POST", { emoji }, "Couldn't react to that.");
}

export function report(kind: "club" | "post" | "comment", target: number, reason: ReportReason, details: string) {
  return send<unknown>(`${B}/reports/`, "POST", { kind, target, reason, details }, "Couldn't send the report.");
}

/* ------------------------------------------------------------------ announcements */

/** expires_on: when it comes down (null: when someone takes it down); left out, it stays as it is */
export type AnnouncementDraft = { title: string; content: string; is_pinned: boolean; expires_on?: string | null };

export async function fetchAnnouncements(clubId: number, signal?: AbortSignal) {
  return list(await getJson<Announcement[]>(`${B}/clubs/${clubId}/announcements/`, "Couldn't load the announcements.", signal));
}

/** Owners only: the ones that have come down, most recently first */
export async function fetchPastAnnouncements(clubId: number, signal?: AbortSignal) {
  return list(
    await getJson<Announcement[]>(`${B}/clubs/${clubId}/announcements/?past=1`, "Couldn't load the past announcements.", signal)
  );
}

export function createAnnouncement(clubId: number, draft: AnnouncementDraft) {
  return send<Announcement>(`${B}/clubs/${clubId}/announcements/create/`, "POST", draft, "Couldn't post the announcement.");
}

export function updateAnnouncement(id: number, draft: Partial<AnnouncementDraft>) {
  return send<Announcement>(`${B}/announcements/${id}/update/`, "PATCH", draft, "Couldn't change the announcement.");
}

/** Off the board and into the past ones (unpinned); it can go back up */
export function takeDownAnnouncement(id: number) {
  return send<Announcement>(`${B}/announcements/${id}/take-down/`, "POST", undefined, "Couldn't take the announcement down.");
}

export function deleteAnnouncement(id: number) {
  return send<unknown>(`${B}/announcements/${id}/delete/`, "DELETE", undefined, "Couldn't take the announcement down.");
}

/* ------------------------------------------------------------------ members and progress */

export async function fetchMembers(clubId: number, signal?: AbortSignal) {
  return list(await getJson<Member[]>(`${B}/clubs/${clubId}/members/`, "Couldn't load the members.", signal));
}

export function setOwner(clubId: number, memberId: number, owner: boolean) {
  return send<Member>(`${B}/clubs/${clubId}/members/${memberId}/`, "PATCH", { is_admin: owner }, "Couldn't change that.");
}

export function removeMember(clubId: number, memberId: number) {
  return send<unknown>(`${B}/clubs/${clubId}/members/${memberId}/`, "DELETE", undefined, "Couldn't remove them.");
}

// Your page in the club's book is saved with lib/readingPage (one endpoint for everywhere).

/* ------------------------------------------------------------------ books */

export async function fetchHistory(clubId: number, signal?: AbortSignal) {
  return list(await getJson<HistoryEntry[]>(`${B}/clubs/${clubId}/history/`, "Couldn't load the club's books.", signal));
}

/** What happens to the active schedule when the club moves off its book */
export type ScheduleChoice = "keep" | "delete";

/** Start a new book: everyone's page resets; the schedule carries over ("keep") or goes */
export function setClubBook(clubId: number, bookId: string, schedule: ScheduleChoice = "keep") {
  return send<unknown>(`${B}/clubs/${clubId}/update-book/`, "POST", { book_id: bookId, schedule }, "Couldn't change the book.");
}

/** End the current book early: it goes on the shelf, pages reset; a kept schedule closes today */
export function endClubBook(clubId: number, schedule: ScheduleChoice = "keep") {
  return send<unknown>(`${B}/clubs/${clubId}/end-book/`, "POST", { schedule }, "Couldn't end the book.");
}

/* ------------------------------------------------------------------ schedule */

export async function fetchSchedules(clubId: number, signal?: AbortSignal) {
  return list(await getJson<Schedule[]>(`${B}/clubs/${clubId}/schedules/`, "Couldn't load the schedule.", signal));
}

export function createSchedule(clubId: number, draft: { book: number; start_date: string; end_date: string }) {
  return send<Schedule>(`${B}/clubs/${clubId}/schedules/create/`, "POST", { ...draft, is_active: true }, "Couldn't set the schedule.");
}

export function updateSchedule(clubId: number, id: number, draft: Partial<{ start_date: string; end_date: string }>) {
  return send<Schedule>(`${B}/clubs/${clubId}/schedules/${id}/`, "PATCH", draft, "Couldn't change the schedule.");
}

export function deleteSchedule(clubId: number, id: number) {
  return send<unknown>(`${B}/clubs/${clubId}/schedules/${id}/`, "DELETE", undefined, "Couldn't take the schedule down.");
}

export type MilestoneDraft = {
  title: string;
  target_date: string;
  page_start: number | null;
  page_end: number | null;
  description: string;
};

export function createMilestone(clubId: number, scheduleId: number, draft: MilestoneDraft) {
  return send<Milestone>(
    `${B}/clubs/${clubId}/schedules/${scheduleId}/milestones/create/`,
    "POST",
    draft,
    "Couldn't add that stop."
  );
}

export function updateMilestone(clubId: number, scheduleId: number, id: number, draft: Partial<MilestoneDraft>) {
  return send<Milestone>(
    `${B}/clubs/${clubId}/schedules/${scheduleId}/milestones/${id}/`,
    "PATCH",
    draft,
    "Couldn't change that stop."
  );
}

export function deleteMilestone(clubId: number, scheduleId: number, id: number) {
  return send<unknown>(
    `${B}/clubs/${clubId}/schedules/${scheduleId}/milestones/${id}/`,
    "DELETE",
    undefined,
    "Couldn't remove that stop."
  );
}

/* ------------------------------------------------------------------ events */

/** `milestone`: the stop it's about. `links`, when sent, replace the ones it has. */
export type EventDraft = {
  title: string;
  description: string;
  starts_at: string;
  milestone: number | null;
  links: { label: string; url: string }[];
};

/** All of the club's events, past ones too, soonest first */
export async function fetchEvents(clubId: number, signal?: AbortSignal) {
  return list(await getJson<ClubEvent[]>(`${B}/clubs/${clubId}/events/`, "Couldn't load the events.", signal));
}

export function createEvent(clubId: number, draft: EventDraft) {
  return send<ClubEvent>(`${B}/clubs/${clubId}/events/`, "POST", draft, "Couldn't add the event.");
}

export function updateEvent(clubId: number, id: number, draft: Partial<EventDraft>) {
  return send<ClubEvent>(`${B}/clubs/${clubId}/events/${id}/`, "PATCH", draft, "Couldn't change the event.");
}

export function deleteEvent(clubId: number, id: number) {
  return send<unknown>(`${B}/clubs/${clubId}/events/${id}/`, "DELETE", undefined, "Couldn't remove the event.");
}

/** The event as an .ics file, for any calendar app */
export function eventCalendarUrl(clubId: number, id: number) {
  return `${B}/clubs/${clubId}/events/${id}/calendar/`;
}

/* ------------------------------------------------------------------ the club itself */

export function updateClub(
  clubId: number,
  draft: Partial<{ name: string; club_desc: string; about_content: string; is_private: boolean; members_can_invite: boolean }>
) {
  return send<unknown>(`${B}/clubs/${clubId}/update/`, "PATCH", draft, "Couldn't save the club.");
}

/** Upload a club picture with its crop box; the server stores it as a 16:9 WebP */
export async function uploadClubImage(clubId: number, image: File, crop?: CropBox | null) {
  const form = new FormData();
  form.append("club_image", image);
  appendCrop(form, crop);
  const response = await apiFetch(`${B}/clubs/${clubId}/update-image/`, { method: "POST", body: form });
  if (!response.ok) throw await failure(response, "Couldn't upload the picture.");
}

export function deleteClub(clubId: number) {
  return send<unknown>(`${B}/clubs/${clubId}/delete/`, "DELETE", undefined, "Couldn't close the club.");
}

/* ------------------------------------------------------------------ helpers */

/** "3 Dec", "3 Dec 2025" when it isn't this year */
export function dayLabel(date: string | null | undefined, opts: { weekday?: boolean } = {}) {
  if (!date) return "";
  const d = new Date(date.length === 10 ? `${date}T00:00:00` : date);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    weekday: opts.weekday ? "short" : undefined,
  });
}

/** "just now", "5m", "3h", "2d", then a date */
export function ago(date: string) {
  const then = new Date(date).getTime();
  const s = Math.max(0, (Date.now() - then) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return dayLabel(date);
}

/** "19:30", in your own time zone */
export function timeLabel(moment: string) {
  return new Date(moment).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

/** yyyy-mm-dd in local time */
export function isoDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
