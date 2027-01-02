"use client";

import { BookPeek } from "@/components/books/BookPeek";
import { useBookPeek } from "@/components/books/useBookPeek";
import { Bookcase, ShelfRow } from "@/components/shelves/Bookcase";
import { Stage } from "@/components/ui/Stage";
import { SHELVES } from "./sample";
import { Head } from "./parts";
import shared from "./Landing.module.css";
import styles from "./Shelves.module.css";

export function Shelves() {
  const peek = useBookPeek();
  return (
    <section id="shelves" className={styles.shelves} aria-labelledby="shelves-h">
      <div className={shared.wrap}>
        <Head id="shelves-h" title="Shelves you name yourself">
          Want to read, Reading, Read, Owned and Favorites are there when you arrive. Add as many of your own as you like, and be as honest as you like about
          them.
        </Head>
        <Stage className={styles.case} amount={0.15}>
          <Bookcase>
            {SHELVES.map((shelf, i) => (
              <ShelfRow key={shelf.id} shelf={shelf} index={i} peek={peek} />
            ))}
          </Bookcase>
        </Stage>
        <BookPeek target={peek.target} id={peek.id} />
      </div>
    </section>
  );
}
