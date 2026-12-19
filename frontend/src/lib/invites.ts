/**
 * Club invites (bookclubs/invites.py on the server).
 *
 *   GET    /api/bookclubs/clubs/<id>/invites/candidates/?q=   friends, or a search, marked member/invited/none
 *   GET    /api/bookclubs/clubs/<id>/invites/                 pending invites you sent (owners: all)
 *   POST   /api/bookclubs/clubs/<id>/invites/  {user_id}      invite
 *   DELETE /api/bookclubs/clubs/<id>/invites/<invite_id>/     take one back
 *   POST   /api/bookclubs/invites/<id>/accept/                join (decline/ too)
 *
 * Changes announce themselves with FRIENDS_CHANGED, the same event friend
 * requests use, so the bell catches up.
 */
import { apiFetch } from "./api";
import type { components } from "./api-types";
import { FRIENDS_CHANGED } from "./friends";

export type InviteCandidate = components["schemas"]["InviteCandidate"];
export type SentInvite = components["schemas"]["SentInvite"];

const B = "/api/bookclubs";

/** Something the reader can't do; the message is fit to show them */
export class InviteError extends Error {}

function changed() {
  window.dispatchEvent(new CustomEvent(FRIENDS_CHANGED, { detail: {} }));
}

async function problem(resp: Response, fallback: string): Promise<never> {
  if (resp.status === 429) throw new InviteError("That's a lot of invites at once. Try again a little later.");
  const detail = await resp.json().then((b) => (typeof b?.detail === "string" ? b.detail : null), () => null);
  throw new InviteError(detail ?? fallback);
}

export async function fetchCandidates(clubId: number, q: string, signal?: AbortSignal): Promise<InviteCandidate[]> {
  const query = q.trim() ? `?${new URLSearchParams({ q: q.trim() })}` : "";
  const resp = await apiFetch(`${B}/clubs/${clubId}/invites/candidates/${query}`, { signal });
  if (!resp.ok) return problem(resp, "Couldn't look for readers.");
  return (await resp.json()) as InviteCandidate[];
}

export async function fetchSentInvites(clubId: number, signal?: AbortSignal): Promise<SentInvite[]> {
  const resp = await apiFetch(`${B}/clubs/${clubId}/invites/`, { signal });
  if (!resp.ok) return problem(resp, "Couldn't load the invites.");
  return (await resp.json()) as SentInvite[];
}

export async function sendInvite(clubId: number, userId: number): Promise<SentInvite> {
  const resp = await apiFetch(`${B}/clubs/${clubId}/invites/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId }),
  });
  if (!resp.ok) return problem(resp, "Couldn't send the invite.");
  changed();
  return (await resp.json()) as SentInvite;
}

export async function cancelInvite(clubId: number, inviteId: number): Promise<void> {
  const resp = await apiFetch(`${B}/clubs/${clubId}/invites/${inviteId}/`, { method: "DELETE" });
  if (!resp.ok && resp.status !== 404) return problem(resp, "Couldn't take the invite back.");
  changed();
}

export async function answerInvite(inviteId: number, action: "accept" | "decline"): Promise<{ club_id: number }> {
  const resp = await apiFetch(`${B}/invites/${inviteId}/${action}/`, { method: "POST" });
  if (!resp.ok) return problem(resp, "Couldn't answer the invite.");
  changed();
  return (await resp.json()) as { club_id: number };
}
