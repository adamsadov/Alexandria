/**
 * Friend requests (social/friends.py on the server).
 *
 *   POST   /api/friends/requests/  {user_id}       ask (or accept theirs, if they asked first)
 *   POST   /api/friends/requests/<id>/accept/      (decline/, cancel/)
 *   GET    /api/friends/requests/                  {incoming, outgoing}
 *   GET    /api/friends/with/<user_id>/            where you stand with them
 *   DELETE /api/friends/with/<user_id>/            unfriend
 *
 * Every change answers with where you now stand ({status, request_id}) and
 * announces itself (FRIENDS_CHANGED), so the bell, the Friends panel and the
 * profile page all catch up.
 */
import { apiFetch } from "./api";
import type { components } from "./api-types";

export type Relationship = components["schemas"]["Relationship"];
export type RelationshipStatus = Relationship["status"];
export type FriendRequest = components["schemas"]["FriendRequest"];
export type FriendRequests = components["schemas"]["FriendRequests"];
export type RequestAction = "accept" | "decline" | "cancel";

/** A window event fired after any change to friends or requests */
export const FRIENDS_CHANGED = "ax:friends-changed";

/** Something the reader can't do; the message is fit to show them */
export class FriendError extends Error {}

function changed(detail: { userId?: number; relationship: Relationship }) {
  window.dispatchEvent(new CustomEvent(FRIENDS_CHANGED, { detail }));
}

async function answer(resp: Response, fallback: string, userId?: number): Promise<Relationship> {
  if (resp.status === 429) throw new FriendError("That's a lot of requests at once. Try again a little later.");
  if (!resp.ok) {
    const detail = await resp.json().then((b) => (typeof b?.detail === "string" ? b.detail : null), () => null);
    throw new FriendError(detail ?? fallback);
  }
  const relationship = (await resp.json()) as Relationship;
  changed({ userId, relationship });
  return relationship;
}

export async function sendFriendRequest(userId: number) {
  const resp = await apiFetch("/api/friends/requests/", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId }),
  });
  return answer(resp, "Couldn't send the request.", userId);
}

export async function answerFriendRequest(requestId: number, action: RequestAction, userId?: number) {
  const resp = await apiFetch(`/api/friends/requests/${requestId}/${action}/`, { method: "POST" });
  return answer(resp, action === "cancel" ? "Couldn't take the request back." : "Couldn't answer the request.", userId);
}

export async function unfriend(userId: number) {
  const resp = await apiFetch(`/api/friends/with/${userId}/`, { method: "DELETE" });
  return answer(resp, "Couldn't remove them from your circle.", userId);
}

export async function fetchRelationship(userId: number, signal?: AbortSignal): Promise<Relationship> {
  const resp = await apiFetch(`/api/friends/with/${userId}/`, { signal });
  if (!resp.ok) throw new Error("Couldn't check your friendship.");
  return (await resp.json()) as Relationship;
}

export async function fetchFriendRequests(signal?: AbortSignal): Promise<FriendRequests> {
  const resp = await apiFetch("/api/friends/requests/", { signal });
  if (!resp.ok) throw new Error("Couldn't load your friend requests.");
  return (await resp.json()) as FriendRequests;
}
