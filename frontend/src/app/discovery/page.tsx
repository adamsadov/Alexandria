"use client";

/**
 * Discover: the reading room. The library engraving and the search sit at the
 * top; under them the week's pick, the featured shelves (each a looping
 * carousel) and, in a dark green band, the collections we curate.
 *
 * Shelves and collections both come from /api/discovery/featured-shelves/,
 * edited in Django admin. Display type "Hero Banner" picks the week's book
 * (its first book); "Curated Collection" puts a shelf in the collections band.
 */
import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Star } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { BookSearch } from "@/components/search/BookSearch";
import { BookCover } from "@/components/discovery/BookCover";
import { LoopCarousel } from "@/components/discovery/LoopCarousel";
import { Collections } from "@/components/discovery/Collections";
import { DiscoverySkeleton } from "@/components/discovery/DiscoverySkeleton";
import {
  authorLine,
  bookHref,
  FeaturedBook,
  FeaturedShelf,
  fetchFeaturedShelves,
  ratingLabel,
} from "@/lib/discovery";
import { topFiction, topRated, topRomance } from "@/components/ui/book_details/StaticCurated";
import styles from "./discovery.module.css";

/** If the API is down: the old hand-picked covers, so the page isn't empty. */
function fallbackShelves(): FeaturedShelf[] {
  const toBooks = (items: { id: string; cover_image: string }[]): FeaturedBook[] =>
    items.map((item) => ({
      id: Number(item.id),
      isbn: "",
      book_id: "",
      title: "",
      cover_image: item.cover_image,
      authors: [],
      summary: null,
      year_published: null,
      average_rating: null,
      genres: [],
    }));
  return [
    { id: -1, display_title: "Top rated this week", description: "Highly rated books readers are loving right now", display_type: "CAROUSEL", image: "", books: toBooks(topRated) },
    { id: -2, display_title: "Popular in fiction", description: "Trending fiction across every genre", display_type: "CAROUSEL", image: "", books: toBooks(topFiction) },
    { id: -3, display_title: "Popular in romance", description: "Love stories capturing readers' hearts", display_type: "CAROUSEL", image: "", books: toBooks(topRomance) },
  ];
}

export default function DiscoveryPage() {
  const [shelves, setShelves] = useState<FeaturedShelf[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchFeaturedShelves(controller.signal)
      .then((data) => setShelves(data.length ? data : fallbackShelves()))
      .catch((err) => {
        if ((err as Error).name !== "AbortError") setShelves(fallbackShelves());
      });
    return () => controller.abort();
  }, []);

  const { pick, carousels, collections } = useMemo(() => {
    const all = shelves ?? [];
    const withBooks = all.filter((s) => s.books.length > 0);
    const hero = withBooks.find((s) => s.display_type === "HERO");
    const carousels = withBooks.filter(
      (s) => s.display_type !== "HERO" && s.display_type !== "COLLECTION"
    );
    const collections = withBooks.filter((s) => s.display_type === "COLLECTION");
    const pick =
      hero?.books[0] ??
      carousels.flatMap((s) => s.books).find((b) => b.title && b.summary) ??
      null;
    return { pick, carousels, collections };
  }, [shelves]);

  const loading = shelves === null;
  const before = carousels.slice(0, 2);
  const after = carousels.slice(2);

  return (
    <div className={styles.page}>
      <SiteHeader />

      <section className={styles.hero} aria-labelledby="discover-heading">
        <div className={styles.heroArt} aria-hidden>
          <Image
            src="/landing/library-engraving.jpg"
            alt=""
            fill
            priority
            sizes="100vw"
            className={styles.heroImage}
          />
        </div>
        <div className={styles.heroInner}>
          <h1 id="discover-heading" className={styles.heroHeading}>
            Find your next book
          </h1>
          <p className={styles.heroLede}>
            Browse this week&apos;s shelves and our own collections, or search the whole catalogue.
          </p>
          <div className={styles.heroSearch}>
            <BookSearch
              mode="navigate"
              size="lg"
              tone="onDark"
              label="Search books and authors"
              placeholder="Search by title, author or ISBN"
            />
          </div>
        </div>
      </section>

      <main id="content" className={styles.main}>
        {loading ? (
          <DiscoverySkeleton />
        ) : (
          <div className={styles.loaded}>
            <div className={styles.column}>
              {pick && <WeeksPick book={pick} />}
              {before.map((shelf) => (
                <LoopCarousel
                  key={shelf.id}
                  books={shelf.books}
                  title={shelf.display_title}
                  description={shelf.description || undefined}
                />
              ))}
            </div>

            <Collections collections={collections} />

            {after.length > 0 && (
              <div className={styles.column}>
                {after.map((shelf) => (
                  <LoopCarousel
                    key={shelf.id}
                    books={shelf.books}
                    title={shelf.display_title}
                    description={shelf.description || undefined}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

function WeeksPick({ book }: { book: FeaturedBook }) {
  const href = bookHref(book);
  const author = authorLine(book);
  const rating = ratingLabel(book.average_rating);
  const genres = (book.genres ?? []).slice(0, 4);

  return (
    <section className={styles.pickSection} aria-labelledby="pick-heading">
      <h2 id="pick-heading" className={styles.pickHeading}>
        Our pick of the week
      </h2>
      <div className={styles.pick}>
      <div className={styles.pickCover}>
        <BookCover src={book.cover_image} title={book.title} author={author} priority>
          <span className={styles.ribbon} aria-hidden>
            <Star />
          </span>
        </BookCover>
      </div>
      <div className={styles.pickText}>
        <h3 className={styles.pickTitle}>{book.title}</h3>
        <p className={styles.pickMeta}>
          <span>{author}</span>
          {book.year_published ? <span>{book.year_published}</span> : null}
          {rating && (
            <span className={styles.pickRating}>
              <Star aria-hidden />
              {rating}
            </span>
          )}
        </p>
        {book.summary && <p className={styles.pickSummary}>{book.summary}</p>}
        {genres.length > 0 && (
          <ul className={styles.pickGenres} aria-label="Genres">
            {genres.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        )}
        {href && (
          <Link href={href} className={styles.pickButton}>
            <span>Open the book</span>
            <ArrowRight aria-hidden />
          </Link>
        )}
      </div>
      </div>
    </section>
  );
}
