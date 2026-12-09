"use client";

/**
 * Curated collections: shelves the Alexandria team puts together, set apart
 * in a dark green band. Make one in Django admin under Discovery > Featured
 * shelves with display type "Curated Collection".
 *
 * Each collection is a card of fanned covers (or its own artwork); choosing a
 * card opens its books on a looping shelf below. With no collections yet, the
 * band holds the place with "coming soon" cards.
 */
import { useState } from "react";
import Image from "next/image";
import { FeaturedShelf } from "@/lib/discovery";
import { BookCover } from "@/components/books/BookCover";
import { LoopCarousel } from "./LoopCarousel";
import styles from "./Collections.module.css";

export function Collections({ collections }: { collections: FeaturedShelf[] }) {
  const [selected, setSelected] = useState(0);
  const current = collections[selected] ?? collections[0];

  return (
    <section className={styles.band} aria-labelledby="collections-heading">
      <Image className={styles.art} src="/alexandria-library.jpg" alt="" aria-hidden fill sizes="100vw" />
      <div className={styles.inner}>
        <div className={styles.intro}>
          <h2 id="collections-heading" className={styles.heading}>
            Collections from Alexandria
          </h2>
          <p className={styles.lede}>
            {collections.length > 0
              ? "Reading lists we put together by hand, around a theme, a place or a feeling."
              : "We're putting together our first reading lists by hand. They'll appear here."}
          </p>
        </div>

        {collections.length > 0 ? (
          <>
            <div className={styles.cards} role="group" aria-label="Choose a collection">
              {collections.map((collection, index) => (
                <button
                  key={collection.id}
                  type="button"
                  className={styles.card}
                  aria-pressed={index === selected}
                  onClick={() => setSelected(index)}
                >
                  <span className={styles.fan} aria-hidden>
                    {collection.image ? (
                      <img className={styles.cardArt} src={collection.image} alt="" loading="lazy" />
                    ) : (
                      collection.books.slice(0, 3).map((book, i) => (
                        <span key={book.id} className={styles.fanBook} data-i={i}>
                          <BookCover src={book.cover_image} title={book.title} />
                        </span>
                      ))
                    )}
                  </span>
                  <span className={styles.cardText}>
                    <span className={styles.cardTitle}>{collection.display_title}</span>
                    <span className={styles.cardCount}>
                      {collection.books.length} {collection.books.length === 1 ? "book" : "books"}
                    </span>
                  </span>
                </button>
              ))}
            </div>

            {current && current.books.length > 0 && (
              <div key={current.id} className={styles.open}>
                <LoopCarousel
                  books={current.books}
                  title={current.display_title}
                  description={current.description || undefined}
                  tone="deep"
                  headingLevel={3}
                />
              </div>
            )}
          </>
        ) : (
          <ul className={styles.cards} aria-label="Collections coming soon">
            {[0, 1, 2].map((n) => (
              <li key={n} className={styles.placeholder}>
                <span className={styles.fan} aria-hidden>
                  {[0, 1, 2].map((i) => (
                    <span key={i} className={styles.fanBook} data-i={i}>
                      <span className={styles.ghostBook} />
                    </span>
                  ))}
                </span>
                <span className={styles.cardText}>
                  <span className={styles.cardTitle}>Coming soon</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export default Collections;
