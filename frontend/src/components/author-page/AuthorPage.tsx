"use client";

/**
 * The author page, laid out like the book page:
 *
 *   ┌───────────── green band (library engraving) ─────────────┐
 *   │ (portrait)  kicker · Name · 11 books · 1974–2019          │
 *   └──────────│────────────────────────────────────────────────┘
 *              │  About the author (bio)     Start here: [book]
 *              │  genres they write in
 *   ── books band (green): sortable grid of hoverable books ──
 */
import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BookOpen, Star } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { LostInStacks } from "@/components/layout/LostInStacks";
import { BookCover } from "@/components/books/BookCover";
import { ShelfBook } from "@/components/books/ShelfBook";
import { BookPeek } from "@/components/books/BookPeek";
import { useBookPeek } from "@/components/books/useBookPeek";
import { Dropdown } from "@/components/ui/Dropdown";
import { AuthorBook, AuthorNotFoundError, AuthorPageData, fetchAuthorPage, initials } from "@/lib/authorPage";
import styles from "./AuthorPage.module.css";

type State = { status: "loading" } | { status: "ready"; author: AuthorPageData } | { status: "missing" } | { status: "error" };

/** Loads the author, with a skeleton meanwhile and a proper page if they're missing */
export function AuthorRoute({ id }: { id: string }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    fetchAuthorPage(id, controller.signal)
      .then((author) => setState({ status: "ready", author }))
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setState({ status: err instanceof AuthorNotFoundError ? "missing" : "error" });
      });
    return () => controller.abort();
  }, [id, attempt]);

  if (state.status === "ready") return <AuthorPage author={state.author} />;

  return (
    <div className={styles.page}>
      <SiteHeader />
      <main id="content">
        {state.status === "loading" ? (
          <Skeleton />
        ) : state.status === "missing" ? (
          <LostInStacks
            kicker="No such name in the index"
            title="This author isn't in our catalogue"
            body="The link may be old, or their works never reached Alexandria. Try searching for them by name."
            action={{ label: "Browse the shelves", href: "/discovery" }}
          />
        ) : (
          <LostInStacks
            kicker="A draught in the stacks"
            title="We couldn't fetch this author"
            body="Something went wrong on our side. Give it another try in a moment."
            action={{
              label: "Try again",
              onAction: () => {
                setState({ status: "loading" });
                setAttempt((n) => n + 1);
              },
            }}
          />
        )}
      </main>
    </div>
  );
}

