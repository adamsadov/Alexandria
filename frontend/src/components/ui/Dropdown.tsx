"use client";

/**
 * A small single-choice dropdown in Alexandria's style, to use instead of a
 * native <select> (whose open list can't be styled). It's a button that
 * opens a listbox:
 *   - click, Enter, Space or ↓/↑ opens it, with the current choice focused
 *   - ↑/↓, Home/End and typing a letter move; Enter/Space picks; Esc/Tab close
 *   - clicking outside closes it
 *
 *   <Dropdown label="Sort reviews" value={sort} onChange={setSort}
 *     options={[{ value: "new", label: "Newest" }, ...]} />
 */
import { KeyboardEvent, ReactNode, useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import styles from "./Dropdown.module.css";

export type DropdownOption<T extends string | number> = {
  value: T;
  label: string;
  icon?: ReactNode;
  /** a quiet note shown after the label in the list only, e.g. a count */
  meta?: string;
};

type Props<T extends string | number> = {
  /** read by screen readers; not shown */
  label: string;
  value: T;
  options: DropdownOption<T>[];
  onChange: (value: T) => void;
  align?: "start" | "end";
  className?: string;
};

export function Dropdown<T extends string | number>({ label, value, options, onChange, align = "start", className }: Props<T>) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const selected = options[selectedIndex];

  const show = (index = selectedIndex) => {
    setActive(index);
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  const pick = (index: number) => {
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
    close();
  };

  useEffect(() => {
    if (!open) return;
    list.current?.focus();
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const onButtonKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      show();
    }
  };

  const onListKey = (e: KeyboardEvent) => {
    const last = options.length - 1;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setActive((i) => Math.min(i + 1, last));
        break;
      case "ArrowUp":
        e.preventDefault();
        setActive((i) => Math.max(i - 1, 0));
        break;
      case "Home":
        e.preventDefault();
        setActive(0);
        break;
      case "End":
        e.preventDefault();
        setActive(last);
        break;
      case "Enter":
      case " ":
        e.preventDefault();
        pick(active);
        break;
      case "Escape":
        e.preventDefault();
        close();
        break;
      case "Tab":
        close(false);
        break;
      default:
        if (e.key.length === 1) {
          const letter = e.key.toLowerCase();
          const order = [...options.slice(active + 1), ...options.slice(0, active + 1)];
          const hit = order.find((o) => o.label.toLowerCase().startsWith(letter));
          if (hit) setActive(options.indexOf(hit));
        }
    }
  };

  return (
    <div ref={root} className={`${styles.dropdown} ${className ?? ""}`} data-open={open || undefined}>
      <button
        ref={button}
        type="button"
        className={styles.button}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-label={`${label}: ${selected?.label ?? ""}`}
        onClick={() => (open ? close() : show())}
        onKeyDown={onButtonKey}
      >
        {selected?.icon}
        <span className={styles.value}>{selected?.label}</span>
        <ChevronDown aria-hidden className={styles.chevron} />
      </button>

      {open && (
        <ul
          ref={list}
          id={`${id}-list`}
          role="listbox"
          tabIndex={-1}
          aria-label={label}
          aria-activedescendant={`${id}-${active}`}
          className={styles.list}
          data-align={align}
          onKeyDown={onListKey}
        >
          {options.map((o, i) => (
            <li
              key={String(o.value)}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o.value === value}
              data-active={i === active || undefined}
              className={styles.option}
              style={{ "--i": i } as React.CSSProperties}
              onPointerMove={() => setActive(i)}
              onClick={() => pick(i)}
            >
              {o.icon}
              <span>{o.label}</span>
              {o.meta && <span className={styles.meta}>{o.meta}</span>}
              <Check aria-hidden className={styles.tick} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default Dropdown;
