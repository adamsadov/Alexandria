/**
 * Placeholders while a search runs: the closest match and a few shelves of
 * books, in the same sizes as the real results so nothing jumps.
 */
import styles from "./search.module.css";

export function SearchSkeleton() {
  return (
    <div className={styles.skeleton} aria-busy="true" aria-label="Searching">
      <div className={styles.best}>
        <span className={styles.skLine} style={{ width: 220, height: 30 }} />
        <div className={styles.bestBody}>
          <span className={`${styles.skBlock} ${styles.skCover}`} />
          <div className={styles.skText}>
            <span className={styles.skLine} style={{ width: "70%", height: 40 }} />
            <span className={styles.skLine} style={{ width: "35%", height: 16 }} />
            <span className={styles.skLine} style={{ width: "100%", height: 12, marginTop: 14 }} />
            <span className={styles.skLine} style={{ width: "94%", height: 12 }} />
            <span className={styles.skLine} style={{ width: "82%", height: 12 }} />
            <span className={styles.skLine} style={{ width: 160, height: 44, marginTop: 18, borderRadius: 10 }} />
          </div>
        </div>
      </div>
      <div className={styles.shelves}>
        <span className={styles.skLine} style={{ width: 260, height: 30 }} />
        <ul className={styles.grid}>
          {Array.from({ length: 12 }, (_, i) => (
            <li key={i} className={styles.cell}>
              <span className={styles.ledge} aria-hidden />
              <span className={styles.skBook}>
                <span className={`${styles.skBlock} ${styles.skCover}`} />
                <span className={styles.skLine} style={{ width: "85%", height: 12 }} />
                <span className={styles.skLine} style={{ width: "55%", height: 10 }} />
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default SearchSkeleton;
