"use client";

import { useState } from "react";
import { Pause, Play } from "lucide-react";
import { ShelfBook } from "@/components/books/ShelfBook";
import { BookSearch } from "@/components/search/BookSearch";
import { Rise, Stage } from "@/components/ui/Stage";
import type { ShelfBookData } from "@/lib/books";
import { BOOKS as B } from "./books";
import { Head } from "./parts";
import shared from "./Landing.module.css";
import styles from "./Catalogue.module.css";

const ROWS = [
  [B.dune, B.pride, B.fourthWing, B.nineteen84, B.coraline, B.achilles, B.littleWomen, B.sixOfCrows, B.solitude, B.readyPlayerOne, B.shining, B.charlottesWeb],
  [
    B.emma,
    B.jurassicPark,
    B.heartstopper,
    B.janeEyre,
    B.martian,
    B.midnightLibrary,
    B.treasureIsland,
    B.lotr,
    B.bellJar,
    B.hailMary,
    B.secretGarden,
    B.lifeOfPi,
  ],
];

export function Catalogue() {
  const [still, setStill] = useState(false);
  return (
    <section id="catalogue" className={styles.catalogue} aria-labelledby="catalogue-h">
      <div className={shared.wrap}>
        <Head id="catalogue-h" title="A catalogue to get lost in" centre>
          Every book has a page of its own, with its author, its reviews and the clubs reading it now. Go on, look one up.
        </Head>
        <Rise delay={120} className={styles.search}>
          <BookSearch mode="navigate" size="lg" label="Search books and authors" placeholder="Try a title, an author or an ISBN" />
        </Rise>
      </div>
      <Stage loop amount={0.05} className={styles.rows}>
        {ROWS.map((row, i) => (
          <Drift key={i} books={row} back={i === 1} still={still} />
        ))}
      </Stage>
      <div className={`${shared.wrap} ${styles.foot}`}>
        <button type="button" className={styles.pause} onClick={() => setStill((s) => !s)}>
          {still ? <Play aria-hidden /> : <Pause aria-hidden />}
          {still ? "Let the books drift" : "Hold the books still"}
        </button>
      </div>
    </section>
  );
}

/** A row that slides along for ever: the same books twice, moved by exactly one set */
function Drift({ books, back, still }: { books: ShelfBookData[]; back: boolean; still: boolean }) {
  return (
    <div className={styles.row} data-back={back || undefined} data-still={still || undefined}>
      {[0, 1].map((copy) => (
        <ul key={copy} aria-hidden={copy > 0 || undefined}>
          {books.map((book) => (
            <li key={book.key}>
              <ShelfBook book={book} caption={false} copy={copy > 0} />
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
