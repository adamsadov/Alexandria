"use client";

/**
 * Close your account for good. You type the word "farewell" to confirm: a bar
 * under the field lights up letter by letter, the button fills with red as
 * the word is typed, and it only works once the word is whole. A wrong
 * letter shakes the field. The server checks the word too.
 */
import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { Trash2, X } from "lucide-react";
import { useModalDialog } from "@/components/ui/useModalDialog";
import { closeAccount, FAREWELL_WORD } from "@/lib/profile";
import styles from "./ProfileDialog.module.css";

/** How much of the word is typed right so far (stops at the first wrong letter) */
function lettersRight(typed: string): number {
  let n = 0;
  while (n < typed.length && typed[n] === FAREWELL_WORD[n]) n++;
  return n;
}

export function CloseAccountDialog({
  open,
  counts,
  onClose,
  onClosed,
}: {
  open: boolean;
  counts: { shelves: number; journals: number; reviews: number; clubs: number };
  onClose: () => void;
  /** The account is gone: sign out and leave */
  onClosed: () => void;
}) {
  const id = useId();
  const [word, setWord] = useState("");
  const [wrong, setWrong] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLDivElement>(null);

  const { close, dialogProps } = useModalDialog({
    open,
    canClose: !busy,
    focus: "input",
    onOpen: () => {
      setWord("");
      setWrong(0);
      setBusy(false);
      setError(null);
    },
  });

  useEffect(() => {
    if (!wrong || !field.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    field.current.animate(
      [{ transform: "none" }, { transform: "translateX(-5px)" }, { transform: "translateX(5px)" }, { transform: "translateX(-3px)" }, { transform: "none" }],
      { duration: 360, easing: "cubic-bezier(0.36, 0.07, 0.19, 0.97)" }
    );
  }, [wrong]);

  const typed = word.trim().toLowerCase();
  const right = lettersRight(typed);
  const ready = typed === FAREWELL_WORD;

  function onType(value: string) {
    const next = value.trim().toLowerCase();
    // A letter that breaks the word gives a little shake
    if (next.length > typed.length && !FAREWELL_WORD.startsWith(next)) setWrong((n) => n + 1);
    setWord(value);
    setError(null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!ready) {
      setWrong((n) => n + 1);
      return;
    }
    setBusy(true);
    try {
      await closeAccount(typed);
      onClosed();
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Your account wasn't closed. Try again.");
    }
  }

  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  return (
    <dialog {...dialogProps} className={styles.dialog} aria-labelledby={`${id}-title`} onClose={onClose}>
      <div className={styles.panel}>
        <header className={styles.head}>
          <h2 id={`${id}-title`} className={styles.title}>
            Close your account
          </h2>
          <button type="button" className={styles.close} onClick={close} aria-label="Close" disabled={busy}>
            <X aria-hidden />
          </button>
        </header>

        <form className={`${styles.form} ${styles.farewell}`} onSubmit={onSubmit} noValidate>
          <p className={styles.farewellText}>This can&rsquo;t be undone. Your account goes, and everything in it:</p>
          <ul className={styles.losses}>
            <li>{plural(counts.shelves, "shelf", "shelves")} and the books on them</li>
            <li>{plural(counts.journals, "journal", "journals")}, with every entry</li>
            <li>{plural(counts.reviews, "review", "reviews")}</li>
            <li>Your place in {plural(counts.clubs, "book club", "book clubs")}</li>
          </ul>

          <div className={styles.field}>
            <label htmlFor={`${id}-word`} className={styles.label}>
              Type <span className={styles.word}>{FAREWELL_WORD}</span> to confirm
            </label>
            <div ref={field} className={`${styles.inputWrap} ${styles.ghostWrap}`}>
              <input
                id={`${id}-word`}
                className={styles.input}
                value={word}
                onChange={(e) => onType(e.target.value)}
                placeholder={FAREWELL_WORD}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                disabled={busy}
                aria-describedby={`${id}-progress`}
              />
            </div>
            <span className={styles.letters} id={`${id}-progress`} aria-label={`${right} of ${FAREWELL_WORD.length} letters`}>
              {FAREWELL_WORD.split("").map((letter, i) => (
                <i key={i} data-on={i < right ? "" : undefined} />
              ))}
            </span>
          </div>

          {error && (
            <p className={styles.alert} role="alert">
              {error}
            </p>
          )}

          <div className={styles.actions}>
            <button type="button" className={styles.secondary} onClick={close} disabled={busy}>
              Keep my account
            </button>
            <button
              data-action="delete"
              type="submit"
              className={styles.danger}
              data-fill=""
              data-ready={ready ? "" : undefined}
              style={{ "--fill": right / FAREWELL_WORD.length } as React.CSSProperties}
              disabled={!ready || busy}
            >
              <Trash2 aria-hidden />
              <span>{busy ? "Closing it" : "Close my account"}</span>
              {/* the red that fills in as the word is typed, with its own light copy of the label */}
              <span className={styles.ink} aria-hidden>
                <Trash2 />
                <span>{busy ? "Closing it" : "Close my account"}</span>
              </span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
