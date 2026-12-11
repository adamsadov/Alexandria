"use client";

/**
 * The bar at the bottom of /shelves after a book comes off a shelf:
 *
 *   Took *Dune* off "Books I Hate"      [↺ Undo]  ✕
 *
 * It bounces up into view, and drops away after a few seconds or when
 * dismissed. Undo turns its arrow back while it works, then shows a tick
 * ("Put back") before the bar leaves. Give each message a new `id`; a new
 * message replaces the one showing.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import styles from "./UndoToast.module.css";

export type Toast = { id: number; text: ReactNode; undo?: () => Promise<void> };

/** How long a message stays up on its own */
const SHOW_MS = 5000;
/** Matches the toast-out animation */
const OUT_MS = 260;
/** How long the tick shows after Undo */
const DONE_MS = 700;

type Phase = "shown" | "undoing" | "done" | "leaving";

export function UndoToast({ toast, onGone }: { toast: Toast; onGone: () => void }) {
  const [phase, setPhase] = useState<Phase>("shown");
  // Keeps "Put back" on the button while the bar drops away
  const [undone, setUndone] = useState(false);

  // Leave on its own after a while, unless Undo is running
  useEffect(() => {
    if (phase !== "shown") return;
    const t = window.setTimeout(() => setPhase("leaving"), SHOW_MS);
    return () => window.clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase === "done") {
      const t = window.setTimeout(() => setPhase("leaving"), DONE_MS);
      return () => window.clearTimeout(t);
    }
    if (phase === "leaving") {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const t = window.setTimeout(onGone, reduce ? 0 : OUT_MS);
      return () => window.clearTimeout(t);
    }
  }, [phase, onGone]);

  async function undo() {
    if (!toast.undo || phase !== "shown") return;
    setPhase("undoing");
    try {
      await toast.undo();
      setUndone(true);
      setPhase("done");
    } catch {
      // The page shows its own message in place of this one
      setPhase("leaving");
    }
  }

  return (
    <div className={styles.toast} role="status" data-phase={phase}>
      <span className={styles.text}>{toast.text}</span>
      {toast.undo && (
        <button
          type="button"
          className={styles.undo}
          onClick={undo}
          disabled={phase !== "shown"}
          data-phase={undone ? "done" : phase}
        >
          <span className={styles.icon} aria-hidden>
            {undone ? <Check /> : <RotateCcw />}
          </span>
          <span>{undone ? "Put back" : phase === "undoing" ? "Undoing" : "Undo"}</span>
        </button>
      )}
      <button
        type="button"
        className={styles.close}
        onClick={() => setPhase("leaving")}
        aria-label="Dismiss"
        disabled={phase === "undoing"}
      >
        <X aria-hidden />
      </button>
    </div>
  );
}
