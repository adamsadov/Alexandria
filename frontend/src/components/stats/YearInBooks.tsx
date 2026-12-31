"use client";

/**
 * A year of reading as twelve piles of books. Each finished book is a spine
 * lying on its month's pile: the thicker the spine, the longer the book, and
 * its colour is its genre. Point at one (or Tab to a month) to read its title.
 *
 *        ▄▄▄
 *   ▄▄▄  ███  ▄▄▄
 *   ███  ▀▀▀  ███  …
 *   Jan  Feb  Mar
 *
 * It only draws what it's given, so the profile can use it once the stats
 * backend exists (#64).
 */
import { useMemo, useState, type CSSProperties } from "react";
import { CountUp } from "@/components/ui/CountUp";
import styles from "./YearInBooks.module.css";

export type FinishedBook = { title: string; author: string; pages: number; genre: string; /** 0 is January */ month: number };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const HUES = ["green", "gold", "rust", "blue", "rose"] as const;

export function YearInBooks({ books }: { books: FinishedBook[] }) {
  const [shown, setShown] = useState<FinishedBook | null>(null);
  // the most read genre first; anything past five shares the last colour
  const genres = useMemo(() => {
    const count = new Map<string, number>();
    for (const b of books) count.set(b.genre, (count.get(b.genre) ?? 0) + 1);
    return [...count].sort((a, b) => b[1] - a[1]).map(([name, n], i) => ({ name, n, hue: HUES[Math.min(i, HUES.length - 1)] }));
  }, [books]);
  const hue = (genre: string) => genres.find((g) => g.name === genre)?.hue;
  const pages = books.reduce((sum, b) => sum + b.pages, 0);
  const longest = books.reduce((a, b) => (b.pages > a.pages ? b : a), books[0]);

  return (
    <div className={styles.year}>
      <dl className={styles.totals}>
        <div>
          <dt>Books finished</dt>
          <dd>
            <CountUp value={books.length} />
          </dd>
        </div>
        <div>
          <dt>Pages turned</dt>
          <dd>
            <CountUp value={pages} />
          </dd>
        </div>
        <div className={styles.longest}>
          <dt>Longest</dt>
          <dd>{longest?.title}</dd>
        </div>
      </dl>

      <ol className={styles.piles} onPointerLeave={() => setShown(null)}>
        {MONTHS.map((name, m) => {
          const pile = books.filter((b) => b.month === m);
          return (
            <li key={name} className={styles.pile}>
              <span className={styles.sr}>
                {name}: {pile.length ? pile.map((b) => `${b.title}, ${b.pages} pages`).join("; ") : "no books finished"}
              </span>
              {pile.map((b, i) => (
                <span
                  key={b.title}
                  className={styles.spine}
                  data-hue={hue(b.genre)}
                  data-on={shown === b || undefined}
                  style={
                    {
                      "--thick": `${Math.max(14, Math.min(56, b.pages / 12))}px`,
                      "--lean": `${((b.title.length * 7) % 9) - 4}px`,
                      "--wide": `${84 + ((b.title.length * 5) % 15)}%`,
                      "--m": m,
                      "--i": i,
                    } as CSSProperties
                  }
                  onPointerEnter={() => setShown(b)}
                  aria-hidden
                />
              ))}
              <span className={styles.month} aria-hidden>
                {name}
              </span>
            </li>
          );
        })}
      </ol>

      <div className={styles.foot}>
        <p className={styles.reading} aria-hidden>
          {shown ? (
            <span key={shown.title}>
              <strong>{shown.title}</strong> {shown.author}, {shown.pages} pages
            </span>
          ) : (
            <span key="hint">Pick a spine to see the book.</span>
          )}
        </p>
        <ul className={styles.genres} aria-label="Genres">
          {genres.map((g) => (
            <li key={g.name} data-hue={g.hue}>
              {g.name} <span>{g.n}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
