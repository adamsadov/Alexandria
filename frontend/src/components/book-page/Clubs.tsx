"use client";

/**
 * Book clubs on the book page (not on edition pages):
 *
 * ClubProgress: if you're reading this book with a club, where you are in it,
 *   and a quick way to move your bookmark.
 *   GET  /api/auth/books/<book_id>/progress/
 *   POST /api/bookclubs/clubs/<club_id>/progress/update/
 *
 * ClubsReading: the clubs (that you can see) reading it right now.
 *   GET  /api/bookclubs/books/<book_id>/book-clubs/   (signed in only)
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Lock, Minus, Plus, Users } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useSession } from "@/lib/session";
import styles from "./Clubs.module.css";

type Progress = {
  club: { id: number; name: string };
  current_page: number;
  total_pages: number | null;
  reading_status: string;
};

export function ClubProgress({ bookId }: { bookId: string }) {
  const { isLoaded, isAuthenticated } = useSession();
  const [progress, setProgress] = useState<Progress | null>(null);
  const [editing, setEditing] = useState(false);
  const [page, setPage] = useState(0);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isLoaded || !isAuthenticated) return;
    const controller = new AbortController();
    apiFetch(`/api/auth/books/${encodeURIComponent(bookId)}/progress/`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.reading) {
          setProgress({
            club: data.club,
            current_page: data.current_page || 0,
            total_pages: data.total_pages || null,
            reading_status: data.reading_status,
          });
          setPage(data.current_page || 0);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [isLoaded, isAuthenticated, bookId]);

  if (!progress) return null;

  const total = progress.total_pages;
  const share = total ? Math.min(progress.current_page / total, 1) : 0;
  const done = progress.reading_status === "Completed";

  const save = async () => {
    const next = total ? Math.min(Math.max(page, 0), total) : Math.max(page, 0);
    if (next === progress.current_page) {
      setEditing(false);
      return;
    }
    setSaving(true);
    setFailed(false);
    const status = total && next >= total ? "Completed" : progress.reading_status === "Not Started" ? "Reading" : progress.reading_status;
    const r = await apiFetch(`/api/bookclubs/clubs/${progress.club.id}/progress/update/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reading_status: status, current_page: next }),
    });
    setSaving(false);
    if (!r.ok) {
      setFailed(true);
      return;
    }
    const data = await r.json();
    setProgress({ ...progress, current_page: data.current_page, reading_status: data.reading_status });
    setEditing(false);
  };

  return (
    <section className={styles.progress} aria-labelledby="club-progress-heading">
      <div className={styles.progressHead}>
        <h2 id="club-progress-heading" className={styles.progressTitle}>
          Reading with{" "}
          <Link href={`/club/${progress.club.id}`} className={styles.clubLink}>
            {progress.club.name}
          </Link>
        </h2>
        {!done && !editing && (
          <button type="button" className={styles.small} onClick={() => setEditing(true)}>
            Update page
          </button>
        )}
      </div>

      <div
        className={styles.track}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total ?? undefined}
        aria-valuenow={progress.current_page}
        aria-label="Your progress"
      >
        <span style={{ "--w": share } as React.CSSProperties} />
      </div>
      <p className={styles.progressMeta}>
        {done ? (
          "Finished. Well read."
        ) : (
          <>
            Page {progress.current_page}
            {total ? ` of ${total}` : ""}
            {total ? <span>{Math.round(share * 100)}%</span> : null}
          </>
        )}
      </p>

      {editing && (
        <div className={styles.stepper}>
          <button type="button" aria-label="One page back" onClick={() => setPage((p) => Math.max(p - 1, 0))}>
            <Minus aria-hidden />
          </button>
          <label className={styles.pageField}>
            <span className={styles.srOnly}>Page you&apos;re on</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={total ?? undefined}
              value={page}
              onChange={(e) => setPage(Number(e.target.value) || 0)}
            />
            {total ? <span>/ {total}</span> : null}
          </label>
          <button type="button" aria-label="One page on" onClick={() => setPage((p) => (total ? Math.min(p + 1, total) : p + 1))}>
            <Plus aria-hidden />
          </button>
          <button type="button" className={styles.save} onClick={save} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </button>
          <button
            type="button"
            className={styles.cancel}
            onClick={() => {
              setPage(progress.current_page);
              setEditing(false);
            }}
          >
            Cancel
          </button>
          {failed && (
            <p className={styles.error} role="alert">
              That didn&apos;t save. Try again?
            </p>
          )}
        </div>
      )}
    </section>
  );
}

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
