"use client";

/**
 * /club: the reading rooms.
 *
 *   ┌──────── green band: "Book clubs", how many you're in, [Start a club] ───────┐
 *   [search clubs by name, description, book or author]
 *   Your clubs       ┌──────────────────────┐  (two across)
 *                    │  the club's picture,  │  big: it's what catches the eye
 *                    │  edge to edge   [book]│  the current book stands on the
 *                    ├──────────────────────┤   picture's lower edge
 *                    │ The Night Owls 🔒     │
 *                    │ Reading *Dune*        │
 *                    │ 12 members            │
 *   Open to join     the other clubs you can see, three across
 *
 * Typing searches the server (GET /clubs/search/): public clubs and yours, by
 * name, description, or the book they're reading. Every card opens the club.
 */
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BellOff, Lock, Plus, Users } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { LostInStacks } from "@/components/layout/LostInStacks";
import { Kicker } from "@/components/ui/Kicker";
import { BookCover } from "@/components/books/BookCover";
import { SearchField } from "@/components/search/BookSearch";
import { joinAuthors } from "@/lib/books";
import { clubImage, fetchClubs, monogram, plural, searchClubs, SignedOutError, type ClubSummary } from "@/lib/clubs";
import { ClubFormDialog } from "../ClubFormDialog";
import { ReaderAvatar } from "../room/Social";
import { ClubsSkeleton } from "./ClubsSkeleton";
import styles from "./ClubsPage.module.css";

type Load =
  | { state: "loading" }
  | { state: "signed-out" }
  | { state: "failed" }
  | { state: "ready"; clubs: ClubSummary[] };

export function ClubsRoute() {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ state: "loading" });
    fetchClubs(controller.signal)
      .then((clubs) => setLoad({ state: "ready", clubs }))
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
        <ClubsSkeleton />
      </>
    );
  }
  if (load.state === "signed-out") {
    return (
      <>
        <SiteHeader />
        <LostInStacks
          kicker="Members only"
          title="The reading rooms are for members"
          body="Sign in to find a club, keep up with its schedule and join the discussion."
          action={{ label: "Sign in", href: "/auth/sign-in?next=/club" }}
        />
      </>
    );
  }
  if (load.state === "failed") {
    return (
      <>
        <SiteHeader />
        <LostInStacks
          kicker="The doors are stuck"
          title="We couldn't open the reading rooms"
          body="Something went wrong on our side. Try again in a moment."
          action={{ label: "Try again", onAction: () => setAttempt((n) => n + 1) }}
        />
      </>
    );
  }
  return <ClubsPage clubs={load.clubs} />;
}

type Search = { state: "idle" } | { state: "searching" } | { state: "done"; q: string; clubs: ClubSummary[] } | { state: "failed" };

