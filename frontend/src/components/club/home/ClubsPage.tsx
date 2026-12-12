"use client";

/**
 * /club: the reading rooms.
 *
 *   ┌──────── green band: "Book clubs", how many you're in, [Start a club] ───────┐
 *   [search clubs by name, description or book]
 *   Your clubs       [cover] ◈ The Night Owls 🔒        (wide cards, two across)
 *                            Reading *Dune* · Frank Herbert
 *                            Slow reads, long talks…    12 members
 *   Open to join     the other clubs you can see, three across
 *
 * Every card opens the club. The current book leans out of its card on hover.
 */
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Lock, Plus, Users } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { LostInStacks } from "@/components/layout/LostInStacks";
import { BookCover } from "@/components/books/BookCover";
import { SearchField } from "@/components/search/BookSearch";
import { joinAuthors } from "@/lib/books";
import { fetchClubs, plural, SignedOutError, type ClubSummary } from "@/lib/clubs";
import { ClubCrest } from "../ClubCrest";
import { ClubFormDialog } from "../ClubFormDialog";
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

function matches(club: ClubSummary, q: string) {
  if (!q) return true;
  const book = club.book_details;
  return [club.name, club.club_desc, book?.title, ...(book?.authors ?? [])].some((field) =>
    (field || "").toLowerCase().includes(q)
  );
}

function ClubsPage({ clubs }: { clubs: ClubSummary[] }) {
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  const mine = useMemo(() => clubs.filter((c) => c.is_user_member), [clubs]);
  const others = useMemo(
    () => clubs.filter((c) => !c.is_user_member).sort((a, b) => b.member_count - a.member_count),
    [clubs]
  );
  const q = query.trim().toLowerCase();
  const shownMine = mine.filter((c) => matches(c, q));
  const shownOthers = others.filter((c) => matches(c, q));
  const searching = !!q;

  return (
    <>
      <SiteHeader />
      <div className={styles.page} id="content">
        <header className={styles.band}>
          <Image src="/alexandria-library.jpg" alt="" aria-hidden fill priority sizes="100vw" className={styles.bandArt} />
          <div className={styles.bandInner}>
            <div>
              <h1 className={styles.title}>Book clubs</h1>
              <p className={styles.counts}>
                {mine.length
                  ? `You read with ${plural(mine.length, "club")}. ${others.length ? `${others.length} more ${others.length === 1 ? "is" : "are"} open to join.` : ""}`
                  : "Read one book together, on one schedule, and talk it over."}
              </p>
            </div>
            <button type="button" className={styles.newButton} onClick={() => setCreating(true)}>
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
              placeholder="Search clubs by name, description or book"
              value={query}
              onChange={setQuery}
              className={styles.search}
            />
          )}

          {searching && shownMine.length === 0 && shownOthers.length === 0 ? (
            <p className={styles.noMatch} role="status">
              No club in the halls goes by &ldquo;{query.trim()}&rdquo;.
              <span>Try a book or an author, or start that club yourself.</span>
            </p>
          ) : (
            <>
              {(shownMine.length > 0 || !searching) && (
                <section className={styles.room} aria-labelledby="mine-heading">
                  <div className={styles.roomHead}>
                    <h2 id="mine-heading" className={styles.roomTitle}>
                      Your clubs
                    </h2>
                    {mine.length > 0 && <p className={styles.roomNote}>{plural(shownMine.length, "club")}</p>}
                  </div>
                  {shownMine.length ? (
                    <ul className={styles.mine}>
                      {shownMine.map((club, i) => (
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
              )}

              {(shownOthers.length > 0 || (!searching && others.length === 0 && mine.length > 0)) && (
                <section className={styles.room} aria-labelledby="open-heading">
                  <div className={styles.roomHead}>
                    <h2 id="open-heading" className={styles.roomTitle}>
                      Open to join
                    </h2>
                    {others.length > 0 && <p className={styles.roomNote}>Busiest first</p>}
                  </div>
                  {shownOthers.length ? (
                    <ul className={styles.open}>
                      {shownOthers.map((club, i) => (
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

function ClubCard({ club, wide = false }: { club: ClubSummary; wide?: boolean }) {
  const book = club.book_details;
  const authors = book?.authors?.length ? joinAuthors(book.authors) : null;
  return (
    <Link href={`/club/${club.id}`} className={styles.card} data-wide={wide || undefined}>
      <span className={styles.stand} data-empty={!book || undefined}>
        {book ? (
          <BookCover src={book.cover_url} title={book.title} author={authors ?? undefined} className={styles.cover} />
        ) : (
          <span className={styles.noBook} aria-hidden />
        )}
      </span>
      <span className={styles.body}>
        <span className={styles.nameRow}>
          <ClubCrest club={club} size={wide ? 40 : 34} />
          <span className={styles.name}>{club.name}</span>
          {club.is_private && (
            <span className={styles.private} title="Invite-only">
              <Lock aria-hidden />
              <span className={styles.srOnly}>Invite-only</span>
            </span>
          )}
        </span>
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
        <span className={styles.meta}>
          <Users aria-hidden />
          {plural(club.member_count, "member")}
        </span>
      </span>
    </Link>
  );
}
