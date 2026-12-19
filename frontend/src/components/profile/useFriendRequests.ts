"use client";

import { useEffect, useState } from "react";
import { fetchFriendRequests, FRIENDS_CHANGED, type FriendRequests } from "@/lib/friends";

/**
 * Your friend requests both ways, fetched while ``enabled`` and again after
 * any change to friends (FRIENDS_CHANGED), from wherever it came.
 */
export function useFriendRequests(enabled: boolean) {
  const [requests, setRequests] = useState<FriendRequests | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(FRIENDS_CHANGED, bump);
    return () => window.removeEventListener(FRIENDS_CHANGED, bump);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    fetchFriendRequests(controller.signal).then(setRequests, () => {
      /* keep what we had; the panel still works without them */
    });
    return () => controller.abort();
  }, [enabled, version]);

  return requests;
}
