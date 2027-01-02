"use client";

/**
 * One journal as a cloth-bound notebook: the back board, the pages, and a cover
 * stamped in gold foil, held shut by a red strap (with a brass lock when it's
 * private). Change `color` and the old cloth peels away.
 *
 * It's only the drawing. Whatever holds it (a link, a button) wears
 * `notebookHost` and data-foil-host, plus data-locked when it's private, and
 * then hovering opens the cover a little. data-open keeps it open.
 */
import { useState } from "react";
import type { JournalColor } from "@/lib/journals";
import { Foil } from "./Foil";
import covers from "./covers.module.css";
import styles from "./JournalsPage.module.css";

export const notebookHost = styles.card;

export function Notebook({
  title,
  authors,
  color,
  isPrivate = false,
  firstLine,
}: {
  title: string;
  authors?: string | null;
  color: JournalColor;
  isPrivate?: boolean;
  /** What shows on the first page as the cover opens */
  firstLine?: string | null;
}) {
  const [worn, setWorn] = useState(color);
  // the cloth just replaced, peeling off the new one
  const [old, setOld] = useState<{ color: JournalColor; key: number } | null>(null);
  if (color !== worn) {
    setOld((o) => ({ color: worn, key: (o?.key ?? 0) + 1 }));
    setWorn(color);
  }

  return (
    <span className={`${styles.notebook} ${covers.cloth}`} data-color={color} aria-hidden>
      {/* The back board, showing as a thin edge around the pages */}
      <span className={styles.backBoard} />
      <span className={styles.leaves}>
        <span className={styles.firstPage}>
          <span className={styles.firstLine}>{firstLine}</span>
        </span>
      </span>
      <span className={styles.cover}>
        {old && <span key={old.key} className={`${styles.oldCloth} ${covers.cloth}`} data-color={old.color} onAnimationEnd={() => setOld(null)} />}
        <span className={styles.spine} />
        {/* Stamped in gold foil, the way a cloth-bound notebook is titled */}
        <span className={styles.stamp}>
          <Foil className={styles.stampKicker}>Reading journal</Foil>
          <Foil shine className={styles.stampTitle}>
            {title}
          </Foil>
          <span className={styles.stampRule} />
          {authors && <Foil className={styles.stampBy}>{authors}</Foil>}
        </span>
        <span className={styles.strap}>
          {isPrivate && (
            <span className={styles.clasp}>
              <span className={styles.shackle} />
              <span className={styles.lockBody}>
                <span className={styles.keyhole} />
              </span>
            </span>
          )}
        </span>
      </span>
      <span className={styles.ribbon} />
    </span>
  );
}
