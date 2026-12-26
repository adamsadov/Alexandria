"use client";

/**
 * Pick a time of day, in place of the browser's own.
 *
 *   [◷ 7:30 PM          ]
 *   ┌ [ 7 ] : [30]  AM|PM ┐   type an exact time…
 *   │ Hour    1  2 … 12   │   …or press an hour and a minute
 *   │ Minute  00 05 … 55  │
 *   │                Done │
 *   └─────────────────────┘
 *
 *   <TimePicker label="Time" value={time} onChange={setTime} />
 *
 * Times are "HH:MM" in 24 hours ("" for none), and shown as 7:30 PM. Typing
 * 19 for the hour means 7 PM. The digits roll to a new time, in the field and
 * in the boxes; a box you are typing in shows plain text.
 */
import { KeyboardEvent, useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { Odometer } from "@/components/club/room/Odometer";
import { clockLabel } from "@/lib/dates";
import { useFloatingPanel } from "./useFloatingPanel";
import styles from "./Pickers.module.css";

const HOURS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
const two = (n: number) => String(n).padStart(2, "0");

type Props = {
  /** What it's for, read out with the time; not shown */
  label: string;
  value: string;
  onChange: (time: string) => void;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
};

export function TimePicker({ label, value, onChange, id, placeholder = "Pick a time", disabled, invalid, className }: Props) {
  const panel = useFloatingPanel<HTMLButtonElement>();
  const { open } = panel;
  const [h, m] = value ? value.split(":").map(Number) : [19, 0];
  const pm = h >= 12;
  const hour = h % 12 || 12;

  // What's typed, until it's a time
  const [typed, setTyped] = useState<{ hour?: string; minute?: string }>({});

  const set = (hour12: number, minute: number, isPm: boolean) => onChange(`${two((hour12 % 12) + (isPm ? 12 : 0))}:${two(minute)}`);

  useEffect(() => {
    if (!open) return;
    setTyped({});
    const at = panel.panel.current?.querySelector<HTMLElement>('[aria-label="Hour"] [tabindex="0"]');
    at?.focus({ preventScroll: true });
  }, [open, panel.panel]);

  function typeHour(text: string) {
    const digits = text.replace(/\D/g, "").slice(0, 2);
    setTyped((t) => ({ ...t, hour: digits }));
    const n = Number(digits);
    if (digits === "" || n > 23 || digits === "0") return;
    if (n === 0 || n > 12) set(n % 12 || 12, m, n > 12);
    else set(n, m, pm);
  }

  function typeMinute(text: string) {
    const digits = text.replace(/\D/g, "").slice(0, 2);
    setTyped((t) => ({ ...t, minute: digits }));
    if (digits !== "" && Number(digits) < 60) set(hour, Number(digits), pm);
  }

  const boxKeys = (e: KeyboardEvent) => {
    if (e.key !== "Enter") return;
    e.preventDefault(); // not the form's
    panel.close();
  };

  return (
    <div className={styles.root}>
      <button
        ref={panel.trigger}
        type="button"
        id={id}
        className={`${styles.field} ${className ?? ""}`}
        aria-label={`${label}: ${value ? clockLabel(value) : "not picked"}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-empty={!value || undefined}
        data-invalid={invalid || undefined}
        disabled={disabled}
        onClick={panel.toggle}
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" || open) return;
          e.preventDefault();
          panel.show();
        }}
      >
        <Clock aria-hidden />
        {value ? (
          <span className={styles.time} aria-hidden>
            <Odometer value={hour} />
            <i>:</i>
            <Odometer value={m} pad={2} />
            <span className={styles.halfReel} data-pm={pm || undefined}>
              <span>
                <b>AM</b>
                <b>PM</b>
              </span>
            </span>
          </span>
        ) : (
          <span>{placeholder}</span>
        )}
      </button>

      {open && (
        <div {...panel.props} className={styles.panel} role="dialog" aria-label={label}>
          <div className={styles.clock}>
            <span className={styles.box} data-set={value ? true : undefined}>
              <input
                inputMode="numeric"
                autoComplete="off"
                aria-label="Hour, typed"
                value={typed.hour ?? (value ? String(hour) : "")}
                placeholder="7"
                onFocus={(e) => e.target.select()}
                onChange={(e) => typeHour(e.target.value)}
                onBlur={() => setTyped((t) => ({ ...t, hour: undefined }))}
                onKeyDown={boxKeys}
              />
              {value && <Odometer value={hour} className={styles.boxRoll} />}
            </span>
            <b aria-hidden>:</b>
            <span className={styles.box} data-set={value ? true : undefined}>
              <input
                inputMode="numeric"
                autoComplete="off"
                aria-label="Minute, typed"
                value={typed.minute ?? (value ? two(m) : "")}
                placeholder="00"
                onFocus={(e) => e.target.select()}
                onChange={(e) => typeMinute(e.target.value)}
                onBlur={() => setTyped((t) => ({ ...t, minute: undefined }))}
                onKeyDown={boxKeys}
              />
              {value && <Odometer value={m} pad={2} className={styles.boxRoll} />}
            </span>
            <div className={styles.half} role="group" aria-label="Morning or evening" data-pm={pm || undefined}>
              <button type="button" aria-pressed={!pm} onClick={() => set(hour, m, false)}>
                AM
              </button>
              <button type="button" aria-pressed={pm} onClick={() => set(hour, m, true)}>
                PM
              </button>
            </div>
          </div>

          <Choices title="Hour" options={HOURS} picked={value ? hour : null} show={String} onPick={(n) => set(n, m, pm)} />
          <Choices title="Minute" options={MINUTES} picked={value ? m : null} show={two} onPick={(n) => set(hour, n, pm)} />

          <div className={styles.foot} data-end>
            <button type="button" className={styles.done} onClick={() => panel.close()}>
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const PER_ROW = 6;

/** Two rows of numbers; arrows move among them */
function Choices({
  title,
  options,
  picked,
  show,
  onPick,
}: {
  title: string;
  options: number[];
  picked: number | null;
  show: (n: number) => string;
  onPick: (n: number) => void;
}) {
  const at = Math.max(0, options.indexOf(picked ?? options[0]));

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const by: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -PER_ROW, ArrowDown: PER_ROW };
    if (!(e.key in by)) return;
    e.preventDefault();
    const buttons = [...e.currentTarget.querySelectorAll("button")];
    const from = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[from + by[e.key]]?.focus();
  }

  return (
    <div className={styles.choices}>
      <span aria-hidden>{title}</span>
      <div role="group" aria-label={title} onKeyDown={onKey}>
        {options.map((n, i) => (
          <button key={n} type="button" tabIndex={i === at ? 0 : -1} aria-pressed={n === picked} onClick={() => onPick(n)}>
            {show(n)}
          </button>
        ))}
      </div>
    </div>
  );
}
