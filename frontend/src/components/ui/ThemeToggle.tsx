// src/components/ui/ThemeToggle.tsx
"use client";

/**
 * The light/dark switch, with the app's own sun and moon. Used in every
 * header, and pinned to the top right on pages without one (app/layout.tsx).
 *
 * Pressing it gives the button a small squeeze, the moon swings out as the
 * sun spins in (or back), and the page cross-fades to the other theme.
 */
import { setTheme, useTheme } from "@/lib/theme";
import styles from "./ThemeToggle.module.css";

export default function ThemeToggle({ className }: { className?: string }) {
  const theme = useTheme();
  const dark = theme === "dark";
  const label = dark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <button
      type="button"
      className={[styles.toggle, className].filter(Boolean).join(" ")}
      onClick={(e) => {
        // replay the press animation on every click
        const el = e.currentTarget;
        el.classList.remove(styles.pressed);
        void el.offsetWidth;
        el.classList.add(styles.pressed);
        setTheme(dark ? "light" : "dark");
      }}
      aria-label={label}
      title={label}
      data-theme-toggle
      // Before hydration the theme is unknown: keep the space, show nothing.
      data-ready={theme ? true : undefined}
      data-dark={dark || undefined}
    >
      <span className={styles.icon} data-icon="sun" aria-hidden>
        ☀️
      </span>
      <span className={styles.icon} data-icon="moon" aria-hidden>
        🌙
      </span>
    </button>
  );
}
