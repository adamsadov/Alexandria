"use client";

import Link from "next/link";
import { ReactNode, useEffect, useId, useRef } from "react";
import { ArrowRight, Check } from "lucide-react";
import styles from "./auth.module.css";
import type { AuthError } from "@/lib/session";

export { styles as authStyles };

/**
 * The reader's card: a parchment card with a printed double rule. Pass `stamp`
 * to bring an ink stamp down on it (signed in, letter sent, email verified),
 * and bump `shake` to give it a small shake when the form comes back with
 * errors.
 */
export function AuthCard({
  title,
  subtitle,
  children,
  footer,
  stamp,
  shake = 0,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  stamp?: string;
  shake?: number;
}) {
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!shake || !card.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    card.current.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-7px)" },
        { transform: "translateX(6px)" },
        { transform: "translateX(-4px)" },
        { transform: "translateX(2px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 420, easing: "cubic-bezier(0.36, 0.07, 0.19, 0.97)" }
    );
  }, [shake]);

  return (
    <div ref={card} className={styles.card} data-stamped={stamp ? "" : undefined}>
      <h1 className={styles.title}>{title}</h1>
      {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      <div className={styles.body}>{children}</div>
      {footer && <div className={styles.footer}>{footer}</div>}
      {stamp && <Stamp word={stamp} />}
    </div>
  );
}

/** A round library stamp in red ink, with a rough edge so it reads as ink. */
export function Stamp({ word }: { word: string }) {
  const id = useId().replace(/:/g, "");
  const date = new Date()
    .toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    .toUpperCase();
  return (
    <div className={styles.stamp} role="status">
      <svg viewBox="0 0 160 160" aria-hidden>
        <defs>
          <filter id={`${id}-ink`} x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="3" result="rough" />
            <feColorMatrix
              in="noise"
              type="matrix"
              values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -3 0 0 0 2.6"
              result="speckle"
            />
            <feComposite in="rough" in2="speckle" operator="in" />
          </filter>
          <path id={`${id}-arc`} d="M 80 80 m -56 0 a 56 56 0 1 1 112 0 a 56 56 0 1 1 -112 0" />
        </defs>
        <g filter={`url(#${id}-ink)`} fill="currentColor" stroke="currentColor">
          <circle cx="80" cy="80" r="74" fill="none" strokeWidth="4" />
          <circle cx="80" cy="80" r="67" fill="none" strokeWidth="1.5" />
          <circle cx="80" cy="80" r="43" fill="none" strokeWidth="1.5" />
          <text className={styles.stampArc} stroke="none">
            <textPath href={`#${id}-arc`} startOffset="0">
              ALEXANDRIA · READING ROOM · ALEXANDRIA · READING ROOM ·
            </textPath>
          </text>
          <rect x="14" y="66" width="132" height="28" fill="none" strokeWidth="2.5" />
          <text x="80" y="86" textAnchor="middle" className={styles.stampWord} stroke="none">
            {word}
          </text>
          <text x="80" y="110" textAnchor="middle" className={styles.stampDate} stroke="none">
            {date}
          </text>
        </g>
      </svg>
      <span className={styles.srOnly}>{word}</span>
    </div>
  );
}

/** The card's main button: an arrow at rest, dots while busy, a tick when done. */
export function SubmitButton({
  busy,
  done,
  children,
  busyLabel,
}: {
  busy: boolean;
  done?: boolean;
  children: ReactNode;
  busyLabel: string;
}) {
  return (
    <button
      type="submit"
      className={styles.button}
      disabled={busy || done}
      data-state={done ? "done" : busy ? "busy" : undefined}
      aria-busy={busy || undefined}
    >
      <span className={styles.buttonLabel}>{busy ? busyLabel : children}</span>
      <span className={styles.buttonIcon} aria-hidden>
        {done ? (
          <Check />
        ) : busy ? (
          <span className={styles.dots}>
            <i />
            <i />
            <i />
          </span>
        ) : (
          <ArrowRight />
        )}
      </span>
    </button>
  );
}

/** Errors not tied to a specific field (allauth sends `param` for field errors). */
export function FormErrors({ errors }: { errors: AuthError[] }) {
  const general = errors.filter((e) => !e.param);
  if (!general.length) return null;
  return (
    <div className={styles.alert} role="alert">
      {general.map((e, i) => (
        <div key={i}>{e.message}</div>
      ))}
    </div>
  );
}

export function Field({
  label,
  name,
  type = "text",
  value,
  onChange,
  errors,
  autoComplete,
  autoFocus,
  aside,
}: {
  label: string;
  name: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  errors: AuthError[];
  autoComplete?: string;
  autoFocus?: boolean;
  /** A small link on the label's line, like "Forgot password?" */
  aside?: ReactNode;
}) {
  const fieldErrors = errors.filter((e) => e.param === name);
  const id = `auth-${name}`;
  return (
    <div className={styles.field} data-invalid={fieldErrors.length > 0 || undefined}>
      <div className={styles.labelRow}>
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
        {aside}
      </div>
      <div className={styles.inputWrap}>
        <input
          id={id}
          name={name}
          type={type}
          required
          value={value}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value)}
          className={styles.input}
          aria-invalid={fieldErrors.length > 0}
          aria-describedby={fieldErrors.length ? `${id}-error` : undefined}
        />
      </div>
      {fieldErrors.length > 0 && (
        <span id={`${id}-error`} className={styles.fieldError}>
          {fieldErrors.map((e) => e.message).join(" ")}
        </span>
      )}
    </div>
  );
}

/** A quiet link under the card ("Back to sign in"). */
export function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={styles.link}>
      {children}
    </Link>
  );
}

/**
 * Only allow redirects to paths inside this app (prevents ?next=https://evil).
 */
export function safeNext(next: string | null, fallback = "/discovery"): string {
  if (next && next.startsWith("/") && !next.startsWith("//")) return next;
  return fallback;
}

/** How long the stamp stays on the card before we move on. */
export const STAMP_HOLD_MS = 1100;
