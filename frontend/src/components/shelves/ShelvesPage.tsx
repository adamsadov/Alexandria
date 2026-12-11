"use client";

/**
 * /shelves: the reader's library as bookcases.
 *
 *   ┌──────────── green band: "Your library", counts, New shelf ─────────────┐
 *   Kept by Alexandria   (Reading, Want to Read, Read, Favorites, Owned…)
 *   ╔═══════════════════════════════════════════════════════════════════════╗
 *   ║  [cover] [cover] [cover] …                     (scrolls sideways)     ║
 *   ║▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀║
 *   ║  [brass label: Reading · 3 books]                                     ║
 *   ║  ╱cobweb   Nothing on this shelf yet                                  ║
 *   Shelves you made  [+ New shelf]   (same case; labels have an edit button)
 *
 * Covers stand face out (we only have fronts, not spines). A book lifts off the
 * shelf on hover, its neighbours make room, and after a moment the "about this
 * book" card opens (useBookPeek). An empty shelf has a cobweb in its corner.
 */
import Image from "next/image";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Lock, Pencil, Plus } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { LostInStacks } from "@/components/layout/LostInStacks";
import { BookPeek } from "@/components/books/BookPeek";
import { ShelfBook } from "@/components/books/ShelfBook";
import { useBookPeek, type BookPeekControls } from "@/components/books/useBookPeek";
import {
  fetchShelves,
  isOwnShelf,
  KEPT_NOTES,
  SignedOutError,
  sortShelves,
  type Shelf,
  type ShelfWithBooks,
} from "@/lib/shelves";
import { ShelfFormDialog } from "./ShelfFormDialog";
import { ShelvesSkeleton } from "./ShelvesSkeleton";
import styles from "./ShelvesPage.module.css";

type Load =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "failed" }
  | { state: "ready"; shelves: ShelfWithBooks[] };

export function ShelvesRoute() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ state: "loading" });
    fetchShelves(controller.signal)
      .then((shelves) => setLoad({ state: "ready", shelves }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        setLoad({ state: error instanceof SignedOutError ? "signed-out" : "failed" });
      });
    return () => controller.abort();
  }, [attempt]);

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
          title="Your shelves are behind the reading-room door"
          body="Sign in to see the books you're reading, the ones you've finished and the shelves you've made."
          action={{ label: "Sign in", href: "/auth/sign-in?next=/shelves" }}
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
  return <ShelvesPage initial={load.shelves} />;
}

type DialogState = { mode: "create" } | { mode: "edit"; shelf: ShelfWithBooks } | null;

/** How long a taken-down shelf takes to fold away (matches .leaving in the CSS) */
const LEAVE_MS = 420;

export function ShelvesPage({ initial }: { initial: ShelfWithBooks[] }) {
  const [shelves, setShelves] = useState(initial);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [leaving, setLeaving] = useState<number | null>(null);
  const [fresh, setFresh] = useState<number | null>(null);
  const peek = useBookPeek();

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
              <h1 className={styles.title}>Your library</h1>
              <p className={styles.counts}>
                {bookCount === 0
                  ? "Not a book on the shelves yet"
                  : `${bookCount} ${bookCount === 1 ? "book" : "books"} on ${shelves.length} ${shelves.length === 1 ? "shelf" : "shelves"}`}
              </p>
            </div>
            <button type="button" className={styles.newButton} onClick={openCreate}>
              <Plus aria-hidden />
              <span>New shelf</span>
            </button>
          </div>
        </header>

        <div className={styles.rooms}>
          <section className={styles.room} aria-labelledby="kept-heading">
            <div className={styles.roomHead}>
              <div>
                <h2 id="kept-heading" className={styles.roomTitle}>
                  Kept by Alexandria
                </h2>
                <p className={styles.roomNote}>
                  These fill themselves as you mark books as reading, read, owned or loved.
                </p>
              </div>
            </div>
            <Bookcase>
              {kept.map((shelf, i) => (
                <ShelfRow key={shelf.id} shelf={shelf} index={i} peek={peek} />
              ))}
            </Bookcase>
          </section>

          <section className={styles.room} aria-labelledby="own-heading">
            <div className={styles.roomHead}>
              <div>
                <h2 id="own-heading" className={styles.roomTitle}>
                  Shelves you made
                </h2>
                <p className={styles.roomNote}>
                  {own.length
                    ? "Yours to name, describe, keep private or take down."
                    : "Make one for a theme, a mood, a year of reading: anything you like."}
                </p>
              </div>
              <button type="button" className={styles.ghostButton} onClick={openCreate}>
                <Plus aria-hidden />
                <span>New shelf</span>
              </button>
            </div>
            <Bookcase>
              {own.length ? (
                own.map((shelf, i) => (
                  <ShelfRow
                    key={shelf.id}
                    shelf={shelf}
                    index={i}
                    peek={peek}
                    onEdit={() => setDialog({ mode: "edit", shelf })}
                    leaving={leaving === shelf.id}
                    fresh={fresh === shelf.id}
                  />
                ))
              ) : (
                <EmptyCase onCreate={openCreate} />
              )}
            </Bookcase>
          </section>
        </div>
      </div>

      <BookPeek target={peek.target} id={peek.id} />
      <ShelfFormDialog
        open={dialog != null}
        shelf={dialog?.mode === "edit" ? dialog.shelf : null}
        bookCount={dialog?.mode === "edit" ? dialog.shelf.books.length : 0}
        onClose={() => setDialog(null)}
        onSaved={onSaved}
        onDeleted={onDeleted}
      />
    </>
  );
}

