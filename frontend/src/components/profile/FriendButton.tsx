"use client";

/**
 * Where you stand with another reader, as a button that changes with it:
 *
 *   none              [+ Add friend]
 *   request_sent      [✓ Requested]      hover/focus: "Take back"; click cancels it
 *                                        (not until the pointer has left once, so a
 *                                        double click on Add can't take it straight back)
 *   request_received  [✓ Accept] [×]     they asked you
 *   friends           [✓ Friends]        on a profile: click asks "Remove?" first
 *                                        in a list row: nothing (the row says Friend)
 *
 * It keeps its own copy of the relationship and updates it from the server's
 * answer, and from FRIENDS_CHANGED when another part of the page changes it
 * (the bell, say). A problem shows under it in words.
 */
import { useEffect, useState } from "react";
import { Check, UserCheck, UserPlus, X } from "lucide-react";
import {
  answerFriendRequest,
  FRIENDS_CHANGED,
  FriendError,
  sendFriendRequest,
  unfriend,
  type Relationship,
} from "@/lib/friends";
import styles from "./FriendButton.module.css";

type Props = {
  userId: number;
  username: string;
  relationship: Relationship;
  /** "profile": a full pill beside Shelves and Journals; "row": small, at the end of a list row */
  size?: "profile" | "row";
  onChange?: (next: Relationship) => void;
};

export function FriendButton({ userId, username, relationship, size = "profile", onChange }: Props) {
  const [rel, setRel] = useState(relationship);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** just changed under the pointer: hold off the hover offer until it moves away */
  const [settling, setSettling] = useState(false);

  useEffect(() => setRel(relationship), [relationship]);

  useEffect(() => {
    const onChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ userId?: number; relationship: Relationship }>).detail;
      if (detail?.userId === userId) setRel(detail.relationship);
    };
    window.addEventListener(FRIENDS_CHANGED, onChanged);
    return () => window.removeEventListener(FRIENDS_CHANGED, onChanged);
  }, [userId]);

  useEffect(() => {
    if (!problem) return;
    const t = window.setTimeout(() => setProblem(null), 5000);
    return () => window.clearTimeout(t);
  }, [problem]);

  const run = async (step: () => Promise<Relationship>) => {
    setBusy(true);
    setProblem(null);
    try {
      const next = await step();
      setRel(next);
      setConfirming(false);
      setSettling(true);
      onChange?.(next);
    } catch (e) {
      setProblem(e instanceof FriendError ? e.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const requestId = rel.request_id ?? 0;
  let body: React.ReactNode;

  if (rel.status === "none") {
    body = (
      <button type="button" data-action="add" className={`${styles.button} ${styles.add}`} disabled={busy}
        onClick={() => run(() => sendFriendRequest(userId))} aria-label={size === "row" ? `Add ${username} as a friend` : undefined}>
        <UserPlus aria-hidden />
        <span>{size === "row" ? "Add" : "Add friend"}</span>
      </button>
    );
  } else if (rel.status === "request_sent") {
    body = (
      <button type="button" className={`${styles.button} ${styles.sent}`} disabled={busy}
        data-settling={settling || undefined}
        onPointerLeave={() => setSettling(false)}
        onClick={() => (settling ? setSettling(false) : run(() => answerFriendRequest(requestId, "cancel", userId)))}
        aria-label={`Friend request sent to ${username}. Take it back`}>
        <Check aria-hidden className={styles.tick} />
        <span className={styles.swap}>
          <span>Requested</span>
          <span aria-hidden>Take back</span>
        </span>
      </button>
    );
  } else if (rel.status === "request_received") {
    body = (
      <span className={styles.pair}>
        <button type="button" className={`${styles.button} ${styles.accept}`} disabled={busy}
          onClick={() => run(() => answerFriendRequest(requestId, "accept", userId))}
          aria-label={`Accept ${username}'s friend request`}>
          <Check aria-hidden />
          <span>Accept</span>
        </button>
        <button type="button" className={`${styles.button} ${styles.decline}`} disabled={busy}
          onClick={() => run(() => answerFriendRequest(requestId, "decline", userId))}
          aria-label={`Decline ${username}'s friend request`}>
          <X aria-hidden />
          {size === "profile" && <span>Decline</span>}
        </button>
      </span>
    );
  } else if (size === "row") {
    return null;
  } else if (confirming) {
    body = (
      <span className={styles.pair} role="group" aria-label={`Remove ${username} from your circle?`}>
        <span className={styles.ask}>Remove from your circle?</span>
        <button type="button" className={`${styles.button} ${styles.remove}`} disabled={busy}
          onClick={() => run(() => unfriend(userId))}>
          Remove
        </button>
        <button type="button" className={`${styles.button} ${styles.keep}`} disabled={busy} onClick={() => setConfirming(false)} autoFocus>
          Keep
        </button>
      </span>
    );
  } else {
    body = (
      <button type="button" className={`${styles.button} ${styles.friends}`} onClick={() => setConfirming(true)}
        aria-label={`You and ${username} are friends. Remove from your circle`}>
        <UserCheck aria-hidden className={styles.tick} />
        <span>Friends</span>
      </button>
    );
  }

  return (
    <span className={styles.wrap} data-size={size} data-busy={busy || undefined}>
      {/* keyed by state, so each change plays its entrance */}
      <span key={`${rel.status}-${confirming}`} className={styles.state}>
        {body}
      </span>
      <span className={styles.problem} role="status">
        {problem}
      </span>
    </span>
  );
}
