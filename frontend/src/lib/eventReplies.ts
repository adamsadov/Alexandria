/** Who's coming to a club event: the answers, and what one more does to the counts. */
import type { ClubEvent } from "./clubRoom";

export type EventReplies = ClubEvent["replies"];
export type Answer = NonNullable<EventReplies["people"]>[number]["answer"];
export type Replier = NonNullable<EventReplies["people"]>[number];

export const ANSWERS: { value: Answer; label: string }[] = [
  { value: "going", label: "Going" },
  { value: "maybe", label: "Maybe" },
  { value: "cant", label: "Can't go" },
];

/** The replies once ``viewer`` answers (null takes theirs back), without waiting for the server */
export function withAnswer(
  replies: EventReplies,
  viewer: { id: number; username: string; profile_pic?: string | null },
  answer: Answer | null,
): EventReplies {
  const next = { ...replies, mine: answer };
  if (replies.mine) next[replies.mine as Answer] = Math.max(0, next[replies.mine as Answer] - 1);
  if (answer) next[answer] += 1;
  if (replies.people) {
    const { id, username, profile_pic = null } = viewer;
    const known = replies.people.some((p) => p.id === id);
    next.people = !answer
      ? replies.people.filter((p) => p.id !== id)
      : known
        ? replies.people.map((p) => (p.id === id ? { ...p, answer } : p))
        : [...replies.people, { id, username, profile_pic, answer }];
  }
  return next;
}

/** "You, Ava and 3 others are going", from who can be named and how many there are */
export function whosGoing(replies: EventReplies, viewerId: number | null, over = false): string {
  const count = replies.going;
  if (!count) return over ? "Nobody said they were going" : "Nobody's going yet";
  const people = (replies.people ?? []).filter((p) => p.answer === "going");
  if (!people.length || over) return `${count} ${over ? (count === 1 ? "was" : "were") : count === 1 ? "is" : "are"} going`;

  const you = people.some((p) => p.id === viewerId);
  const names = [...(you ? ["You"] : []), ...people.filter((p) => p.id !== viewerId).map((p) => p.username)];
  if (names.length === 1) return you ? "You're going" : `${names[0]} is going`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are going`;
  if (names.length === 3) return `${names[0]}, ${names[1]} and ${names[2]} are going`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} others are going`;
}