function Bookcase({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.case}>
      <div className={styles.cornice} aria-hidden />
      <div className={styles.shelves}>{children}</div>
      <div className={styles.plinth} aria-hidden />
    </div>
  );
}

function ShelfRow({
  shelf,
  index,
  peek,
  onEdit,
  leaving = false,
  fresh = false,
}: {
  shelf: ShelfWithBooks;
  index: number;
  peek: BookPeekControls;
  onEdit?: () => void;
  leaving?: boolean;
  fresh?: boolean;
}) {
  const labelId = useId();
  const row = useRef<HTMLUListElement>(null);
  const [overflow, setOverflow] = useState(false);
  const note = isOwnShelf(shelf) ? shelf.shelf_desc : KEPT_NOTES[shelf.shelf_type];
  const count = shelf.books.length;

  // Fade the far edge only when there are more books than fit
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const check = () => setOverflow(el.scrollWidth - el.clientWidth - el.scrollLeft > 4);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    el.addEventListener("scroll", check, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", check);
    };
  }, [count]);

  return (
    <section
      id={`shelf-${shelf.id}`}
      className={styles.shelf}
      aria-labelledby={labelId}
      style={{ "--row": index } as React.CSSProperties}
      data-leaving={leaving || undefined}
      data-fresh={fresh || undefined}
    >
      <div className={styles.shelfInner}>
        <div className={styles.nook} data-overflow={overflow || undefined}>
          {count ? (
            <ul className={styles.row} ref={row} aria-label={`Books on ${shelf.name}`}>
              {shelf.books.map((book, i) => (
                <li key={book.key} className={styles.slot} style={{ "--i": Math.min(i, 12) } as React.CSSProperties}>
                  <ShelfBook book={book} peek={peek} caption={false} priority={index < 2 && i < 6} />
                </li>
              ))}
            </ul>
          ) : (
            <div className={styles.empty}>
              <Cobweb />
              <p className={styles.emptyText}>Nothing on this shelf yet</p>
            </div>
          )}
        </div>

        <div className={styles.plank}>
          <div className={styles.label}>
            <span className={styles.plate}>
              {shelf.is_private && <Lock className={styles.plateLock} aria-label="Private" />}
              <span id={labelId} className={styles.plateName}>
                {shelf.name}
              </span>
            </span>
            <span className={styles.count}>
              {count} {count === 1 ? "book" : "books"}
            </span>
            {note && <span className={styles.note}>{note}</span>}
          </div>
          {onEdit && (
            <button type="button" className={styles.edit} onClick={onEdit} aria-label={`Edit ${shelf.name}`}>
              <Pencil aria-hidden />
              <span>Edit</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/** The case when you haven't made a shelf yet: one bare shelf, a cobweb, and a way to start */
function EmptyCase({ onCreate }: { onCreate: () => void }) {
  return (
    <section className={styles.shelf} aria-label="No shelves yet">
      <div className={styles.shelfInner}>
        <div className={styles.nook}>
          <div className={styles.empty}>
            <Cobweb />
            <div className={styles.emptyCall}>
              <p className={styles.emptyText}>No shelves of your own yet</p>
              <button type="button" className={styles.emptyButton} onClick={onCreate}>
                <Plus aria-hidden />
                <span>Make your first shelf</span>
              </button>
            </div>
          </div>
        </div>
        <div className={styles.plank} />
      </div>
    </section>
  );
}

/** A single cobweb in the shelf's top-left corner: threads out from the corner, sagging rings between them */
function Cobweb() {
  const R = 74;
  const angles = [4, 22, 42, 62, 82]; // degrees from the top edge, round to the side wall
  const spokes = angles.map((a) => {
    const rad = (a * Math.PI) / 180;
    return { x: Math.cos(rad), y: Math.sin(rad) };
  });
  const rings = [0.3, 0.52, 0.74, 0.95];
  return (
    <svg className={styles.cobweb} viewBox="0 0 80 80" aria-hidden>
      {spokes.map((s, i) => (
        <line key={`s${i}`} pathLength={1} className={styles.thread} x1="0" y1="0" x2={s.x * R} y2={s.y * R} style={{ "--d": i } as React.CSSProperties} />
      ))}
      {rings.map((r, j) => {
        // each ring sags a little toward the corner between two threads
        const d = spokes
          .map((s, i) => {
            const x = s.x * R * r;
            const y = s.y * R * r;
            if (i === 0) return `M ${x.toFixed(1)} ${y.toFixed(1)}`;
            const p = spokes[i - 1];
            const mx = ((p.x + s.x) / 2) * R * r * 0.86;
            const my = ((p.y + s.y) / 2) * R * r * 0.86;
            return `Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(" ");
        return <path key={`r${j}`} pathLength={1} className={styles.ring} d={d} style={{ "--d": j + 3 } as React.CSSProperties} />;
      })}
      {/* one loose strand hanging down */}
      <path pathLength={1} className={styles.strand} d="M 40.7 36.6 q 2.5 11 -0.5 22" />
      <circle className={styles.dew} cx="40.2" cy="58.6" r="1.4" />
    </svg>
  );
}
