/**
 * A name tag that pops up over a small control on hover or keyboard focus,
 * instead of the browser's own title box:
 *
 *   <Tip label="Lavender"><button aria-label="Lavender" … /></Tip>
 *
 * It's only for the eye: give the control its own aria-label. `align="start"`
 * lines it up with the control's left edge, for the first one in a row.
 */
import styles from "./Tip.module.css";

export function Tip({
  label,
  align = "center",
  children,
}: {
  label: string;
  align?: "center" | "start";
  children: React.ReactNode;
}) {
  return (
    <span className={styles.host} data-align={align}>
      {children}
      <span className={styles.tip} aria-hidden>
        {label}
      </span>
    </span>
  );
}
