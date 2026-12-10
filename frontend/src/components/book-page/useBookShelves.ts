"use client";

/**
 * Which of your shelves hold this book, and changing that. The shelf buttons
 * (Want to read / Reading / Read, Owned, the heart) and the "Add to shelf"
 * dialog all read and write through one of these, so they never disagree.
 *
 * Shelves hold editions; a book counts as "on" a shelf when any of its
 * editions is. Adding puts `editionId` on the shelf; removing takes every
 * edition of the book off it.
 *
 * Reading status is one-of-three: the server takes the book off the other two
 * status shelves when you add it to one, and we show that straight away.
 * Owned, Favorites and your own shelves can all hold the book at once.
 *
 * Changes show at once and roll back if the server says no.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { useSession } from "@/lib/session";

export type ShelfType =
  | "Want to Read"
  | "Reading"
  | "Read"
  | "Owned"
  | "Favorites"
  | "Available"
  | "Lent Out"
  | "Custom";

export const STATUS_TYPES = ["Want to Read", "Reading", "Read"] as const;
export type ReadStatus = (typeof STATUS_TYPES)[number];

export type BookShelf = {
  id: number;
  name: string;
  shelf_type: ShelfType;
  is_private: boolean;
  edition_ids: number[];
};

export type ShelfNotice = { id: number; text: string; tone: "added" | "removed" | "error" };

const isStatus = (type: string): type is ReadStatus => (STATUS_TYPES as readonly string[]).includes(type);

export function useBookShelves(bookId: string, editionId: number) {
  const { isLoaded, isAuthenticated } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [shelves, setShelves] = useState<BookShelf[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState<number[]>([]);
  const [notice, setNotice] = useState<ShelfNotice | null>(null);
  const noticeId = useRef(0);

  const say = useCallback((text: string, tone: ShelfNotice["tone"]) => {
    noticeId.current += 1;
    setNotice({ id: noticeId.current, text, tone });
  }, []);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const response = await apiFetch(`/api/shelves/for-book/?book_id=${encodeURIComponent(bookId)}`, { signal });
        if (!response.ok) throw new Error(String(response.status));
        setShelves(await response.json());
        setFailed(false);
      } catch (err) {
        if ((err as Error).name !== "AbortError") setFailed(true);
      }
    },
    [bookId]
  );

  useEffect(() => {
    if (!isLoaded || !isAuthenticated || !bookId) return;
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [isLoaded, isAuthenticated, bookId, load]);

  const signedOut = isLoaded && !isAuthenticated;
  const ready = !!shelves && !signedOut;

  const byType = useCallback(
    (type: ShelfType) => shelves?.find((s) => s.shelf_type === type) ?? null,
    [shelves]
  );

  const readStatus = useMemo<ReadStatus | null>(() => {
    const on = shelves?.find((s) => isStatus(s.shelf_type) && s.edition_ids.length > 0);
    return on ? (on.shelf_type as ReadStatus) : null;
  }, [shelves]);

  const has = (type: ShelfType) => (byType(type)?.edition_ids.length ?? 0) > 0;

  /** Signed out? Off to sign in, and back here after. */
  const needSignIn = useCallback(() => {
    if (!signedOut) return false;
    router.push(`/auth/sign-in?next=${encodeURIComponent(pathname)}`);
    return true;
  }, [signedOut, router, pathname]);

  const toggle = useCallback(
    async (shelf: BookShelf) => {
      if (needSignIn() || !shelves || pending.includes(shelf.id)) return;
      const removing = shelf.edition_ids.length > 0;
      const before = shelves;

      // Show it straight away
      setShelves((list) =>
        (list ?? []).map((s) => {
          if (s.id === shelf.id) return { ...s, edition_ids: removing ? [] : [editionId] };
          if (!removing && isStatus(shelf.shelf_type) && isStatus(s.shelf_type)) return { ...s, edition_ids: [] };
          return s;
        })
      );
      setPending((p) => [...p, shelf.id]);

      try {
        if (removing) {
          for (const id of shelf.edition_ids) {
            const r = await apiFetch(`/api/shelves/${shelf.id}/remove_edition/?edition_id=${id}`, { method: "DELETE" });
            if (!r.ok && r.status !== 404) throw new Error(String(r.status));
          }
          say(`Taken off ${shelf.name}`, "removed");
        } else {
          const r = await apiFetch(`/api/shelves/${shelf.id}/add_edition/`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ edition_id: editionId }),
          });
          if (!r.ok) throw new Error(String(r.status));
          say(`Added to ${shelf.name}`, "added");
        }
      } catch {
        setShelves(before);
        say(`Couldn't update ${shelf.name}. Try again?`, "error");
      } finally {
        setPending((p) => p.filter((id) => id !== shelf.id));
      }
    },
    [needSignIn, shelves, pending, editionId, say]
  );

  const toggleType = useCallback(
    (type: ShelfType) => {
      if (needSignIn()) return;
      const shelf = byType(type);
      if (shelf) toggle(shelf);
    },
    [needSignIn, byType, toggle]
  );

  /** Make a shelf of your own and put the book on it */
  const createShelf = useCallback(
    async (name: string, isPrivate: boolean): Promise<string | null> => {
      if (needSignIn()) return null;
      const response = await apiFetch("/api/shelves/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, shelf_type: "Custom", is_private: isPrivate, shelf_desc: "" }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        return (data?.name?.[0] as string) || "Couldn't make that shelf.";
      }
      const created = await response.json();
      const shelf: BookShelf = { ...created, edition_ids: [] };
      setShelves((list) => [...(list ?? []), shelf]);
      await toggle(shelf);
      return null;
    },
    [needSignIn, toggle]
  );

  return {
    shelves: shelves ?? [],
    ready,
    loading: !signedOut && !shelves && !failed,
    failed,
    signedOut,
    readStatus,
    owned: has("Owned"),
    favorite: has("Favorites"),
    isPending: (type: ShelfType) => {
      const shelf = byType(type);
      return !!shelf && pending.includes(shelf.id);
    },
    pending,
    notice,
    toggle,
    toggleType,
    createShelf,
    needSignIn,
    retry: () => load(),
  };
}

export type BookShelvesControls = ReturnType<typeof useBookShelves>;
