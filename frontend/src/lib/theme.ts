/**
 * Light and dark mode for the whole app. The theme lives on
 * <html data-theme="light|dark"> and in localStorage("theme").
 *
 * An inline script in app/layout.tsx (THEME_INIT_SCRIPT) sets it before the
 * first paint, so pages never flash the wrong colours. Every ThemeToggle reads
 * and writes it through here, so two toggles on one page stay in step.
 */
import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

const EVENT = "alexandria:theme";

export { THEME_INIT_SCRIPT } from "./theme-script";

export function currentTheme(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

/**
 * Switch theme. The whole page cross-fades between the two (a View Transition,
 * styled in globals.css); browsers without View Transitions ease the colours
 * instead. With reduced motion it switches at once.
 */
export function setTheme(theme: Theme) {
  const root = document.documentElement;
  const apply = () => {
    root.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("theme", theme);
    } catch {
      /* private mode: the choice just isn't remembered */
    }
    window.dispatchEvent(new Event(EVENT));
  };

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return apply();

  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  if (typeof doc.startViewTransition === "function") {
    root.classList.add("theme-switching");
    const transition = doc.startViewTransition(apply) as { finished?: Promise<void> };
    transition.finished?.finally(() => root.classList.remove("theme-switching"));
    return;
  }

  root.classList.add("theme-easing");
  apply();
  window.setTimeout(() => root.classList.remove("theme-easing"), 500);
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== "theme" || (e.newValue !== "light" && e.newValue !== "dark")) return;
    document.documentElement.setAttribute("data-theme", e.newValue);
    onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onStorage); // another tab switched
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** The current theme; `null` during server rendering. */
export function useTheme(): Theme | null {
  return useSyncExternalStore(subscribe, currentTheme, () => null);
}
