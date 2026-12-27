/** The journals pages while they load: the same band, with notebooks and a ruled page shimmering in place */
import Image from "next/image";
import { Kicker } from "@/components/ui/Kicker";
import list from "./JournalsPage.module.css";
import book from "./NotebookPage.module.css";
import styles from "./JournalsSkeleton.module.css";

export function JournalsSkeleton() {
  return (
    <div className={list.page} aria-busy="true" aria-label="Bringing out your journals">
      <header className={list.band}>
        <Image src="/landing/library-engraving.jpg" alt="" aria-hidden fill priority sizes="100vw" className={list.bandArt} />
        <div className={list.bandInner}>
          <div>
            <Kicker on="band">The scriptorium</Kicker>
            <h1 className={list.title}>Your journals</h1>
            <span className={`${styles.bar} ${styles.onDark}`} style={{ width: 300, marginTop: 18 }} />
          </div>
        </div>
      </header>
      <div className={list.desk}>
        <div className={list.deskHead}>
          <span className={styles.bar} style={{ width: 180, height: 26 }} />
        </div>
        <ul className={list.notebooks}>
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i} style={{ "--i": i } as React.CSSProperties}>
              <span className={styles.notebook} style={{ animationDelay: `${i * 90}ms` }} />
              <span className={styles.bar} style={{ width: "60%", marginTop: 18 }} />
              <span className={styles.bar} style={{ width: "85%", marginTop: 8 }} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function NotebookSkeleton() {
  return (
    <div className={book.page} aria-busy="true" aria-label="Opening the notebook">
      <header className={book.band}>
        <Image src="/landing/library-engraving.jpg" alt="" aria-hidden fill priority sizes="100vw" className={book.bandArt} />
        <div className={book.bandInner}>
          <span className={`${styles.bar} ${styles.onDark}`} style={{ width: 120, marginBottom: 40 }} />
          <span className={`${styles.bar} ${styles.onDark}`} style={{ width: 150, marginBottom: 14 }} />
          <span className={`${styles.bar} ${styles.onDark}`} style={{ width: "min(420px, 70%)", height: 44 }} />
        </div>
      </header>
      <div className={book.desk}>
        <aside className={book.aside}>
          <div className={book.bookLink}>
            <span className={styles.cover} />
            <span>
              <span className={styles.bar} style={{ width: "90%" }} />
              <span className={styles.bar} style={{ width: "60%", marginTop: 8 }} />
            </span>
          </div>
          <span className={styles.bar} style={{ width: "100%", height: 48 }} />
          <span className={styles.bar} style={{ width: "100%", height: 6 }} />
        </aside>
        <section className={book.binder}>
          <div className={styles.tabs}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={styles.tab} style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </div>
          <div className={`${book.sheet} ${styles.sheet}`}>
            <div className={book.sheetHead}>
              <span className={styles.ink} style={{ width: 160 }} />
            </div>
            <div className={book.lines}>
              <span className={styles.ink} style={{ width: "48%", height: 20, marginTop: 6 }} />
              {[92, 86, 95, 70, 88, 40].map((w, i) => (
                <span key={i} className={styles.ink} style={{ width: `${w}%`, marginTop: 14, animationDelay: `${i * 80}ms` }} />
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
