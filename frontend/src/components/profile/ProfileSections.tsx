"use client";

/**
 * The profile page's sections (ProfilePage.tsx lays them out):
 *
 *   ReadingStand   what they're reading: big covers, page progress, the club they read it with
 *   ShelfStacks    each shelf as a little fanned stack of its newest covers, opening the shelves page
 *   ReviewList     their reviews: cover, stars, the start of what they wrote
 *   ClubList       their clubs: crest, members, the book the club is on
 *   Medals         the achievement showcase (placeholders until #63)
 *   ReadingStats   the year's reading (placeholders until #64)
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BookCheck,
  BookOpen,
  Feather,
  Flame,
  Library,
  Lock,
  PenLine,
  Star,
  Users,
} from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { ClubCrest } from "@/components/club/ClubCrest";
import {
  SAMPLE_MEDALS,
  SAMPLE_STATS,
  type Medal,
  type ProfileClub,
  type ProfileReading,
  type ProfileReview,
  type ProfileShelf,
} from "@/lib/profile";
import styles from "./ProfilePage.module.css";

/* ------------------------------------------------------------ shared bits */

export function SectionHead({
  title,
  kicker,
  action,
  id,
}: {
  title: string;
  kicker?: string;
  action?: { label: string; href: string };
  id?: string;
}) {
  return (
    <header className={styles.sectionHead}>
      <div>
        {kicker && <p className={styles.sectionKicker}>{kicker}</p>}
        <h2 id={id} className={styles.sectionTitle}>
          {title}
        </h2>
      </div>
      {action && (
        <Link href={action.href} className={styles.sectionLink}>
          <span>{action.label}</span>
          <ArrowRight aria-hidden />
        </Link>
      )}
    </header>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className={styles.empty}>{children}</p>;
}

/** A number that counts up from zero the first time it scrolls into view */
export function CountUp({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);

  useEffect(() => {
    const el = ref.current;
    if (!el || value === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    setShown(0);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const duration = Math.min(1200, 500 + value * 40);
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        setShown(Math.round(value * (1 - Math.pow(1 - t, 3))));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);

  return (
    <span ref={ref} className={styles.countUp}>
      {shown.toLocaleString()}
    </span>
  );
}

const byline = (authors: string[]) => authors.slice(0, 2).join(", ");

/* ------------------------------------------------------------ currently reading */

export function ReadingStand({ books, isYou, name }: { books: ProfileReading[]; isYou: boolean; name: string }) {
  if (!books.length) {
    return (
      <Empty>
        {isYou ? (
          <>
            Nothing on the reading stand. Put a book on your <Link href="/shelves">Reading shelf</Link> and it shows up here.
          </>
        ) : (
          <>{name} isn&rsquo;t reading anything they&rsquo;ve shared just now.</>
        )}
      </Empty>
    );
  }
  // the main book, then up to two beneath it (the server sends no more than three)
  const [first, ...rest] = books.slice(0, 3);
  return (
    <div className={styles.stand}>
      <ReadingCard book={first} featured />
      {rest.length > 0 && (
        <ul className={styles.standRest}>
          {rest.map((book, i) => (
            <li key={book.book_id} style={{ "--i": i } as React.CSSProperties}>
              <ReadingCard book={book} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * One book on the stand. The title link stretches over the whole card; the
 * club link sits above it, so a club book opens either the book or its club.
 */
function ReadingCard({ book, featured = false }: { book: ProfileReading; featured?: boolean }) {
  const pages = book.total_pages ?? 0;
  // a club page past the edition's length still reads as the last page
  const page = Math.min(book.current_page ?? 0, pages || Infinity);
  const pct = pages && page ? Math.min(100, Math.round((page / pages) * 100)) : null;
  const left = pct !== null ? pages - page : 0;
  const quiet = book.club ? "Just started" : "On the Reading shelf";

  return (
    <article className={styles.readingCard} data-featured={featured || undefined}>
      {featured && book.cover_url && (
        // eslint-disable-next-line @next/next/no-img-element -- covers come from many hosts
        <img className={styles.readingWash} src={book.cover_url} alt="" aria-hidden decoding="async" />
      )}
      <span className={styles.readingCover}>
        <BookCover src={book.cover_url} title={book.title} author={byline(book.authors)} />
      </span>
      <div className={styles.readingText}>
        {featured && <p className={styles.readingKicker}>Reading now</p>}
        <h3 className={styles.readingTitle}>
          <Link href={`/book/${encodeURIComponent(book.book_id)}`} className={styles.readingLink}>
            {book.title}
          </Link>
        </h3>
        {book.authors.length > 0 && <p className={styles.readingAuthor}>{byline(book.authors)}</p>}

        {pct !== null ? (
          <div className={styles.progress}>
            {featured && (
              <p className={styles.readingPct}>
                {pct}
                <span>%</span>
              </p>
            )}
            <span
              className={styles.progressTrack}
              role="progressbar"
              aria-label={`${book.title}: page ${page} of ${pages}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              style={{ "--pct": `${pct}%` } as React.CSSProperties}
            >
              <span className={styles.progressFill} />
              <span className={styles.progressMark} />
            </span>
            <p className={styles.progressLabel}>
              p. {page} of {pages}
              <span aria-hidden> · </span>
              {featured ? (left > 0 ? `${left} ${left === 1 ? "page" : "pages"} to go` : "Finished") : `${pct}%`}
            </p>
          </div>
        ) : (
          <p className={styles.progressLabel}>{quiet}</p>
        )}

        {book.club && (
          <Link href={`/club/${book.club.id}`} className={styles.readingClub}>
            <Users aria-hidden />
            <span>
              {featured ? "Reading with " : "With "}
              <strong>{book.club.name}</strong>
            </span>
            <ArrowRight aria-hidden className={styles.readingClubArrow} />
          </Link>
        )}
      </div>
    </article>
  );
}

/* ------------------------------------------------------------ shelves */

const SHELF_ORDER = ["Reading", "Want to Read", "Read", "Favorites", "Owned", "Available", "Lent Out"];
const rank = (s: ProfileShelf) => {
  const i = SHELF_ORDER.indexOf(s.shelf_type);
  return i === -1 ? SHELF_ORDER.length : i;
};

export function ShelfStacks({ shelves, href, isYou }: { shelves: ProfileShelf[]; href: string; isYou: boolean }) {
  const sorted = [...shelves].sort((a, b) => rank(a) - rank(b) || a.id - b.id);
  if (!sorted.length) return <Empty>{isYou ? "No shelves yet." : "No public shelves."}</Empty>;
  return (
    <ul className={styles.stacks}>
      {sorted.map((shelf, i) => (
        <li key={shelf.id} style={{ "--i": i } as React.CSSProperties}>
          <Link href={`${href}#shelf-${shelf.id}`} className={styles.stack} aria-label={`${shelf.name}, ${shelf.book_count} ${shelf.book_count === 1 ? "book" : "books"}`}>
            <span className={styles.fan} data-count={Math.min(shelf.covers.length, 4)} aria-hidden>
              {shelf.covers.length ? (
                shelf.covers.slice(0, 4).map((src, n) => (
                  // eslint-disable-next-line @next/next/no-img-element -- covers come from many hosts
                  <img key={n} src={src} alt="" loading="lazy" decoding="async" style={{ "--n": n } as React.CSSProperties} />
                ))
              ) : (
                <span className={styles.fanEmpty} />
              )}
            </span>
            <span className={styles.stackName}>
              {shelf.name}
              {shelf.is_private && <Lock aria-label="Private" />}
            </span>
            <span className={styles.stackCount}>
              {shelf.book_count} {shelf.book_count === 1 ? "book" : "books"}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------ reviews */

function Stars({ rating }: { rating: number }) {
  return (
    <span className={styles.stars} role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden data-on={n <= Math.round(rating) || undefined} />
      ))}
    </span>
  );
}

const reviewDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

export function ReviewList({ reviews, isYou, name }: { reviews: ProfileReview[]; isYou: boolean; name: string }) {
  const [all, setAll] = useState(false);
  if (!reviews.length) {
    return <Empty>{isYou ? "You haven't reviewed a book yet. Rate one from its book page." : `${name} hasn't reviewed a book yet.`}</Empty>;
  }
  const shown = all ? reviews : reviews.slice(0, 4);
  return (
    <>
      <ul className={styles.reviews}>
        {shown.map((review, i) => (
          <li key={review.id} style={{ "--i": i } as React.CSSProperties}>
            <article className={styles.review}>
              <Link href={`/book/${encodeURIComponent(review.book_book_id)}`} className={styles.reviewCover} tabIndex={-1} aria-hidden>
                <BookCover src={review.book_cover} title={review.book_title} author={review.book_author} />
              </Link>
              <div className={styles.reviewBody}>
                <header className={styles.reviewHead}>
                  <Link href={`/book/${encodeURIComponent(review.book_book_id)}`} className={styles.reviewTitle}>
                    {review.book_title}
                  </Link>
                  <Stars rating={Number(review.rating)} />
                </header>
                {review.content ? (
                  <p className={styles.reviewText}>{review.content}</p>
                ) : (
                  <p className={styles.reviewQuiet}>A rating, without a word.</p>
                )}
                <time className={styles.reviewDate} dateTime={review.created_on}>
                  {reviewDate(review.created_on)}
                </time>
              </div>
            </article>
          </li>
        ))}
      </ul>
      {reviews.length > 4 && (
        <button type="button" className={styles.more} onClick={() => setAll((v) => !v)} aria-expanded={all}>
          {all ? "Show fewer" : `Show all ${reviews.length} reviews`}
        </button>
      )}
    </>
  );
}

/* ------------------------------------------------------------ clubs */

export function ClubList({ clubs, isYou, name }: { clubs: ProfileClub[]; isYou: boolean; name: string }) {
  if (!clubs.length) {
    return (
      <Empty>
        {isYou ? (
          <>
            Not in a club yet. <Link href="/club">Find one to join</Link>.
          </>
        ) : (
          <>{name} isn&rsquo;t in any clubs you can see.</>
        )}
      </Empty>
    );
  }
  return (
    <ul className={styles.clubs}>
      {clubs.map((club, i) => (
        <li key={club.id} style={{ "--i": i } as React.CSSProperties}>
          <Link href={`/club/${club.id}`} className={styles.club}>
            <ClubCrest club={club} size={48} className={styles.crest} />
            <span className={styles.clubText}>
              <span className={styles.clubName}>
                {club.name}
                {club.is_private && <Lock aria-label="Private club" />}
              </span>
              <span className={styles.clubMeta}>
                {club.member_count} {club.member_count === 1 ? "member" : "members"}
                {club.is_admin && <span className={styles.badge}>Owner</span>}
              </span>
              {club.book && (
                <span className={styles.clubBook}>
                  <BookOpen aria-hidden />
                  <span>Reading {club.book.title}</span>
                </span>
              )}
            </span>
            {club.book?.cover_url && (
              // eslint-disable-next-line @next/next/no-img-element -- covers come from many hosts
              <img className={styles.clubCover} src={club.book.cover_url} alt="" loading="lazy" decoding="async" />
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------ achievements (placeholder) */

const MEDAL_ICONS: Record<Medal["icon"], React.ComponentType<{ "aria-hidden"?: boolean }>> = {
  "first-book": BookCheck,
  "ten-books": Library,
  reviewer: Star,
  journal: Feather,
  club: Users,
  streak: Flame,
  genres: BookOpen,
  century: Library,
};

export function Medals() {
  return (
    <>
      <ul className={styles.medals}>
        {SAMPLE_MEDALS.map((medal, i) => {
          const Icon = MEDAL_ICONS[medal.icon];
          return (
            <li key={medal.id} style={{ "--i": i } as React.CSSProperties}>
              <div className={styles.medal} data-tier={medal.tier} data-earned={medal.earned || undefined} tabIndex={0}>
                <span className={styles.medalDisc} aria-hidden>
                  <Icon aria-hidden />
                </span>
                <span className={styles.medalName}>{medal.name}</span>
                <span className={styles.medalHint}>{medal.earned ? "Earned" : medal.hint}</span>
              </div>
            </li>
          );
        })}
      </ul>
      <p className={styles.preview}>
        <PenLine aria-hidden />
        A preview: medals start counting soon.
      </p>
    </>
  );
}

/* ------------------------------------------------------------ reading stats (placeholder) */

const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

export function ReadingStats() {
  const s = SAMPLE_STATS;
  const pct = Math.min(1, s.finished / s.goal);
  const r = 44;
  const circumference = 2 * Math.PI * r;
  const peak = Math.max(...s.months, 1);
  const thisMonth = new Date().getMonth();
  return (
    <div className={styles.stats}>
      <div className={styles.goal}>
        <svg viewBox="0 0 100 100" className={styles.ring} aria-hidden>
          <circle cx="50" cy="50" r={r} className={styles.ringTrack} />
          <circle
            cx="50"
            cy="50"
            r={r}
            className={styles.ringFill}
            style={{ "--dash": circumference, "--gap": circumference * (1 - pct) } as React.CSSProperties}
          />
        </svg>
        <span className={styles.goalText}>
          <span className={styles.goalNumber}>
            <CountUp value={s.finished} />
            <span className={styles.goalOf}>/{s.goal}</span>
          </span>
          <span className={styles.goalLabel}>books in {s.year}</span>
        </span>
      </div>

      <div className={styles.months} role="img" aria-label="Books finished each month this year">
        {s.months.map((n, i) => (
          <span key={i} className={styles.month} data-now={i === thisMonth || undefined}>
            <span className={styles.bar} style={{ "--h": n / peak, "--i": i } as React.CSSProperties} />
            <span className={styles.monthLabel}>{MONTHS[i]}</span>
          </span>
        ))}
      </div>

      <dl className={styles.facts}>
        <div>
          <dt>Pages this month</dt>
          <dd>
            <CountUp value={s.pagesThisMonth} />
          </dd>
        </div>
        <div>
          <dt>Reading streak</dt>
          <dd>
            <CountUp value={s.streakDays} /> days
          </dd>
        </div>
      </dl>
      <ul className={styles.genres} aria-label="Favourite genres">
        {s.genres.map((g) => (
          <li key={g}>{g}</li>
        ))}
      </ul>
      <p className={styles.preview}>
        <PenLine aria-hidden />
        Sample figures: your real ones arrive soon.
      </p>
    </div>
  );
}
