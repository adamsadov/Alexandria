/**
 * Placeholders for everything below the hero while the shelves load: the
 * week's pick, two shelves, the collections band and one more shelf, in the
 * same sizes as the real thing so nothing jumps when it arrives.
 */
import styles from "./DiscoverySkeleton.module.css";

function ShelfSkeleton({ deep = false }: { deep?: boolean }) {
  return (
    <div className={styles.shelf} data-deep={deep || undefined}>
      <span className={styles.line} style={{ width: "min(320px, 60%)", height: 28 }} />
      <span className={styles.line} style={{ width: "min(460px, 80%)", height: 14 }} />
      <div className={styles.row}>
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className={styles.book}>
            <span className={styles.cover} />
            <span className={styles.line} style={{ width: "85%", height: 12 }} />
            <span className={styles.line} style={{ width: "55%", height: 10 }} />
          </span>
        ))}
      </div>
    </div>
  );
}

export function DiscoverySkeleton() {
  return (
    <div className={styles.root} aria-busy="true" aria-label="Loading shelves">
      <div className={styles.page}>
        <div className={styles.pick}>
          <span className={styles.pickCover} />
          <div className={styles.pickText}>
            <span className={styles.line} style={{ width: 180, height: 16 }} />
            <span className={styles.line} style={{ width: "75%", height: 44 }} />
            <span className={styles.line} style={{ width: "40%", height: 16 }} />
            <span className={styles.line} style={{ width: "100%", height: 12, marginTop: 12 }} />
            <span className={styles.line} style={{ width: "96%", height: 12 }} />
            <span className={styles.line} style={{ width: "88%", height: 12 }} />
            <span className={styles.line} style={{ width: 150, height: 44, marginTop: 16, borderRadius: 10 }} />
          </div>
        </div>
        <ShelfSkeleton />
        <ShelfSkeleton />
      </div>
      <div className={styles.band}>
        <div className={styles.page}>
          <span className={styles.line} style={{ width: "min(420px, 70%)", height: 40 }} />
          <span className={styles.line} style={{ width: "min(520px, 85%)", height: 14 }} />
          <div className={styles.cards}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={styles.card} />
            ))}
          </div>
        </div>
      </div>
      <div className={styles.page}>
        <ShelfSkeleton />
      </div>
    </div>
  );
}

export default DiscoverySkeleton;