function ClubsPage({ clubs }: { clubs: ClubSummary[] }) {
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState<Search>({ state: "idle" });

  const mine = useMemo(() => clubs.filter((c) => c.is_user_member), [clubs]);
  const others = useMemo(
    () => clubs.filter((c) => !c.is_user_member).sort((a, b) => b.member_count - a.member_count),
    [clubs]
  );
  const q = query.trim();

  // Ask the server a moment after typing stops
  useEffect(() => {
    if (!q) {
      setSearch({ state: "idle" });
      return;
    }
    const controller = new AbortController();
    setSearch((s) => (s.state === "done" ? s : { state: "searching" }));
    const timer = window.setTimeout(() => {
      searchClubs(q, controller.signal)
        .then((found) => setSearch({ state: "done", q, clubs: found }))
        .catch(() => !controller.signal.aborted && setSearch({ state: "failed" }));
    }, 220);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const searching = !!q;

  return (
    <>
      <SiteHeader />
      <div className={styles.page} id="content">
        <header className={styles.band}>
          <Image src="/alexandria-library.jpg" alt="" aria-hidden fill priority sizes="100vw" className={styles.bandArt} />
          <div className={styles.bandInner}>
            <div>
              <Kicker on="band">The reading rooms</Kicker>
              <h1 className={styles.title}>Book clubs</h1>
              <p className={styles.counts}>
                {mine.length
                  ? `You read with ${plural(mine.length, "club")}. ${others.length ? `${others.length} more ${others.length === 1 ? "is" : "are"} open to join.` : ""}`
                  : "Read one book together, on one schedule, and talk it over."}
              </p>
            </div>
            <button data-action="add" type="button" className={styles.newButton} onClick={() => setCreating(true)}>
              <Plus aria-hidden />
              <span>Start a club</span>
            </button>
          </div>
        </header>

        <div className={styles.rooms}>
          {clubs.length > 0 && (
            <SearchField
              size="lg"
              label="Search book clubs"
              placeholder="Search clubs by name, book or author"
              value={query}
              onChange={setQuery}
              className={styles.search}
            />
          )}

          {searching ? (
            <SearchResults search={search} query={q} />
          ) : (
            <>
              <section className={styles.room} aria-labelledby="mine-heading">
                <div className={styles.roomHead}>
                  <h2 id="mine-heading" className={styles.roomTitle}>
                    Your clubs
                  </h2>
                  {mine.length > 0 && <p className={styles.roomNote}>{plural(mine.length, "club")}</p>}
                </div>
                {mine.length ? (
                  <ul className={styles.mine}>
                    {mine.map((club, i) => (
                      <li key={club.id} style={{ "--i": i } as React.CSSProperties}>
                        <ClubCard club={club} wide />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className={styles.emptyRoom}>
                    <p className={styles.emptyTitle}>You haven&apos;t pulled up a chair yet</p>
                    <p className={styles.emptyBody}>
                      {others.length
                        ? "Join one of the clubs below, or start your own and bring your friends."
                        : "Start a club and bring your friends: pick a book, set a pace, talk it over."}
                    </p>
                  </div>
                )}
              </section>

              {(others.length > 0 || mine.length > 0) && (
                <section className={styles.room} aria-labelledby="open-heading">
                  <div className={styles.roomHead}>
                    <h2 id="open-heading" className={styles.roomTitle}>
                      Open to join
                    </h2>
                    {others.length > 0 && <p className={styles.roomNote}>Busiest first</p>}
                  </div>
                  {others.length ? (
                    <ul className={styles.open}>
                      {others.map((club, i) => (
                        <li key={club.id} style={{ "--i": i } as React.CSSProperties}>
                          <ClubCard club={club} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className={styles.quiet}>Every club in the halls is already yours. Kinda popular, huh?</p>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      </div>
      <ClubFormDialog open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

function SearchResults({ search, query }: { search: Search; query: string }) {
  if (search.state === "failed") {
    return (
      <p className={styles.noMatch} role="status">
        The card catalogue jammed.
        <span>We couldn&apos;t search the clubs just now. Try again in a moment.</span>
      </p>
    );
  }
  if (search.state !== "done") {
    return (
      <p className={styles.searchingNote} role="status">
        Checking the reading rooms for &ldquo;{query}&rdquo;…
      </p>
    );
  }
  if (!search.clubs.length) {
    return (
      <p className={styles.noMatch} role="status">
        No club in the halls goes by &ldquo;{search.q}&rdquo;.
        <span>Try a book or an author, or start that club yourself.</span>
      </p>
    );
  }
  return (
    <section className={styles.room} aria-labelledby="found-heading">
      <div className={styles.roomHead}>
        <h2 id="found-heading" className={styles.roomTitle}>
          Found in the halls
        </h2>
        <p className={styles.roomNote} role="status">
          {plural(search.clubs.length, "club")} for &ldquo;{search.q}&rdquo;
        </p>
      </div>
      <ul className={styles.open}>
        {search.clubs.map((club, i) => (
          <li key={club.id} style={{ "--i": i } as React.CSSProperties}>
            <ClubCard club={club} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ClubCard({ club, wide = false }: { club: ClubSummary; wide?: boolean }) {
  const book = club.book_details;
  const authors = book?.authors?.length ? joinAuthors(book.authors) : null;
  const picture = clubImage(club);
  return (
    <Link href={`/club/${club.id}`} className={styles.card} data-wide={wide || undefined}>
      <span className={styles.art} data-empty={!picture || undefined}>
        {picture ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={picture} alt="" loading="lazy" decoding="async" />
        ) : (
          <span className={styles.artMonogram} aria-hidden>
            {monogram(club.name)}
          </span>
        )}
        {club.is_private && (
          <span className={styles.private}>
            <Lock aria-hidden />
            Invite-only
          </span>
        )}
        {club.is_user_owner && wide && <span className={styles.yours}>Your club</span>}
      </span>
      <span className={styles.body}>
        {book && (
          <span className={styles.stand} aria-hidden>
            <BookCover src={book.cover_url} title={book.title} author={authors ?? undefined} className={styles.cover} />
          </span>
        )}
        <span className={styles.name}>{club.name}</span>
        <span className={styles.reading}>
          {book ? (
            <>
              Reading <em>{book.title}</em>
              {authors && <span className={styles.by}> · {authors}</span>}
            </>
          ) : (
            <span className={styles.by}>Choosing the next book</span>
          )}
        </span>
        {club.club_desc && <span className={styles.desc}>{club.club_desc}</span>}
        <span className={styles.footer}>
          {club.owner && (
            <span className={styles.owner}>
              <ReaderAvatar name={club.owner.username} src={club.owner.profile_pic} size={24} />
              <span className={styles.ownerName}>
                <span className={styles.ownerLabel}>Owner</span> {club.owner.username}
              </span>
            </span>
          )}
          <span className={styles.meta}>
            {club.is_muted && <BellOff role="img" aria-label="Muted" className={styles.muted} />}
            <Users aria-hidden />
            {plural(club.member_count, "member")}
          </span>
        </span>
      </span>
    </Link>
  );
}
