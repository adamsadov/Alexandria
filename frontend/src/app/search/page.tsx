"use client";

/**
 * Search results: what you get after pressing Enter (or "Search") in any
 * search box. /search?q=<text>
 *
 * A green band at the top says what was searched, with a line in Alexandria's
 * voice, and keeps the search box to refine it. Under it: the closest match
 * set out on its own, the other books standing on shelves, and any authors.
 * More books load on request (the API pages with offset).
 */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, RotateCw } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { BookSearch } from "@/components/search/BookSearch";
import { BookPeek } from "@/components/books/BookPeek";
import { ShelfBook } from "@/components/books/ShelfBook";
import { useBookPeek } from "@/components/books/useBookPeek";
import { fromSearch, ShelfBookData } from "@/lib/books";
import { authorPhoto, initials, isBlankPortrait } from "@/lib/portraits";
import { AuthorResult, searchCatalog } from "@/lib/search";
import { lineFor, voice } from "@/lib/voice";
import { SearchSkeleton } from "./SearchSkeleton";
import styles from "./search.module.css";

const PAGE = 24;

type Filter = "all" | "books" | "authors";

type State =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error" }
  | {
      status: "done";
      books: ShelfBookData[];
      authors: AuthorResult[];
      hasMore: boolean;
      /** How many books were there before the last "more" arrived (for the stagger) */
      batchStart: number;
      loadingMore: boolean;
      moreFailed: boolean;
    };

export default function SearchPage() {
  return (
    <Suspense fallback={<SearchShell query="" />}>
      <SearchResults />
    </Suspense>
  );
}

function SearchResults() {
  const query = (useSearchParams().get("q") ?? "").trim();
  return <SearchShell key={query} query={query} />;
}

function SearchShell({ query }: { query: string }) {
  const [state, setState] = useState<State>(query ? { status: "loading" } : { status: "idle" });
  const [filter, setFilter] = useState<Filter>("all");
  const [attempt, setAttempt] = useState(0);
  const moreController = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    searchCatalog(query, { limit: PAGE, signal: controller.signal })
      .then(({ books, authors }) =>
        setState({
          status: "done",
          books: books.map(fromSearch),
          authors,
          hasMore: books.length === PAGE,
          batchStart: 0,
          loadingMore: false,
          moreFailed: false,
        })
      )
      .catch((err) => {
        if ((err as Error).name !== "AbortError") setState({ status: "error" });
      });
    return () => {
      controller.abort();
      moreController.current?.abort();
    };
  }, [query, attempt]);

  const loadMore = useCallback(() => {
    if (state.status !== "done" || state.loadingMore) return;
    const offset = state.books.length;
    const controller = new AbortController();
    moreController.current = controller;
    setState({ ...state, loadingMore: true, moreFailed: false });
    searchCatalog(query, { limit: PAGE, offset, signal: controller.signal })
      .then(({ books }) =>
        setState((prev) => {
          if (prev.status !== "done") return prev;
          const seen = new Set(prev.books.map((b) => b.key));
          const fresh = books.map(fromSearch).filter((b) => !seen.has(b.key));
          return {
            ...prev,
            books: [...prev.books, ...fresh],
            hasMore: books.length === PAGE && fresh.length > 0,
            batchStart: prev.books.length,
            loadingMore: false,
          };
        })
      )
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setState((prev) => (prev.status === "done" ? { ...prev, loadingMore: false, moreFailed: true } : prev));
      });
  }, [state, query]);

  const counts =
    state.status === "done" ? { books: state.books.length, authors: state.authors.length } : null;

  return (
    <div className={styles.page}>
      <SiteHeader />

      <section className={styles.band} aria-labelledby="results-heading">
        <div className={styles.bandArt} aria-hidden>
          <Image src="/alexandria-library.jpg" alt="" fill priority sizes="100vw" className={styles.bandImage} />
        </div>
        <div className={styles.bandInner}>
          <div className={styles.bandText}>
            <p className={styles.kicker} aria-live="polite">
              {query ? <Kicker query={query} state={state} /> : "The catalogue of Alexandria"}
            </p>
            <h1 id="results-heading" className={styles.heading}>
              {query ? (
                <>
                  <span className={styles.headingLead}>Showing results for</span>{" "}
                  <q className={styles.query}>{query}</q>
                </>
              ) : (
                "What shall we look for?"
              )}
            </h1>
            <p className={styles.tally}>
              {counts ? tally(counts.books, counts.authors, state.status === "done" && state.hasMore) : " "}
            </p>
          </div>
          <div className={styles.bandSearch}>
            <BookSearch
              mode="navigate"
              size="lg"
              tone="onDark"
              initialQuery={query}
              label="Search again"
              placeholder="Search by title, author or ISBN"
            />
          </div>
        </div>
      </section>

      <main id="content" className={styles.main}>
        {state.status === "idle" && (
          <Notice
            title="Every scroll starts with a question"
            body="Type a title, an author or an ISBN in the box above, and a scholar will go and look."
          />
        )}
        {state.status === "loading" && <SearchSkeleton />}
        {state.status === "error" && (
          <Notice
            title="The scholars couldn't reach the stacks"
            body="Something went wrong on our side. Give it another try in a moment."
            action={
              <button type="button" className={styles.button} onClick={() => {
                  setState({ status: "loading" });
                  setAttempt((n) => n + 1);
                }}>
                <RotateCw aria-hidden />
                <span>Try again</span>
              </button>
            }
          />
        )}
        {state.status === "done" &&
          (state.books.length === 0 && state.authors.length === 0 ? (
            <Empty query={query} />
          ) : (
            <Results
              state={state}
              filter={filter}
              setFilter={setFilter}
              onMore={loadMore}
              query={query}
            />
          ))}
      </main>
    </div>
  );
}

