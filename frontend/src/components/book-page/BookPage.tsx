"use client";

/**
 * The discovery book page: one book as the catalogue sees it. Used by both
 * /book/<book_id> and /edition/<isbn>; they look the same, except an edition
 * page has no book-club parts and says which edition you're looking at.
 *
 *   ┌───────────── green band (library engraving) ─────────────┐
 *   │  [cover]   kicker · Title · by Author                     │
 *   └──────────│────────────────────────────────────────────────┘
 *              │  rating · year · pages
 *     [cover]  │  Want to read | Reading | Read   Owned ♥ Add to shelf
 *     edition  │  About the book   genres
 *   (your page)│
 *   ── editions shelf (green band, looping, hover cards) ──
 *     Reviews                         │ Details · Where to buy · Clubs
 *
 * (A future "your copy" page will hold goals, progress and journals for books
 * on your shelves; this one stays about the book itself.)
 */
import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, Check, Copy, Star } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { BookCover } from "@/components/books/BookCover";
import { ShelfBook } from "@/components/books/ShelfBook";
import { BookPeek } from "@/components/books/BookPeek";
import { useBookPeek } from "@/components/books/useBookPeek";
import { LoopCarousel } from "@/components/discovery/LoopCarousel";
import { BookPageData, editionAsShelfBook, formatLabel, languageName } from "@/lib/bookPage";
import { authorPhoto, isBlankPortrait } from "@/lib/portraits";
import { ShelfActions } from "./ShelfActions";
import { useBookShelves } from "./useBookShelves";
import { Reviews } from "./Reviews";
import { ClubsReading } from "./Clubs";
import { YourPage } from "./YourPage";
import styles from "./BookPage.module.css";

export function BookPage({ book }: { book: BookPageData }) {
  const shelves = useBookShelves(book.bookId, book.edition.id);
  const isEdition = book.mode === "edition";
  const format = formatLabel(book.edition.kind);

  useEffect(() => {
    document.title = `${book.title}${isEdition && format ? ` (${format})` : ""} | Alexandria`;
  }, [book.title, isEdition, format]);

  return (
    <div className={styles.page}>
      <SiteHeader />

      <main id="content">
        <header className={styles.hero}>
          <div className={styles.band} aria-hidden>
            <Image src="/landing/library-engraving.jpg" alt="" fill priority sizes="100vw" className={styles.bandImage} />
          </div>

          <div className={styles.coverCol}>
            <div className={styles.cover}>
              <BookCover src={book.cover} title={book.title} author={book.authors.map((a) => a.name).join(", ")} priority />
            </div>
            <EditionCaption book={book} />
            {isEdition && <BackToBook book={book} />}
            {!isEdition && <YourPage bookId={book.bookId} shelves={shelves} />}
          </div>

          <div className={styles.onBand}>
            {/* One span, so the flex gap only sits next to the rule, not between the words */}
            <p className={styles.kicker}>
              <span>
                {isEdition ? (
                  <>
                    {format ? `${format} edition` : "An edition"} of{" "}
                    <Link href={`/book/${book.bookId}`} className={styles.kickerLink}>
                      {book.title}
                    </Link>
                  </>
                ) : (
                  ["From the stacks", book.genres[0]?.replace(/^./, (c) => c.toUpperCase())].filter(Boolean).join(" · ")
                )}
              </span>
            </p>
            <h1 className={styles.title}>{book.title}</h1>
            {book.authors.length > 0 && <Authors authors={book.authors} />}
          </div>

          <div className={styles.rest}>
            <FactsRow book={book} />
            <ShelfActions shelves={shelves} bookTitle={book.title} cover={book.cover} />
            <About summary={book.summary} genres={book.genres} />
          </div>
        </header>

        {book.otherEditions.length > 0 && <Editions book={book} />}

        <div className={styles.lower}>
          <div className={styles.main}>
            <div id="reviews">
              <Reviews bookId={book.bookId} />
            </div>
          </div>
          <aside className={styles.aside} aria-label="About this edition">
            <Details book={book} />
            <WhereToBuy isbn={book.edition.isbn} title={book.title} />
            {!isEdition && <ClubsReading bookId={book.bookId} />}
          </aside>
        </div>
      </main>
    </div>
  );
}

/* ------------------------------------------------------------ hero pieces */

