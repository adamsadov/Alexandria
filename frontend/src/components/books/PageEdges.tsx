/**
 * The sliver of pages showing past a book's front cover. It scales with the
 * book, so a thumbnail gets a hairline and a big cover a few pixels.
 *
 * BookCover draws it already: use this only for a book drawn some other way.
 * Put it in a positioned box the size of the cover, with the cover above it.
 */
import styles from "./PageEdges.module.css";

export function PageEdges() {
  return <span className={styles.edges} aria-hidden />;
}
