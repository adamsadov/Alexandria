/**
 * The small capitals over a title: "The scriptorium", "On the reading stand".
 * `on="band"` is for a page's green band, where it's gold; on paper it's
 * --ax-label, a bronze dark enough to read (--ax-brass is only for rules).
 */
import styles from "./Kicker.module.css";

export function Kicker({ on = "paper", children }: { on?: "paper" | "band"; children: React.ReactNode }) {
  return (
    <p className={styles.kicker} data-on={on}>
      {children}
    </p>
  );
}