function Kicker({ query, state }: { query: string; state: State }) {
  if (state.status === "loading") return <>{lineFor(voice.searchLooking, query)}&hellip;</>;
  if (state.status === "done" && (state.books.length || state.authors.length))
    return <>{lineFor(voice.searchFound, query)}</>;
  if (state.status === "done") return <>{lineFor(voice.searchEmpty, query)}</>;
  return <>The catalogue of Alexandria</>;
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

function tally(books: number, authors: number, more: boolean) {
  if (!books && !authors) return "No matches";
  const parts: string[] = [];
  if (books) parts.push(more ? `${books}+ books` : plural(books, "book", "books"));
  if (authors) parts.push(plural(authors, "author", "authors"));
  return parts.join(" and ");
}

/* ------------------------------------------------------------ results */

function Results({
  state,
  filter,
  setFilter,
  onMore,
  query,
}: {
  state: Extract<State, { status: "done" }>;
  filter: Filter;
  setFilter: (f: Filter) => void;
  onMore: () => void;
  query: string;
}) {
  const peek = useBookPeek();
  const { books, authors } = state;
  const showBooks = filter !== "authors" && books.length > 0;
  const showAuthors = filter !== "books" && authors.length > 0;
  const [best, ...rest] = books;
  const filters = useMemo(
    () =>
      [
        { id: "all" as const, label: "Everything", count: books.length + authors.length },
        { id: "books" as const, label: "Books", count: books.length },
        { id: "authors" as const, label: "Authors", count: authors.length },
      ].filter((f) => f.id === "all" || f.count > 0),
    [books.length, authors.length]
  );

  return (
    <div className={styles.results}>
      {filters.length > 2 && (
        <div className={styles.filters} role="group" aria-label="Show">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              className={styles.filter}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
              <span className={styles.filterCount}>
                {f.id !== "authors" && state.hasMore ? `${f.count}+` : f.count}
              </span>
            </button>
          ))}
        </div>
      )}

      {showBooks && best && (
        <section className={styles.best} aria-labelledby="best-heading" key={`best-${filter}`}>
          <h2 id="best-heading" className={styles.sectionHeading}>
            The closest match
          </h2>
          <div className={styles.bestBody}>
            <div className={styles.bestCover}>
              <ShelfBook book={best} caption={false} priority />
            </div>
            <div className={styles.bestText}>
              <h3 className={styles.bestTitle}>
                {best.href ? <Link href={best.href}>{best.title}</Link> : best.title}
              </h3>
              <p className={styles.bestMeta}>
                <span>{best.author}</span>
                {best.year ? <span>{best.year}</span> : null}
              </p>
              {best.summary && <p className={styles.bestSummary}>{best.summary}</p>}
              {best.genres && best.genres.length > 0 && (
                <ul className={styles.genres} aria-label="Genres">
                  {best.genres.slice(0, 4).map((g) => (
                    <li key={g}>{g}</li>
                  ))}
                </ul>
              )}
              {best.href && (
                <Link href={best.href} className={styles.button} tabIndex={-1} aria-hidden>
                  <span>Open the book</span>
                  <ArrowRight aria-hidden />
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      {showBooks && rest.length > 0 && (
        <section className={styles.shelves} aria-labelledby="shelves-heading" onMouseLeave={peek.hide}>
          <h2 id="shelves-heading" className={styles.sectionHeading}>
            Also on the shelves
          </h2>
          <ul className={styles.grid}>
            {rest.map((book, index) => {
              // books from the latest batch arrive one after another
              const order = index + 1 - state.batchStart;
              return (
                <li
                  key={`${filter}-${book.key}`}
                  className={styles.cell}
                  style={{ "--i": Math.min(Math.max(order, 0), 14) } as React.CSSProperties}
                >
                  <span className={styles.ledge} aria-hidden />
                  <ShelfBook book={book} peek={peek} priority={index < 8} />
                </li>
              );
            })}
          </ul>
          <BookPeek target={peek.target} id={peek.id} />

          <div className={styles.more}>
            {state.hasMore ? (
              <button
                type="button"
                className={styles.moreButton}
                onClick={onMore}
                disabled={state.loadingMore}
                aria-busy={state.loadingMore || undefined}
              >
                {state.loadingMore ? "A scholar is fetching more…" : "Ask the scholars for more"}
              </button>
            ) : (
              <p className={styles.end}>
                That&apos;s every book we hold for <q>{query}</q>.
              </p>
            )}
            {state.moreFailed && (
              <p className={styles.moreError} role="alert">
                Those didn&apos;t come back. Try again?
              </p>
            )}
          </div>
        </section>
      )}

      {showAuthors && (
        <section className={styles.authors} aria-labelledby="authors-heading" key={`authors-${filter}`}>
          <h2 id="authors-heading" className={styles.sectionHeading}>
            Authors in the archive
          </h2>
          <ul className={styles.authorList}>
            {authors.map((author, index) => (
              <li
                key={author.author_id}
                className={styles.authorCell}
                style={{ "--i": Math.min(index, 10) } as React.CSSProperties}
              >
                <AuthorCard author={author} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function AuthorCard({ author }: { author: AuthorResult }) {
  const [failed, setFailed] = useState(false);
  const photo = failed ? null : authorPhoto(author.author_image);
  return (
    <Link href={`/author/${author.author_id}`} className={styles.author}>
      <span className={styles.medallion} aria-hidden>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- portraits come from many hosts
          <img
            src={photo}
            alt=""
            loading="lazy"
            onLoad={(e) => isBlankPortrait(e.currentTarget) && setFailed(true)}
            onError={() => setFailed(true)}
          />
        ) : (
          <span className={styles.initials}>{initials(author.name)}</span>
        )}
      </span>
      <span className={styles.authorText}>
        <span className={styles.authorName}>{author.name}</span>
        <span className={styles.authorBio}>{author.biography || "No biography in the archive yet."}</span>
      </span>
    </Link>
  );
}

/* ------------------------------------------------------------ empty, notices */

function Empty({ query }: { query: string }) {
  return (
    <section className={styles.empty} aria-labelledby="empty-heading">
      <div className={styles.emptyArt} aria-hidden>
        <Image src="/landing/library-engraving.jpg" alt="" fill sizes="(max-width: 800px) 100vw, 1100px" className={styles.emptyImage} />
      </div>
      <div className={styles.emptyText}>
        <h2 id="empty-heading" className={styles.emptyHeading}>
          {lineFor(voice.searchEmpty, query)}
        </h2>
        <p>
          Nothing in our stacks matches <q>{query}</q>. The Great Library once held hundreds of thousands
          of scrolls, and plenty were lost to fire; this one may simply not have reached us yet.
        </p>
        <ul className={styles.tips}>
          <li>Check the spelling, or try fewer words</li>
          <li>Search for the author&apos;s surname instead</li>
          <li>Paste the ISBN from the back of the book</li>
        </ul>
        <Link href="/discovery" className={styles.buttonOnDark}>
          <span>Browse the shelves instead</span>
          <ArrowRight aria-hidden />
        </Link>
      </div>
    </section>
  );
}

function Notice({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className={styles.notice}>
      <h2 className={styles.noticeTitle}>{title}</h2>
      <p>{body}</p>
      {action}
    </div>
  );
}