/** On an edition page: back to the book this is an edition of */
function BackToBook({ book }: { book: BookPageData }) {
  return (
    <Link href={`/book/${book.bookId}`} className={styles.back}>
      <ArrowLeft aria-hidden className={styles.backArrow} />
      {book.bookCover && (
        // eslint-disable-next-line @next/next/no-img-element -- small Open Library thumbnail
        <img src={book.bookCover} alt="" className={styles.backCover} />
      )}
      <span className={styles.backText}>
        <span className={styles.backLabel}>Back to the book</span>
        <span className={styles.backTitle}>{book.title}</span>
      </span>
    </Link>
  );
}

function Authors({ authors }: { authors: BookPageData["authors"] }) {
  return (
    <p className={styles.authors}>
      <span className={styles.by}>by</span>
      {authors.map((a, i) => (
        <span key={a.id} className={styles.author}>
          <AuthorFace author={a} />
          <Link href={`/author/${a.id}`}>{a.name}</Link>
          {i < authors.length - 2 ? "," : i === authors.length - 2 ? " and" : ""}
        </span>
      ))}
    </p>
  );
}

function AuthorFace({ author }: { author: BookPageData["authors"][number] }) {
  const [failed, setFailed] = useState(false);
  const photo = failed ? null : authorPhoto(author.image);
  return (
    <span className={styles.face} aria-hidden>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- portraits come from many hosts
        <img
          src={photo}
          alt=""
          onLoad={(e) => isBlankPortrait(e.currentTarget) && setFailed(true)}
          onError={() => setFailed(true)}
        />
      ) : (
        author.name.charAt(0)
      )}
    </span>
  );
}

function EditionCaption({ book }: { book: BookPageData }) {
  const e = book.edition;
  const bits = [formatLabel(e.kind), e.publisher, e.year].filter(Boolean);
  if (!bits.length) return null;
  return (
    <p className={styles.editionCaption}>
      <span>{book.mode === "edition" ? "This edition" : "Showing"}</span>
      {bits.join(" · ")}
    </p>
  );
}

function FactsRow({ book }: { book: BookPageData }) {
  const facts = [
    book.firstPublished ? `First published ${book.firstPublished}` : null,
    book.edition.pageCount ? `${book.edition.pageCount} pages` : null,
    languageName(book.edition.language),
  ].filter(Boolean);
  return (
    <div className={styles.facts}>
      {book.averageRating ? (
        <a href="#reviews" className={styles.rating}>
          <Star aria-hidden />
          <strong>{book.averageRating.toFixed(1)}</strong>
          <span>average rating</span>
        </a>
      ) : (
        <a href="#reviews" className={styles.rating} data-empty>
          <Star aria-hidden />
          <span>Be the first to rate it</span>
        </a>
      )}
      {facts.map((f) => (
        <span key={f} className={styles.fact}>
          {f}
        </span>
      ))}
    </div>
  );
}

