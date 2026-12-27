/**
 * Gold foil lettering on a notebook's cover. With `shine`, it glows for a
 * moment whenever the nearest [data-foil-host] is hovered or focused.
 *
 *   <Link data-foil-host …>
 *     <Foil shine className={styles.stampTitle}>Dune</Foil>
 *   </Link>
 */
import styles from "./Foil.module.css";

export function Foil({
  shine = false,
  className,
  children,
}: {
  shine?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span className={className ? `${styles.foil} ${className}` : styles.foil} data-shine={shine || undefined}>
      {children}
    </span>
  );
}
