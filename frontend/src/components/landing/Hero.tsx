import Image from "next/image";
import { ShelfBook } from "@/components/books/ShelfBook";
import { BOOKS } from "./books";
import { JoinButton } from "./parts";
import shared from "./Landing.module.css";
import styles from "./Hero.module.css";

const SHELF = [
  BOOKS.gatsby,
  BOOKS.littlePrince,
  BOOKS.crawdads,
  BOOKS.dracula,
  BOOKS.alice,
  BOOKS.mockingbird,
  BOOKS.hobbit,
  BOOKS.treasureIsland,
  BOOKS.matilda,
];

export function Hero() {
  return (
    <section className={styles.hero} aria-labelledby="hero-h">
      <div className={`${shared.wrap} ${styles.words}`}>
        <h1 id="hero-h" className={styles.title}>
          A library for you and your book club
        </h1>
        <div className={styles.side}>
          <p>Keep every book on a shelf, read one together on a schedule everyone can see, and write what you really thought in a journal.</p>
          <div className={styles.actions}>
            <JoinButton />
            <a href="#catalogue" className={shared.quiet}>
              Search the catalogue
            </a>
          </div>
        </div>
      </div>
      <div className={styles.stage}>
        <div className={styles.engraving}>
          <Image
            src="/landing/library-engraving.jpg"
            alt="An engraving of the ancient Library of Alexandria: scholars reading scrolls at a table between carved columns, and a man on a ladder taking scrolls from the shelves"
            fill
            priority
            sizes="100vw"
          />
        </div>
        <ul className={styles.shelf} aria-label="Books from the catalogue">
          {SHELF.map((book, i) => (
            <li key={book.key} style={{ "--i": i } as React.CSSProperties}>
              <ShelfBook book={book} caption={false} priority />
            </li>
          ))}
        </ul>
        <div className={styles.plank} aria-hidden />
      </div>
    </section>
  );
}
