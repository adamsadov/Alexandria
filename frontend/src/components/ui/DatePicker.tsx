"use client";

/**
 * Pick a day, in Alexandria's own calendar instead of the browser's.
 *
 *   [▦ Thu 14 Jan 2027      ]
 *   ┌ ‹   January 2027    › ┐   press the month's name to jump to another month
 *   │ M  T  W  T  F  S  S   │
 *   │ …  12 13 [14] 15 …    │
 *   │ Today           Clear │
 *   └───────────────────────┘
 *
 *   <DatePicker label="Day" value={day} onChange={setDay} min={today} />
 *
 * Days are "yyyy-mm-dd" ("" for none). Keys: arrows move by a day or a week,
 * Home/End to the week's ends, PageUp/PageDown by a month (with Shift, a
 * year), Enter picks, Escape closes.
 */
import { KeyboardEvent, useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { isoDay, monthGrid, parseDay } from "@/lib/dates";
import { useFloatingPanel } from "./useFloatingPanel";
import styles from "./Pickers.module.css";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = Array.from({ length: 12 }, (_, m) => new Date(2024, m, 1).toLocaleDateString("en-GB", { month: "short" }));

/** The same day some months on, or that month's last day if it's shorter */
function addMonths(day: string, months: number) {
  const d = parseDay(day);
  const last = new Date(d.getFullYear(), d.getMonth() + months + 1, 0).getDate();
  return isoDay(new Date(d.getFullYear(), d.getMonth() + months, Math.min(d.getDate(), last)));
}

function addDays(day: string, days: number) {
  const d = parseDay(day);
  return isoDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
}

type Props = {
  /** What it's for, read out with the day; not shown */
  label: string;
  value: string;
  onChange: (day: string) => void;
  min?: string;
  max?: string;
  id?: string;
  placeholder?: string;
  /** Offer to empty it */
  clearable?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
};

export function DatePicker({
  label,
  value,
  onChange,
  min,
  max,
  id,
  placeholder = "Pick a day",
  clearable,
  disabled,
  invalid,
  className,
}: Props) {
  const panel = useFloatingPanel<HTMLButtonElement>();
  const { open } = panel;
  const today = isoDay(new Date());
  const allowed = (day: string) => (!min || day >= min) && (!max || day <= max);
  const within = (day: string) => (min && day < min ? min : max && day > max ? max : day);

  /** The day the keyboard is on; the month shown is its month */
  const [active, setActive] = useState(value || today);
  const [months, setMonths] = useState(false);
  const [direction, setDirection] = useState<"next" | "prev" | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const takeFocus = useRef(false);

  const year = Number(active.slice(0, 4));
  const month = Number(active.slice(5, 7)) - 1;

  function show() {
    setActive(within(value || today));
    setMonths(false);
    setDirection(null);
    takeFocus.current = true;
    panel.show();
  }

  function go(day: string, focus = false) {
    const next = within(day);
    if (next.slice(0, 7) !== active.slice(0, 7)) setDirection(next > active ? "next" : "prev");
    takeFocus.current = focus;
    setActive(next);
  }

  function pick(day: string) {
    if (!allowed(day)) return;
    onChange(day);
    panel.close();
  }

  useEffect(() => {
    if (!open || months || !takeFocus.current) return;
    takeFocus.current = false;
    grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
  }, [open, active, months]);

  function onKey(e: KeyboardEvent) {
    const weekday = (parseDay(active).getDay() + 6) % 7;
    const to: Record<string, () => string> = {
      ArrowLeft: () => addDays(active, -1),
      ArrowRight: () => addDays(active, 1),
      ArrowUp: () => addDays(active, -7),
      ArrowDown: () => addDays(active, 7),
      Home: () => addDays(active, -weekday),
      End: () => addDays(active, 6 - weekday),
      PageUp: () => addMonths(active, e.shiftKey ? -12 : -1),
      PageDown: () => addMonths(active, e.shiftKey ? 12 : 1),
    };
    if (!to[e.key]) return;
    e.preventDefault();
    go(to[e.key](), true);
  }

  const shown = value
    ? parseDay(value).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    : null;
  const step = months ? 12 : 1;
  const firstOfPage = months ? `${year}-01-01` : `${active.slice(0, 7)}-01`;
  const lastOfPage = months ? `${year}-12-31` : isoDay(new Date(year, month + 1, 0));
  const days = monthGrid(year, month);

  return (
    <div className={styles.root}>
      <button
        ref={panel.trigger}
        type="button"
        id={id}
        className={`${styles.field} ${className ?? ""}`}
        aria-label={`${label}: ${shown ?? "not picked"}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-empty={!shown || undefined}
        data-invalid={invalid || undefined}
        disabled={disabled}
        onClick={() => (open ? panel.close() : show())}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" || open) return;
          e.preventDefault();
          show();
        }}
      >
        <CalendarDays aria-hidden />
        <span>{shown ?? placeholder}</span>
      </button>

      {open && (
        <div {...panel.props} className={styles.panel} role="dialog" aria-label={label}>
          <div className={styles.head}>
            <button
              type="button"
              className={styles.nav}
              aria-label={months ? "Previous year" : "Previous month"}
              disabled={!!min && firstOfPage <= min}
              onClick={() => go(addMonths(active, -step))}
            >
              <ChevronLeft aria-hidden />
            </button>
            <button
              type="button"
              className={styles.title}
              aria-expanded={months}
              aria-label={`${parseDay(active).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}. Choose a month`}
              onClick={() => setMonths((m) => !m)}
            >
              <span aria-live="polite">
                {months ? year : parseDay(active).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
              </span>
              <ChevronDown aria-hidden />
            </button>
            <button
              type="button"
              className={styles.nav}
              aria-label={months ? "Next year" : "Next month"}
              disabled={!!max && lastOfPage >= max}
              onClick={() => go(addMonths(active, step))}
            >
              <ChevronRight aria-hidden />
            </button>
          </div>

          {months ? (
            <div className={styles.months}>
              {MONTHS.map((name, m) => {
                const start = isoDay(new Date(year, m, 1));
                const end = isoDay(new Date(year, m + 1, 0));
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={value.slice(0, 7) === start.slice(0, 7)}
                    data-today={today.slice(0, 7) === start.slice(0, 7) || undefined}
                    disabled={(!!min && end < min) || (!!max && start > max)}
                    onClick={() => {
                      setMonths(false);
                      go(addMonths(active, m - month), true);
                    }}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          ) : (
            <div
              ref={grid}
              key={active.slice(0, 7)}
              className={styles.days}
              data-dir={direction ?? undefined}
              role="grid"
              aria-label={parseDay(active).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
              onKeyDown={onKey}
            >
              <div role="row" className={styles.week}>
                {WEEKDAYS.map((d) => (
                  <span key={d} role="columnheader" aria-label={d}>
                    {d.slice(0, 2)}
                  </span>
                ))}
              </div>
              {[0, 1, 2, 3, 4, 5].map((w) => (
                <div role="row" className={styles.week} key={w}>
                  {days.slice(w * 7, w * 7 + 7).map((date) => {
                    const day = isoDay(date);
                    return (
                      <div role="gridcell" key={day} aria-selected={day === value}>
                        <button
                          type="button"
                          className={styles.day}
                          tabIndex={day === active ? 0 : -1}
                          aria-label={date.toLocaleDateString("en-GB", {
                            weekday: "long",
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                          })}
                          aria-current={day === today ? "date" : undefined}
                          data-picked={day === value || undefined}
                          data-out={date.getMonth() !== month || undefined}
                          disabled={!allowed(day)}
                          onClick={() => pick(day)}
                        >
                          {date.getDate()}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}

          {(allowed(today) || (clearable && value)) && (
            <div className={styles.foot}>
              {allowed(today) && (
                <button type="button" className={styles.quiet} onClick={() => pick(today)}>
                  Today
                </button>
              )}
              {clearable && value && (
                <button
                  type="button"
                  className={styles.quiet}
                  onClick={() => {
                    onChange("");
                    panel.close();
                  }}
                >
                  Clear
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
