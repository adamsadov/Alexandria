"use client";

/**
 * /shelves: the reader's library as bookcases.
 *
 *   ┌──────────── green band: "Your library", counts, New shelf ─────────────┐
 *   Shelves you made  [+ New shelf]
 *   ╔═══════════════════════════════════════════════════════════════════════╗
 *   ║  [cover×] [cover×] [cover×] …                  (scrolls sideways)     ║
 *   ║▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀║
 *   ║  [brass label: Rainy days · 3 books]                    [+ Add] [Edit]║
 *   ║╱cobweb   Kinda dusty in here                                    ║
 *   Kept by Alexandria   (Reading, Want to Read, Read, Favorites, Owned…: Add only)
 *
 * Covers stand face out (we only have fronts, not spines). A book lifts off the
 * shelf on hover, its neighbours make room, and after a moment the "about this
 * book" card opens (useBookPeek). The × on a cover takes it off the shelf (with
 * Undo); Add searches the catalogue (AddBooksDialog). An empty shelf has a
 * cobweb or some dust in it (EmptyNook).
 *
 * On your Reading shelf a book opens your page instead (PagePopover): rest on
 * it, press and hold it on a phone, or use the bookmark on its cover. On the
 * last page it offers to move the book to Read.
 */
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { LostInStacks } from "@/components/layout/LostInStacks";
import { Kicker } from "@/components/ui/Kicker";
import { BookPeek } from "@/components/books/BookPeek";
import { useBookPeek } from "@/components/books/useBookPeek";
import {
  addToShelf,
  fetchShelves,
  isOwnShelf,
  isStatusType,
  ReaderNotFoundError,
  removeFromShelf,
  SignedOutError,
  sortShelves,
  type Shelf,
  type ShelfItem,
  type ShelfWithBooks,
} from "@/lib/shelves";
import { AddBooksDialog } from "./AddBooksDialog";
import { Bookcase, ShelfRow } from "./Bookcase";
import { EmptyNook } from "./EmptyNook";
import { PagePopover, usePagePopover } from "./PagePopover";
import { ShelfFormDialog } from "./ShelfFormDialog";
import { ShelvesSkeleton } from "./ShelvesSkeleton";
import { UndoToast, type Toast } from "./UndoToast";
import styles from "./ShelvesPage.module.css";

type Load =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "missing" }
  | { state: "failed" }
  | { state: "ready"; shelves: ShelfWithBooks[] };

/** Your shelves; or, with `reader`, a read-only view of that reader's public ones */
export function ShelvesRoute({ reader }: { reader?: string } = {}) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ state: "loading" });
    fetchShelves(controller.signal, reader)
      .then((shelves) => setLoad({ state: "ready", shelves }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        setLoad({
          state: error instanceof SignedOutError ? "signed-out" : error instanceof ReaderNotFoundError ? "missing" : "failed",
        });
      });
    return () => controller.abort();
  }, [attempt, reader]);

  if (load.state === "loading") {
    return (
      <>
        <SiteHeader />
        <ShelvesSkeleton />
      </>
    );
  }
  if (load.state === "signed-out") {
    return (
      <>
        <SiteHeader />
        <LostInStacks
          kicker="Members only"
          title={reader ? `${reader}'s shelves are behind the reading-room door` : "Your shelves are behind the reading-room door"}
          body={
            reader
              ? "Sign in to browse other readers' shelves."
              : "Sign in to see the books you're reading, the ones you've finished and the shelves you've made."
          }
          action={{
            label: "Sign in",
            href: `/auth/sign-in?next=${encodeURIComponent(reader ? `/shelves/${reader}` : "/shelves")}`,
          }}
        />
      </>
    );
  }
  if (load.state === "missing") {
    return (
      <>
        <SiteHeader />
        <LostInStacks
          kicker="No such reader"
          title="These shelves aren't in the register"
          body="There's no reader by that name. The link may have a typo in it."
          action={{ label: "Back to Discover", href: "/discovery" }}
        />
      </>
    );
  }
  if (load.state === "failed") {
    return (
      <>
        <SiteHeader />
        <LostInStacks
          kicker="The stacks are stuck"
          title="We couldn't bring your shelves out"
          body="Something went wrong on our side. Your books are safe; try again in a moment."
          action={{ label: "Try again", onAction: () => setAttempt((n) => n + 1) }}
        />
      </>
    );
  }
  return <ShelvesPage initial={load.shelves} reader={reader} />;
}

type DialogState = { mode: "create" } | { mode: "edit"; shelf: ShelfWithBooks } | null;

/** How long a taken-down shelf takes to fold away (matches .shelf[data-leaving] in the CSS) */
const LEAVE_MS = 420;
/** How long a book takes to leave its shelf (matches .slot[data-leaving]) */
const BOOK_LEAVE_MS = 320;

