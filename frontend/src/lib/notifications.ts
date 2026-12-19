/**
 * Your notifications (#75; social/notifications.py on the server): friend
 * requests for you, and yours that were accepted.
 *
 *   GET  /api/notifications/          {unread, results} newest first
 *   GET  /api/notifications/unread/   {unread}
 *   POST /api/notifications/read/     {ids?} (none: all of them)
 */
import { apiFetch } from "./api";
import type { components } from "./api-types";

export type Notification = components["schemas"]["Notification"];
export type NotificationList = components["schemas"]["NotificationList"];

export async function fetchNotifications(signal?: AbortSignal): Promise<NotificationList> {
  const resp = await apiFetch("/api/notifications/", { signal });
  if (!resp.ok) throw new Error("Couldn't load your notifications.");
  return (await resp.json()) as NotificationList;
}

export async function fetchUnread(signal?: AbortSignal): Promise<number> {
  const resp = await apiFetch("/api/notifications/unread/", { signal });
  if (!resp.ok) throw new Error("Couldn't check your notifications.");
  return ((await resp.json()) as { unread: number }).unread;
}

export async function markAllRead(): Promise<number> {
  const resp = await apiFetch("/api/notifications/read/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (!resp.ok) throw new Error("Couldn't mark them read.");
  return ((await resp.json()) as { unread: number }).unread;
}