function About({ summary, genres }: { summary: string; genres: string[] }) {
  const [open, setOpen] = useState(false);
  const long = summary.length > 640;
  return (
    <section className={styles.about} aria-labelledby="about-heading">
      <h2 id="about-heading" className={styles.aboutHeading}>
        About the book
      </h2>
      {summary ? (
        <>
          <div className={styles.summary} data-clamped={long && !open ? true : undefined}>
            {summary
              .split(/\n\s*\n/)
              .filter(Boolean)
              .map((para, i) => (
                <p key={i}>{para.trim()}</p>
              ))}
          </div>
          {long && (
            <button type="button" className={styles.more} onClick={() => setOpen(!open)} aria-expanded={open}>
              {open ? "Show less" : "Read the whole summary"}
            </button>
          )}
        </>
      ) : (
        <p className={styles.noSummary}>Our scribes haven&apos;t written a summary for this one yet.</p>
      )}
      {genres.length > 0 && (
        <ul className={styles.genres} aria-label="Genres">
          {genres.map((g) => (
            <li key={g}>{g}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------ editions */

const ON_SHELF = 30;
const GRID_PAGE = 36;

function Editions({ book }: { book: BookPageData }) {
  const items = useMemo(
    () => book.otherEditions.map((e) => editionAsShelfBook(e, book.title)),
    [book.otherEditions, book.title]
  );
  const [browsing, setBrowsing] = useState(false);
  const [shown, setShown] = useState(GRID_PAGE);
  const peek = useBookPeek();
  const total = items.length;
  const heading = book.mode === "edition" ? "Other editions" : "Editions in the archive";
  const description =
    total === 1
      ? "One other printing of this book."
      : `${total.toLocaleString()} printings, translations and formats. Rest on one to see more.`;

  return (
    <section className={styles.editions} aria-label={heading}>
      <Image className={styles.editionsArt} src="/alexandria-library.jpg" alt="" aria-hidden fill sizes="100vw" />
      <div className={styles.editionsInner}>
        <LoopCarousel items={items.slice(0, ON_SHELF)} title={heading} description={description} tone="deep" />

        {total > ON_SHELF && (
          <div className={styles.browse}>
            <button type="button" className={styles.browseButton} onClick={() => setBrowsing(!browsing)} aria-expanded={browsing}>
              {browsing ? "Close the catalogue" : `Browse all ${total.toLocaleString()} editions`}
            </button>
          </div>
        )}

        {browsing && (
          <div className={styles.catalogue} onMouseLeave={peek.hide}>
            <ul className={styles.grid}>
              {items.slice(0, shown).map((item, i) => (
                <li key={item.key} style={{ "--i": i % GRID_PAGE } as React.CSSProperties}>
                  <ShelfBook book={item} peek={peek} />
                </li>
              ))}
            </ul>
            {shown < total && (
              <button type="button" className={styles.browseButton} onClick={() => setShown((n) => n + GRID_PAGE)}>
                Show {Math.min(GRID_PAGE, total - shown)} more
              </button>
            )}
            <BookPeek target={peek.target} id={peek.id} />
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ aside */

function Details({ book }: { book: BookPageData }) {
  const e = book.edition;
  const rows: [string, React.ReactNode][] = [];
  const add = (label: string, value: React.ReactNode | null | undefined | false) => {
    if (value !== null && value !== undefined && value !== false && value !== "") rows.push([label, value]);
  };
  add("Format", formatLabel(e.kind));
  add("Publisher", e.publisher);
  add("This edition", e.year);
  add("First published", book.firstPublished);
  add("Pages", e.pageCount);
  add("Language", languageName(e.language));
  add("Edition", e.editionNumber ? `No. ${e.editionNumber}` : null);
  add("Abridged", e.abridged ? "Yes" : null);
  add("ISBN", e.isbn ? <Isbn isbn={e.isbn} /> : null);

  return (
    <section className={styles.card} aria-labelledby="details-heading">
      <h2 id="details-heading" className={styles.cardTitle}>
        Details
      </h2>
      <dl className={styles.details}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Isbn({ isbn }: { isbn: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className={styles.isbn}>
      <span>{isbn}</span>
      <button
        type="button"
        className={styles.copy}
        data-copied={copied || undefined}
        aria-label={copied ? "ISBN copied" : "Copy ISBN"}
        title={copied ? "Copied" : "Copy"}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(isbn);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1600);
          } catch {
            /* clipboard blocked: nothing to do */
          }
        }}
      >
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      </button>
    </span>
  );
}

function WhereToBuy({ isbn, title }: { isbn: string; title: string }) {
  const stores = [
    {
      name: "Amazon",
      note: isbn ? "Search by ISBN" : "Search by title",
      href: `https://www.amazon.com/s?k=${encodeURIComponent(isbn || title)}`,
      mark: <AmazonMark />,
      tone: "amazon",
    },
    {
      name: "Barnes & Noble",
      note: "Search by title",
      href: `https://www.barnesandnoble.com/s/${encodeURIComponent(title)}`,
      mark: <span className={styles.bnMark}>B&amp;N</span>,
      tone: "bn",
    },
  ];
  return (
    <section className={styles.card} aria-labelledby="buy-heading">
      <h2 id="buy-heading" className={styles.cardTitle}>
        Where to buy
      </h2>
      <ul className={styles.stores}>
        {stores.map((s) => (
          <li key={s.name}>
            <a href={s.href} target="_blank" rel="noopener noreferrer" className={styles.store}>
              <span className={styles.storeMark} data-tone={s.tone} aria-hidden>
                {s.mark}
              </span>
              <span className={styles.storeText}>
                <span className={styles.storeName}>{s.name}</span>
                <span className={styles.storeNote}>{s.note}</span>
              </span>
              <ArrowUpRight aria-hidden className={styles.storeArrow} />
              <span className={styles.srOnly}>(opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Amazon's smile, drawn simply */
function AmazonMark() {
  return (
    <svg viewBox="0 0 40 40" className={styles.amazonMark}>
      <text x="20" y="22" textAnchor="middle" fontSize="17" fontWeight="700" fontFamily="Arial, sans-serif" fill="#fff">
        a
      </text>
      <path d="M8 26c7 4.6 17 4.6 24 0" fill="none" stroke="#ff9900" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M28.5 23.6l3.6 2.3-1.2 4" fill="none" stroke="#ff9900" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default BookPage;