/** Put a book on a shelf in the list; a status shelf takes it off the other status shelves, as the server does */
function withAdded(list: ShelfWithBooks[], shelfId: number, item: ShelfItem, at = 0): ShelfWithBooks[] {
  const target = list.find((s) => s.id === shelfId);
  if (!target) return list;
  const moves = isStatusType(target.shelf_type) && item.bookId;
  return list.map((s) => {
    if (s.id === shelfId) {
      if (s.books.some((b) => b.editionId === item.editionId)) return s;
      const books = [...s.books];
      books.splice(Math.min(at, books.length), 0, item);
      return { ...s, books };
    }
    if (moves && isStatusType(s.shelf_type)) return { ...s, books: s.books.filter((b) => b.bookId !== item.bookId) };
    return s;
  });
}

const withoutBook = (list: ShelfWithBooks[], shelfId: number, key: string) =>
  list.map((s) => (s.id === shelfId ? { ...s, books: s.books.filter((b) => b.key !== key) } : s));

export function ShelvesPage({ initial, reader }: { initial: ShelfWithBooks[]; reader?: string }) {
  // Someone else's library: look, don't touch
  const readOnly = !!reader;
  const [shelves, setShelves] = useState(initial);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [fresh, setFresh] = useState<number | null>(null);
  const [adding, setAdding] = useState<Shelf | null>(null);
  const [leavingBooks, setLeavingBooks] = useState<string[]>([]);
  const [notice, setNotice] = useState<Toast | null>(null);
  const noticeId = useRef(0);
  const peek = useBookPeek();
  const pages = usePagePopover();
  const closePages = pages.close;

  const say = useCallback((text: React.ReactNode, undo?: () => Promise<void>) => {
    noticeId.current += 1;
    setNotice({ id: noticeId.current, text, undo });
  }, []);
  const clearNotice = useCallback(() => setNotice(null), []);

  const onAdded = useCallback((shelf: Shelf, item: ShelfItem) => {
    setShelves((list) => withAdded(list, shelf.id, item));
  }, []);

  /** Take a book off a shelf: it leaves at once, and Undo puts it back where it was */
  const onRemove = useCallback(
    (shelf: ShelfWithBooks, book: ShelfItem) => {
      const at = shelf.books.findIndex((b) => b.key === book.key);
      peek.hide();
      closePages();
      setLeavingBooks((keys) => [...keys, book.key]);
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.setTimeout(() => {
        setShelves((list) => withoutBook(list, shelf.id, book.key));
        setLeavingBooks((keys) => keys.filter((k) => k !== book.key));
      }, reduce ? 0 : BOOK_LEAVE_MS);

      removeFromShelf(shelf.id, book.editionId)
        .then(() =>
          say(
            <>
              Took <em>{book.title}</em> off “{shelf.name}”
            </>,
            async () => {
              try {
                const item = await addToShelf(shelf.id, { edition_id: book.editionId });
                setShelves((list) => withAdded(list, shelf.id, item, at));
              } catch (err) {
                say(err instanceof Error ? err.message : "Couldn't put it back.");
                throw err;
              }
            }
          )
        )
        .catch((err) => {
          // Put it back where it was
          window.setTimeout(() => setShelves((list) => withAdded(list, shelf.id, book, at)), BOOK_LEAVE_MS + 20);
          say(err instanceof Error ? err.message : "Couldn't take that book off.");
        });
    },
    [peek, closePages, say]
  );

  /** Finished it: on to the Read shelf (the server takes it off Reading, and so do we) */
  const moveToRead = useCallback(
    async (book: ShelfItem) => {
      const read = shelves.find((s) => s.shelf_type === "Read");
      closePages();
      if (!read) return;
      try {
        const item = await addToShelf(read.id, { edition_id: book.editionId });
        setShelves((list) => withAdded(list, read.id, item));
        say(
          <>
            Moved <em>{book.title}</em> to “{read.name}”. Well read.
          </>
        );
      } catch (err) {
        say(err instanceof Error ? err.message : "Couldn't move it to Read.");
      }
    },
    [shelves, closePages, say]
  );

  const kept = useMemo(() => shelves.filter((s) => !isOwnShelf(s)), [shelves]);
  const own = useMemo(() => shelves.filter(isOwnShelf), [shelves]);
  const bookCount = useMemo(() => shelves.reduce((n, s) => n + s.books.length, 0), [shelves]);

  const onSaved = useCallback((saved: Shelf) => {
    setShelves((list) => {
      const existing = list.find((s) => s.id === saved.id);
      const next = existing
        ? list.map((s) => (s.id === saved.id ? { ...s, ...saved } : s))
        : [...list, { ...saved, books: [] }];
      return sortShelves(next);
    });
    setFresh(saved.id);
    setDialog(null);
  }, []);

  const onDeleted = useCallback((id: number) => {
    setDialog(null);
    setLeaving(id);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => {
      setShelves((list) => list.filter((s) => s.id !== id));
      setLeaving(null);
    }, reduce ? 0 : LEAVE_MS);
  }, []);

  // A new or edited shelf: bring it into view and let its label glint
  useEffect(() => {
    if (fresh == null) return;
    const el = document.getElementById(`shelf-${fresh}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    const t = window.setTimeout(() => setFresh(null), 1600);
    return () => window.clearTimeout(t);
  }, [fresh]);

  const openCreate = () => setDialog({ mode: "create" });

  return (
    <>
      <SiteHeader />
      <div className={styles.page} id="content">
        <header className={styles.band}>
          <Image src="/alexandria-library.jpg" alt="" aria-hidden fill priority sizes="100vw" className={styles.bandArt} />
          <div className={styles.bandInner}>
            <div>
              <Kicker on="band">The stacks</Kicker>
              <h1 className={styles.title}>{readOnly ? `${reader}'s library` : "Your library"}</h1>
              <p className={styles.counts}>
                {bookCount === 0
                  ? "Not a book on the shelves yet"
                  : `${bookCount} ${bookCount === 1 ? "book" : "books"} on ${shelves.length} ${shelves.length === 1 ? "shelf" : "shelves"}`}
              </p>
            </div>
            {!readOnly && (
              <button data-action="add" type="button" className={styles.newButton} onClick={openCreate}>
                <Plus aria-hidden />
                <span>New shelf</span>
              </button>
            )}
          </div>
        </header>

        <div className={styles.rooms}>
          <section className={styles.room} aria-labelledby="own-heading">
            <div className={styles.roomHead}>
              <div>
                <h2 id="own-heading" className={styles.roomTitle}>
                  {readOnly ? `Shelves ${reader} made` : "Shelves you made"}
                </h2>
                <p className={styles.roomNote}>
                  {readOnly
                    ? own.length
                      ? "Their own collections, named and arranged by them."
                      : `${reader} hasn't made a public shelf of their own yet.`
                    : own.length
                      ? "Yours to name, describe, keep private or take down."
                      : "Make one for a theme, a mood, a year of reading: anything you like."}
                </p>
              </div>
            </div>
            {(own.length > 0 || !readOnly) && (
            <Bookcase>
              {own.length ? (
                own.map((shelf, i) => (
                  <ShelfRow
                    key={shelf.id}
                    shelf={shelf}
                    index={i}
                    peek={peek}
                    onEdit={readOnly ? undefined : () => setDialog({ mode: "edit", shelf })}
                    onAdd={readOnly ? undefined : () => setAdding(shelf)}
                    onRemove={readOnly ? undefined : (book) => onRemove(shelf, book)}
                    leavingBooks={leavingBooks}
                    leaving={leaving === shelf.id}
                    fresh={fresh === shelf.id}
                  />
                ))
              ) : (
                <EmptyCase onCreate={openCreate} />
              )}
            </Bookcase>
            )}
          </section>

          <section className={styles.room} aria-labelledby="kept-heading">
            <div className={styles.roomHead}>
              <div>
                <h2 id="kept-heading" className={styles.roomTitle}>
                  Kept by Alexandria
                </h2>
                <p className={styles.roomNote}>
                  {readOnly
                    ? `These fill themselves as ${reader} marks books as reading, read, owned or loved.`
                    : "These fill themselves as you mark books as reading, read, owned or loved. You can add to them here too."}
                </p>
              </div>
            </div>
            <Bookcase>
              {kept.map((shelf, i) => (
                <ShelfRow
                  key={shelf.id}
                  shelf={shelf}
                  index={own.length + i}
                  peek={peek}
                  pages={!readOnly && shelf.shelf_type === "Reading" ? pages : undefined}
                  onAdd={readOnly ? undefined : () => setAdding(shelf)}
                  onRemove={readOnly ? undefined : (book) => onRemove(shelf, book)}
                  leavingBooks={leavingBooks}
                />
              ))}
            </Bookcase>
          </section>
        </div>
      </div>

      <BookPeek target={peek.target} id={peek.id} />
      <PagePopover controls={pages} onFinish={moveToRead} />
      <ShelfFormDialog
        open={dialog != null}
        shelf={dialog?.mode === "edit" ? dialog.shelf : null}
        bookCount={dialog?.mode === "edit" ? dialog.shelf.books.length : 0}
        onClose={() => setDialog(null)}
        onSaved={onSaved}
        onDeleted={onDeleted}
      />
      <AddBooksDialog shelf={adding} onClose={() => setAdding(null)} onAdded={onAdded} />
      {notice && <UndoToast key={notice.id} toast={notice} onGone={clearNotice} />}
    </>
  );
}

/** The case when you haven't made a shelf yet: one bare shelf, a cobweb, and a way to start */
function EmptyCase({ onCreate }: { onCreate: () => void }) {
  return (
    <section className={styles.shelf} aria-label="No shelves yet">
      <div className={styles.shelfInner}>
        <div className={styles.nook}>
          <EmptyNook scene="corner">
            <div className={styles.emptyCall}>
              <p className={styles.emptyText}>No shelves of your own yet</p>
              <button data-action="add" type="button" className={styles.emptyButton} onClick={onCreate}>
                <Plus aria-hidden />
                <span>Make your first shelf</span>
              </button>
            </div>
          </EmptyNook>
        </div>
        <div className={styles.plank} />
      </div>
    </section>
  );
}
