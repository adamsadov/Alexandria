"use client";

/**
 * Editions: a book, how many of it there are, and a hand of its covers. Pick
 * another book and the hand is dealt again; point at a cover to lift it and
 * read which printing it is.
 */
import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { BookCover } from "@/components/books/BookCover";
import { Odometer } from "@/components/club/room/Odometer";
import { Stage } from "@/components/ui/Stage";
import { CATALOGUE, EDITIONS } from "./books";
import { Head } from "./parts";
import shared from "./Landing.module.css";
import styles from "./Editions.module.css";

export function Editions() {
  const [at, setAt] = useState(0);
  const book = EDITIONS[at];
  const [picked, setPicked] = useState(4);
  const edition = book.editions[Math.min(picked, book.editions.length - 1)];
  const facts = [edition.format, edition.language, edition.pages && `${edition.pages} pages`, edition.publisher].filter(Boolean);

  return (
    <section id="editions" className={styles.editions} aria-labelledby="editions-h">
      <div className={shared.wrap}>
        <Head id="editions-h" title="One story, a thousand covers">
          The paperback you dropped in the bath and the Russian hardback you can&rsquo;t read are not the same book. Alexandria gives each one its own page,{" "}
          {CATALOGUE.editions.toLocaleString("en-GB")} editions so far, so you can shelve the exact copy you own.
        </Head>

        <div className={styles.table}>
          <div className={styles.pick}>
            <p className={styles.count}>
              <span className={styles.number}>
                <Thousands value={book.count} />
                <span className={shared.sr}>{book.count.toLocaleString("en-GB")}</span>
              </span>
              <span>editions of</span>
            </p>
            <div className={styles.books} role="group" aria-label="Pick a book">
              {EDITIONS.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  aria-pressed={i === at}
                  onClick={() => {
                    setAt(i);
                    setPicked(4);
                  }}
                >
                  {b.title}
                </button>
              ))}
            </div>
            <Link href={`/book/${book.id}`} className={styles.all}>
              See every edition of {book.title}
            </Link>
          </div>

          <div className={styles.right}>
            <Stage className={styles.fan}>
              <div key={book.id} className={styles.hand}>
                {book.editions.map((e, i) => (
                  <button
                    key={e.isbn}
                    type="button"
                    className={styles.card}
                    style={{ "--n": i - (book.editions.length - 1) / 2, "--i": i } as CSSProperties}
                    aria-pressed={e === edition}
                    aria-label={`${e.year} ${e.language} edition, ${e.publisher}`}
                    onPointerEnter={(ev) => ev.pointerType === "mouse" && setPicked(i)}
                    onFocus={() => setPicked(i)}
                    onClick={() => setPicked(i)}
                  >
                    <BookCover src={`https://covers.openlibrary.org/b/id/${e.cover}-L.jpg`} title={book.title} author={book.author} />
                  </button>
                ))}
              </div>
            </Stage>
            <p className={styles.facts} aria-live="polite">
              <span key={edition.isbn}>
                <strong>{edition.year}</strong>
                {facts.map((f) => (
                  <span key={String(f)}>{f}</span>
                ))}
              </span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

/** 1910 as rolling reels, with its comma: "1,910" */
function Thousands({ value }: { value: number }) {
  if (value < 1000) return <Odometer value={value} />;
  return (
    <>
      <Odometer value={Math.floor(value / 1000)} />
      <span aria-hidden>,</span>
      <Odometer value={value % 1000} pad={3} />
    </>
  );
}
