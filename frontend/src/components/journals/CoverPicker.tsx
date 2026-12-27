"use client";

/**
 * Pick the cloth a journal is bound in: a row of little notebooks, house green
 * first, then the pastels. A radio group, so arrow keys move between them.
 */
import { useId, useRef, type KeyboardEvent } from "react";
import { Tip } from "@/components/ui/Tip";
import { JOURNAL_COLORS, type JournalColor } from "@/lib/journals";
import covers from "./covers.module.css";
import styles from "./CoverPicker.module.css";

export function CoverPicker({
  value,
  onChange,
  disabled,
}: {
  value: JournalColor;
  onChange: (color: JournalColor) => void;
  disabled?: boolean;
}) {
  const labelId = useId();
  const group = useRef<HTMLDivElement>(null);
  const current = JOURNAL_COLORS.find((c) => c.id === value) ?? JOURNAL_COLORS[0];

  function onKeyDown(e: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = JOURNAL_COLORS.findIndex((c) => c.id === value);
    const next = JOURNAL_COLORS[(i + step + JOURNAL_COLORS.length) % JOURNAL_COLORS.length];
    onChange(next.id);
    group.current?.querySelector<HTMLElement>(`[data-color="${next.id}"]`)?.focus();
  }

  return (
    <div className={styles.picker}>
      <p className={styles.label} id={labelId}>
        Cover <span className={styles.name}>{current.label}</span>
      </p>
      <div ref={group} className={styles.swatches} role="radiogroup" aria-labelledby={labelId} onKeyDown={onKeyDown}>
        {JOURNAL_COLORS.map((color, i) => {
          const on = color.id === value;
          return (
            <Tip key={color.id} label={color.label} align={i ? "center" : "start"}>
              <button
                type="button"
                role="radio"
                aria-checked={on}
                aria-label={color.label}
                tabIndex={on ? 0 : -1}
                disabled={disabled}
                className={`${styles.swatch} ${covers.cloth}`}
                data-color={color.id}
                onClick={() => onChange(color.id)}
              >
                <span className={styles.frame} aria-hidden />
              </button>
            </Tip>
          );
        })}
      </div>
    </div>
  );
}
