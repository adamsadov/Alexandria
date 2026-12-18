"use client";

/**
 * Book clubs on the book page (not on edition pages):
 *
 * (Your page in the book, with or without a club, is YourPage.)
 *
 * ClubsReading: the clubs (that you can see) reading it right now.
 *   GET  /api/bookclubs/books/<book_id>/book-clubs/   (signed in only)
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Lock, Users } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useSession } from "@/lib/session";
import styles from "./Clubs.module.css";

type Club = {
  id: number;
  name: string;
  description?: string | null;
  member_count: number;
  is_private: boolean;
  club_image?: string | null;
  is_member?: boolean;
};

const SHOWN = 3;

export function ClubsReading({ bookId }: { bookId: string }) {
  const { isLoaded, isAuthenticated } = useSession();
  const pathname = usePathname();
  const [clubs, setClubs] = useState<Club[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);

  useEffect(() => {
    if (!isLoaded || !isAuthenticated) return;
    const controller = new AbortController();
    apiFetch(`/api/bookclubs/books/${encodeURIComponent(bookId)}/book-clubs/`, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((data) => setClubs(Array.isArray(data) ? data : []))
      .catch((err) => {
        if (err.name !== "AbortError") setFailed(true);
      });
    return () => controller.abort();
  }, [isLoaded, isAuthenticated, bookId]);

  const visible = all ? clubs ?? [] : (clubs ?? []).slice(0, SHOWN);

  return (
    <section className={styles.card} aria-labelledby="clubs-heading">
      <h2 id="clubs-heading" className={styles.cardTitle}>
        Clubs reading this
      </h2>

      {isLoaded && !isAuthenticated ? (
        <p className={styles.quiet}>
          <Link href={`/auth/sign-in?next=${encodeURIComponent(pathname)}`} className={styles.inlineLink}>
            Sign in
          </Link>{" "}
          to see which clubs are reading it.
        </p>
      ) : failed ? (
        <p className={styles.quiet}>The clubs didn&apos;t load.</p>
      ) : clubs === null ? (
        <div className={styles.skeleton} aria-hidden>
          <span />
          <span />
        </div>
      ) : clubs.length === 0 ? (
        <p className={styles.quiet}>No club is reading it yet. Yours could be the first.</p>
      ) : (
        <ul className={styles.clubs}>
          {visible.map((club, i) => (
            <li key={club.id} style={{ "--i": i } as React.CSSProperties}>
              <Link href={`/club/${club.id}`} className={styles.club}>
                <ClubBadge club={club} />
                <span className={styles.clubText}>
                  <span className={styles.clubName}>
                    {club.name}
                    {club.is_private && <Lock aria-label="Private club" />}
                  </span>
                  <span className={styles.clubMeta}>
                    <Users aria-hidden /> {club.member_count} {club.member_count === 1 ? "member" : "members"}
                    {club.is_member && <em>You&apos;re in it</em>}
                  </span>
                </span>
                <ArrowRight aria-hidden className={styles.arrow} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {clubs && clubs.length > SHOWN && (
        <button type="button" className={styles.inlineButton} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${clubs.length}`}
        </button>
      )}

      {isAuthenticated && (
        <Link href="/club" className={styles.start}>
          Start a club around this book
        </Link>
      )}
    </section>
  );
}

function ClubBadge({ club }: { club: Club }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={styles.badge} aria-hidden>
      {club.club_image && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element -- club images come from storage URLs
        <img src={club.club_image} alt="" onError={() => setFailed(true)} />
      ) : (
        club.name.slice(0, 2).toUpperCase()
      )}
    </span>
  );
}