export function AuthorPage({ author }: { author: AuthorPageData }) {
  useEffect(() => {
    document.title = `${author.name} | Alexandria`;
  }, [author.name]);

  const count = author.books.length;
  const facts = [
    count ? `${count} ${count === 1 ? "book" : "books"} in the archive` : null,
    author.years ? (author.years[0] === author.years[1] ? `Published ${author.years[0]}` : `${author.years[0]}–${author.years[1]}`) : null,
  ].filter(Boolean);

  return (
    <div className={styles.page}>
      <SiteHeader />

      <main id="content">
        <header className={styles.hero}>
          <div className={styles.band} aria-hidden>
            <Image src="/landing/library-engraving.jpg" alt="" fill priority sizes="100vw" className={styles.bandImage} />
          </div>

          <div className={styles.portraitCol}>
            <Portrait name={author.name} image={author.image} />
          </div>

          <div className={styles.onBand}>
            <p className={styles.kicker}>From the index of authors</p>
            <h1 className={styles.name}>{author.name}</h1>
            {(facts.length > 0 || author.averageRating) && (
              <p className={styles.facts}>
                {facts.map((f) => (
                  <span key={f}>{f}</span>
                ))}
                {author.averageRating && (
                  <span className={styles.rating}>
                    <Star aria-hidden />
                    {author.averageRating.toFixed(1)} average across their books
                  </span>
                )}
              </p>
            )}
          </div>

          <div className={styles.rest}>
            <Bio name={author.name} text={author.biography} />
            {author.genres.length > 0 && (
              <div className={styles.genresBlock}>
                <h2 className={styles.smallHeading}>Writes mostly</h2>
                <ul className={styles.genres}>
                  {author.genres.map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {author.startHere && (
            <aside className={styles.startCol} aria-labelledby="start-here">
              <StartHere book={author.startHere} />
            </aside>
          )}
        </header>

        <Books author={author} />
      </main>
    </div>
  );
}

/* ------------------------------------------------------------ hero pieces */

function Portrait({ name, image }: { name: string; image: string | null }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const show = image && !failed;
  return (
    <div className={styles.portrait} data-loaded={loaded || undefined}>
      <span className={styles.monogram} aria-hidden>
        {initials(name)}
      </span>
      {show && (
        // eslint-disable-next-line @next/next/no-img-element -- portraits come from many hosts
        <img
          src={image}
          alt={`Portrait of ${name}`}
          className={styles.portraitImage}
          onLoad={(e) => {
            // Open Library returns a 1x1 image for missing portraits
            if (e.currentTarget.naturalWidth < 10) setFailed(true);
            else setLoaded(true);
          }}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

function Bio({ name, text }: { name: string; text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 700;
  return (
    <section className={styles.bio} aria-labelledby="bio-heading">
      <h2 id="bio-heading" className={styles.heading}>
        About the author
      </h2>
      {text ? (
        <>
          <div className={styles.bioText} data-clamped={long && !open ? true : undefined}>
            {text
              .split(/\n\s*\n/)
              .filter(Boolean)
              .map((para, i) => (
                <p key={i}>{para.trim()}</p>
              ))}
          </div>
          {long && (
            <button type="button" className={styles.more} onClick={() => setOpen(!open)} aria-expanded={open}>
              {open ? "Show less" : "Read the whole biography"}
            </button>
          )}
        </>
      ) : (
        <p className={styles.noBio}>Our scribes are still piecing together {name}&apos;s story.</p>
      )}
    </section>
  );
}

function StartHere({ book }: { book: AuthorBook }) {
  return (
    <Link href={book.href!} className={styles.start}>
      <span className={styles.startLabel} id="start-here">
        <BookOpen aria-hidden />
        Start here
      </span>
      <span className={styles.startBody}>
        <span className={styles.startCover}>
          <BookCover src={book.cover} title={book.title} author={book.author} />
        </span>
        <span className={styles.startText}>
          <span className={styles.startTitle}>{book.title}</span>
          <span className={styles.startMeta}>
            {book.ratingValue && (
              <>
                <Star aria-hidden />
                {book.ratingValue.toFixed(1)}
              </>
            )}
            {book.yearValue && <span>{book.yearValue}</span>}
          </span>
          {book.summary && <span className={styles.startSummary}>{book.summary}</span>}
          <span className={styles.startCta}>
            Their best-loved book
            <ArrowRight aria-hidden />
          </span>
        </span>
      </span>
    </Link>
  );
}

/* ------------------------------------------------------------ books */

const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "rating", label: "Highest rated" },
  { value: "title", label: "Title, A–Z" },
];

function sortBooks(books: AuthorBook[], sort: string): AuthorBook[] {
  const byYear = (dir: 1 | -1) => (a: AuthorBook, b: AuthorBook) =>
    a.yearValue == null ? 1 : b.yearValue == null ? -1 : (a.yearValue - b.yearValue) * dir || a.title.localeCompare(b.title);
  const list = [...books];
  switch (sort) {
    case "oldest":
      return list.sort(byYear(1));
    case "rating":
      return list.sort((a, b) => (b.ratingValue ?? -1) - (a.ratingValue ?? -1) || a.title.localeCompare(b.title));
    case "title":
      return list.sort((a, b) => a.title.replace(/^(the|a|an) /i, "").localeCompare(b.title.replace(/^(the|a|an) /i, "")));
    default:
      return list.sort(byYear(-1));
  }
}

function Books({ author }: { author: AuthorPageData }) {
  const [sort, setSort] = useState("newest");
  const books = useMemo(() => sortBooks(author.books, sort), [author.books, sort]);
  const peek = useBookPeek();

  return (
    <section className={styles.books} aria-labelledby="books-heading">
      <Image className={styles.booksArt} src="/alexandria-library.jpg" alt="" aria-hidden fill sizes="100vw" />
      <div className={styles.booksInner}>
        <div className={styles.booksHead}>
          <div>
            <h2 id="books-heading" className={styles.booksHeading}>
              Works by {author.name}
            </h2>
            <p className={styles.booksLede}>
              {books.length === 0
                ? "None of their books have reached our shelves yet."
                : books.length === 1
                  ? "One volume on our shelves. Rest on it to see more."
                  : `${books.length} volumes on our shelves. Rest on one to see more.`}
            </p>
          </div>
          {books.length > 1 && <Dropdown label="Sort books" value={sort} options={SORTS} onChange={setSort} align="end" />}
        </div>

        {books.length > 0 && (
          <div onMouseLeave={peek.hide}>
            <ul className={styles.grid}>
              {books.map((book, i) => (
                <li key={book.key} style={{ "--i": i } as React.CSSProperties}>
                  <ShelfBook book={book} peek={peek} />
                </li>
              ))}
            </ul>
            <BookPeek target={peek.target} id={peek.id} />
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ loading */

function Skeleton() {
  return (
    <div className={styles.skeleton} aria-busy="true" aria-label="Loading the author">
      <div className={styles.skBand} />
      <div className={styles.hero}>
        <div className={styles.portraitCol}>
          <span className={`${styles.sk} ${styles.skPortrait}`} />
        </div>
        <div className={styles.skOnBand}>
          <span className={styles.skDark} style={{ width: 210, height: 18 }} />
          <span className={styles.skDark} style={{ width: "60%", height: 60 }} />
          <span className={styles.skDark} style={{ width: 260, height: 18 }} />
        </div>
        <div className={styles.skRest}>
          <span className={styles.sk} style={{ width: 200, height: 26 }} />
          <span className={styles.sk} style={{ width: "100%", height: 13 }} />
          <span className={styles.sk} style={{ width: "94%", height: 13 }} />
          <span className={styles.sk} style={{ width: "97%", height: 13 }} />
          <span className={styles.sk} style={{ width: "70%", height: 13 }} />
        </div>
      </div>
    </div>
  );
}

export default AuthorRoute;
