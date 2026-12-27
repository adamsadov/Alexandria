import { useCallback, useRef, useState } from "react";
import { replyToEvent, type ClubEvent } from "@/lib/clubRoom";
import { withAnswer, type Answer, type EventReplies } from "@/lib/eventReplies";
import { useSession } from "@/lib/session";

/**
 * Answering events. Your answer shows at once; the server's word replaces it
 * when it arrives, and if it can't be saved the old one comes back. Quick
 * changes of mind are sent one after another, so the last one wins.
 */
export function useReplies(clubId: number, update: (id: number, replies: EventReplies) => void) {
  const { user } = useSession();
  const [failed, setFailed] = useState<{ id: number; message: string } | null>(null);
  const line = useRef<Promise<unknown>>(Promise.resolve());
  // per event: how many are on their way, and what the server last said
  const pending = useRef(new Map<number, { count: number; saved: EventReplies }>());

  const reply = useCallback(
    (event: ClubEvent, answer: Answer | null) => {
      if (!user) return;
      const mine = pending.current.get(event.id) ?? { count: 0, saved: event.replies };
      mine.count += 1;
      pending.current.set(event.id, mine);
      setFailed(null);
      update(event.id, withAnswer(event.replies, user, answer));

      line.current = line.current.then(async () => {
        let message: string | null = null;
        try {
          mine.saved = (await replyToEvent(clubId, event.id, answer)).replies;
        } catch (err) {
          message = err instanceof Error ? err.message : "Couldn't save your answer.";
        }
        mine.count -= 1;
        if (mine.count) return; // a newer answer is on its way
        pending.current.delete(event.id);
        update(event.id, mine.saved);
        if (message) setFailed({ id: event.id, message });
      });
    },
    [clubId, update, user],
  );

  return { reply, failed, viewerId: user?.id ?? null };
}
