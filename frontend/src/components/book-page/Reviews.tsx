"use client";

/**
 * Reviews of a book: the average and how the stars are spread, your own
 * review (write, edit, delete), and everyone else's, newest first by default.
 *
 * API (all keyed on the Open Library work id):
 *   GET  /api/reviews/book_stats/?book_id=      average, count, spread
 *   GET  /api/reviews/my_book_review/?book_id=  yours (204 if none, 401 signed out)
 *   GET  /api/reviews/other_reviews/?book_id=&sort_by=&sort_order=&rating=
 *   POST /api/reviews/   PUT/DELETE /api/reviews/<id>/   POST /api/reviews/<id>/flag/
 */
import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Flag, PenLine, Star, Trash2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { Dropdown } from "@/components/ui/Dropdown";
import { useSession } from "@/lib/session";
import styles from "./Reviews.module.css";

type Review = {
  id: number;
  user: number;
  user_username: string;
  user_profile_pic?: string | null;
  content: string;
  rating: number | string;
  created_on: string;
};

type Stats = { average_rating: string | number | null; review_count: number; rating_distribution: Record<string, number> };

const PAGE = 5;
const WORDS = ["", "Not for me", "It was all right", "Liked it", "Really liked it", "Loved it"];
const SORTS = [
  { value: "created_on-desc", label: "Newest" },
  { value: "created_on-asc", label: "Oldest" },
  { value: "rating-desc", label: "Highest rated" },
  { value: "rating-asc", label: "Lowest rated" },
];

const starsLabel = (n: number) => (n === 1 ? "1 star" : `${n} stars`);

/** whole stars, bucketed the way book_stats counts them (3.5 counts as 3) */
const starsOf = (rating: number | string) => Math.floor(Number(rating));

const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

