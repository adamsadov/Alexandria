/**
 * Gold foil lettering on a notebook's cover. With `shine`, light runs across
 * it whenever the nearest [data-foil-host] is hovered or focused; `delay` (ms)
 * lets several lines catch the light one after another.
 *
 *   <Link data-foil-host …>
 *     <Foil shine className={styles.stampTitle}>Dune</Foil>
 *   </Link>
 */
import styles from "./Foil.module.css";

export function Foil({
  shine = false,
  delay = 0,
  className,
  children,
}: {
  shine?: boolean;
  delay?: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={className ? `${styles.foil} ${className}` : styles.foil}
      data-shine={shine || undefined}
      style={delay ? ({ "--shine-delay": `${delay}ms` } as React.CSSProperties) : undefined}
    >
      {children}
    </span>
  );
}
