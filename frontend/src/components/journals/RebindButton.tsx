"use client";

/**
 * Change a notebook's cover without opening it: a small button by the notebook
 * on the desk that floats the same CoverPicker the journal's own page has.
 */
import { useId } from "react";
import { Palette } from "lucide-react";
import { useFloatingPanel } from "@/components/ui/useFloatingPanel";
import type { JournalColor } from "@/lib/journals";
import { CoverPicker } from "./CoverPicker";
import styles from "./RebindButton.module.css";

export function RebindButton({
  title,
  color,
  error,
  onChange,
}: {
  title: string;
  color: JournalColor;
  error?: string | null;
  onChange: (color: JournalColor) => void;
}) {
  const id = useId();
  const menu = useFloatingPanel<HTMLButtonElement>();
  return (
    <>
      <button
        ref={menu.trigger}
        type="button"
        className={styles.button}
        onClick={menu.toggle}
        aria-expanded={menu.open}
        aria-controls={menu.open ? id : undefined}
        aria-label={`Change the cover of ${title}`}
      >
        <Palette aria-hidden />
      </button>
      {menu.open && (
        <div {...menu.props} id={id} className={styles.panel} role="group" aria-label={`The cover of ${title}`}>
          <CoverPicker value={color} onChange={onChange} />
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </div>
      )}
    </>
  );
}
