/**
 * A number shown as rolling reels: each digit is a strip of 0–9 that slides
 * to its new value, so stepping 120 → 130 spins the tens reel. Columns are
 * keyed from the right, so the ones reel stays put when a digit is added.
 * Decorative: give the real value to screen readers elsewhere.
 */
import styles from "./Odometer.module.css";

const REEL = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** ``pad`` keeps leading zeros: 5 with pad 2 is 05, as in 7:05. */
export function Odometer({ value, pad = 1, className }: { value: number; pad?: number; className?: string }) {
  const digits = String(Math.max(0, Math.round(value))).padStart(pad, "0").split("");
  return (
    <span className={`${styles.odometer} ${className ?? ""}`} aria-hidden>
      {digits.map((d, i) => (
        <span key={digits.length - i} className={styles.column}>
          <span className={styles.reel} style={{ "--d": Number(d) } as React.CSSProperties}>
            {REEL.map((n) => (
              <span key={n}>{n}</span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}