export function Reviews({ bookId }: { bookId: string }) {
  const { isLoaded, isAuthenticated } = useSession();
  const pathname = usePathname();
  const [stats, setStats] = useState<Stats | null>(null);
  const [mine, setMine] = useState<Review | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [others, setOthers] = useState<Review[] | null>(null);
  const [othersFailed, setOthersFailed] = useState(false);
  const [sort, setSort] = useState("created_on-desc");
  const [stars, setStars] = useState(0);
  const [shown, setShown] = useState(PAGE);

  const loadStats = useCallback(async () => {
    const r = await apiFetch(`/api/reviews/book_stats/?book_id=${encodeURIComponent(bookId)}`);
    if (r.ok) setStats(await r.json());
  }, [bookId]);

  const loadOthers = useCallback(async () => {
    const [sortBy, order] = sort.split("-");
    const params = new URLSearchParams({ book_id: bookId, sort_by: sortBy, sort_order: order });
    if (stars) params.set("rating", String(stars));
    try {
      const r = await apiFetch(`/api/reviews/other_reviews/?${params}`);
      if (!r.ok) throw new Error(String(r.status));
      const data = await r.json();
      setOthers(Array.isArray(data) ? data : data.results ?? []);
      setOthersFailed(false);
    } catch {
      setOthersFailed(true);
    }
  }, [bookId, sort, stars]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    if (!isLoaded) return;
    loadOthers();
  }, [isLoaded, isAuthenticated, loadOthers]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isAuthenticated) {
      setMine(null);
      return;
    }
    apiFetch(`/api/reviews/my_book_review/?book_id=${encodeURIComponent(bookId)}`)
      .then(async (r) => setMine(r.status === 200 ? await r.json() : null))
      .catch(() => setMine(null));
  }, [isLoaded, isAuthenticated, bookId]);

  const saved = (review: Review | null) => {
    setMine(review);
    setEditing(false);
    loadStats();
  };

  const count = stats?.review_count ?? 0;
  // Counts for the filter: everyone's, minus your own review (the list leaves it out)
  const othersAt = (n: number) =>
    Math.max(0, (stats?.rating_distribution?.[n] ?? 0) - (mine && starsOf(mine.rating) === n ? 1 : 0));
  const othersTotal = [1, 2, 3, 4, 5].reduce((sum, n) => sum + othersAt(n), 0);
  const ratingOptions = [
    { value: 0, label: "Any rating", meta: stats ? String(othersTotal) : undefined },
    ...[5, 4, 3, 2, 1].map((n) => ({ value: n, label: starsLabel(n), meta: stats ? String(othersAt(n)) : undefined })),
  ];
  const average = stats?.average_rating != null ? Number(stats.average_rating) : 0;
  const visible = (others ?? []).slice(0, shown);

  return (
    <section className={styles.reviews} aria-labelledby="reviews-heading">
      <h2 id="reviews-heading" className={styles.heading}>
        Reviews
      </h2>

      <div className={styles.top}>
        <RatingSummary
          average={average}
          count={count}
          spread={stats?.rating_distribution}
          selected={stars}
          onPick={(n) => {
            setStars(n === stars ? 0 : n);
            setShown(PAGE);
            document.getElementById("other-reviews")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        />

        <div className={styles.mine}>
          <h3 className={styles.subheading}>Your review</h3>
          {!isLoaded || (isAuthenticated && mine === undefined) ? (
            <div className={styles.cardSkeleton} aria-hidden />
          ) : !isAuthenticated ? (
            <div className={styles.signIn}>
              <p>Every scholar may leave a note in the margins.</p>
              <Link href={`/auth/sign-in?next=${encodeURIComponent(pathname)}`} className={styles.primary}>
                Sign in to write a review
              </Link>
            </div>
          ) : mine && !editing ? (
            <MyReview review={mine} onEdit={() => setEditing(true)} onDeleted={() => saved(null)} />
          ) : (
            <ReviewForm
              bookId={bookId}
              initial={editing ? mine ?? null : null}
              onSaved={saved}
              onCancel={editing ? () => setEditing(false) : undefined}
            />
          )}
        </div>
      </div>

      <div id="other-reviews" className={styles.othersHead}>
        <h3 className={styles.subheading}>What other readers said</h3>
        <div className={styles.filters}>
          <Dropdown
            label="Sort reviews"
            value={sort}
            options={SORTS}
            onChange={(v) => {
              setSort(v);
              setShown(PAGE);
            }}
          />
          <Dropdown
            label="Minimum rating"
            value={stars}
            options={ratingOptions}
            align="end"
            onChange={(v) => {
              setStars(v);
              setShown(PAGE);
            }}
          />
        </div>
      </div>

      {othersFailed ? (
        <p className={styles.quiet}>
          The reviews didn&apos;t load.{" "}
          <button type="button" className={styles.link} onClick={loadOthers}>
            Try again
          </button>
        </p>
      ) : others === null ? (
        <div className={styles.list} aria-busy="true">
          {[0, 1].map((i) => (
            <div key={i} className={styles.cardSkeleton} />
          ))}
        </div>
      ) : others.length === 0 ? (
        <p className={styles.quiet}>
          {stars
            ? `No one else has given it ${starsLabel(stars).replace(/^1 /, "one ")} yet.`
            : "No one else has written about this one yet. The margins are yours."}
        </p>
      ) : (
        <>
          <ul className={styles.list}>
            {visible.map((review, i) => (
              <li key={review.id} style={{ "--i": i % PAGE } as React.CSSProperties}>
                <ReviewCard review={review} />
              </li>
            ))}
          </ul>
          {others.length > shown && (
            <button type="button" className={styles.more} onClick={() => setShown((n) => n + PAGE)}>
              Show more reviews ({others.length - shown} more)
            </button>
          )}
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------ summary */

function RatingSummary({
  average,
  count,
  spread,
  selected,
  onPick,
}: {
  average: number;
  count: number;
  spread?: Record<string, number>;
  selected: number;
  onPick: (stars: number) => void;
}) {
  return (
    <div className={styles.summary}>
      <p className={styles.average}>{count ? average.toFixed(1) : "—"}</p>
      <Stars value={count ? average : 0} size="md" />
      <p className={styles.count}>
        {count === 0 ? "No ratings yet" : `${count} ${count === 1 ? "rating" : "ratings"}`}
      </p>
      <ul className={styles.bars} aria-label="Ratings by stars">
        {[5, 4, 3, 2, 1].map((n, i) => {
          const value = spread?.[n] ?? 0;
          const share = count ? value / count : 0;
          return (
            <li key={n}>
              <button
                type="button"
                className={styles.barRow}
                aria-pressed={selected === n}
                aria-label={`${starsLabel(n)}: ${value}. ${selected === n ? "Showing only these; press to show all" : "Show only these"}`}
                onClick={() => onPick(n)}
              >
                <span className={styles.barLabel}>{n}</span>
                <span className={styles.bar}>
                  <span style={{ "--w": share, "--i": i } as React.CSSProperties} />
                </span>
                <span className={styles.barCount}>{value}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Stars({ value, size = "sm" }: { value: number; size?: "sm" | "md" }) {
  return (
    <span className={styles.stars} data-size={size} role="img" aria-label={`${value.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={styles.star} style={{ "--fill": Math.max(0, Math.min(1, value - n + 1)) } as React.CSSProperties}>
          <Star aria-hidden />
          <Star aria-hidden />
        </span>
      ))}
    </span>
  );
}

/* ------------------------------------------------------------ yours */

function MyReview({ review, onEdit, onDeleted }: { review: Review; onEdit: () => void; onDeleted: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const remove = async () => {
    setDeleting(true);
    const r = await apiFetch(`/api/reviews/${review.id}/`, { method: "DELETE" });
    setDeleting(false);
    if (r.ok || r.status === 404) onDeleted();
  };

  return (
    <article className={styles.myCard}>
      <div className={styles.cardHead}>
        <Stars value={Number(review.rating)} />
        <span className={styles.date}>{dateLabel(review.created_on)}</span>
      </div>
      {review.content ? <Expandable text={review.content} /> : <p className={styles.quiet}>A rating, no words.</p>}
      <div className={styles.cardActions}>
        {confirming ? (
          <>
            <span className={styles.confirmText}>Delete your review?</span>
            <button data-danger="solid" type="button" className={styles.danger} onClick={remove} disabled={deleting}>
              {deleting ? "Deleting…" : "Delete"}
            </button>
            <button type="button" className={styles.link} onClick={() => setConfirming(false)}>
              Keep it
            </button>
          </>
        ) : (
          <>
            <button data-action="edit" type="button" className={styles.ghost} onClick={onEdit}>
              <PenLine aria-hidden /> Edit
            </button>
            <button data-action="delete" data-danger="soft" type="button" className={styles.ghost} onClick={() => setConfirming(true)}>
              <Trash2 aria-hidden /> Delete
            </button>
          </>
        )}
      </div>
    </article>
  );
}

function ReviewForm({
  bookId,
  initial,
  onSaved,
  onCancel,
}: {
  bookId: string;
  initial: Review | null;
  onSaved: (review: Review) => void;
  onCancel?: () => void;
}) {
  const [rating, setRating] = useState(initial ? Number(initial.rating) : 0);
  const [hover, setHover] = useState(0);
  const [content, setContent] = useState(initial?.content ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = hover || rating;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!rating) {
      setError("Pick a rating first.");
      return;
    }
    setSaving(true);
    setError(null);
    const r = await apiFetch(initial ? `/api/reviews/${initial.id}/` : "/api/reviews/", {
      method: initial ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ book: bookId, content, rating }),
    });
    setSaving(false);
    if (r.ok) onSaved(await r.json());
    else setError("That didn't save. Try again?");
  };

  return (
    <form className={styles.form} onSubmit={submit}>
      <fieldset className={styles.picker} onMouseLeave={() => setHover(0)}>
        <legend className={styles.srOnly}>Your rating</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={styles.pick} data-on={n <= shown || undefined} onMouseEnter={() => setHover(n)}>
            <input
              type="radio"
              name="rating"
              value={n}
              checked={rating === n}
              onChange={() => setRating(n)}
              className={styles.srOnly}
            />
            <Star aria-hidden />
            <span className={styles.srOnly}>{`${n} star${n === 1 ? "" : "s"}`}</span>
          </label>
        ))}
        <span className={styles.pickWord} aria-hidden>
          {WORDS[shown] || "Tap a star"}
        </span>
      </fieldset>

      <label htmlFor="review-text" className={styles.srOnly}>
        Your review
      </label>
      <textarea
        id="review-text"
        className={styles.textarea}
        rows={4}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="What stayed with you? (optional)"
      />

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <div className={styles.formActions}>
        <button type="submit" className={styles.primary} disabled={saving}>
          {saving ? "Saving…" : initial ? "Save changes" : "Post review"}
        </button>
        {onCancel && (
          <button type="button" className={styles.link} onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

/* ------------------------------------------------------------ everyone else */

function ReviewCard({ review }: { review: Review }) {
  const [flag, setFlag] = useState<"idle" | "sent" | "failed">("idle");
  const [picFailed, setPicFailed] = useState(false);

  const report = async () => {
    const r = await apiFetch(`/api/reviews/${review.id}/flag/`, { method: "POST" });
    setFlag(r.ok ? "sent" : "failed");
  };

  return (
    <article className={styles.card}>
      <div className={styles.cardHead}>
        <span className={styles.avatar} aria-hidden>
          {review.user_profile_pic && !picFailed ? (
            // eslint-disable-next-line @next/next/no-img-element -- profile pictures come from storage URLs
            <img src={review.user_profile_pic} alt="" onError={() => setPicFailed(true)} />
          ) : (
            (review.user_username || "?").charAt(0).toUpperCase()
          )}
        </span>
        <span className={styles.who}>
          <Link href={`/profile/${review.user}`} className={styles.name}>
            {review.user_username}
          </Link>
          <span className={styles.meta}>
            <Stars value={Number(review.rating)} />
            <span className={styles.date}>{dateLabel(review.created_on)}</span>
          </span>
        </span>
        {flag === "idle" ? (
          <button type="button" className={styles.flag} onClick={report} title="Report this review" aria-label="Report this review">
            <Flag aria-hidden />
          </button>
        ) : (
          <span className={styles.flagged} role="status">
            {flag === "sent" ? "Reported. Thank you." : "Couldn't report it."}
          </span>
        )}
      </div>
      {review.content && <Expandable text={review.content} />}
    </article>
  );
}

function Expandable({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 420;
  return (
    <div className={styles.body}>
      <p data-clamped={long && !open ? true : undefined}>{text}</p>
      {long && (
        <button type="button" className={styles.link} onClick={() => setOpen(!open)} aria-expanded={open}>
          {open ? "Show less" : "Read the rest"}
        </button>
      )}
    </div>
  );
}

export default Reviews;
