"use client";

/**
 * A native <dialog> opened as a modal, with a short closing animation.
 * Escape and a click on the backdrop close it, unless `canClose` is false
 * (e.g. while saving). Style the closing state with [data-closing].
 *
 *   const modal = useModalDialog({ open, onOpen: reset });
 *   <dialog {...modal.dialogProps} className={styles.dialog} onClose={onClose}>
 *     <button onClick={modal.close}>Cancel</button>
 *   </dialog>
 *
 * `open` true shows it; `open` false (or close()) animates it shut, then the
 * dialog's own onClose fires, which is where the parent clears its state.
 * After a save succeeds, call finish(): close() still sees the `canClose`
 * of the last render (false while saving) and would refuse.
 */
import { useCallback, useEffect, useRef, useState, type MouseEvent, type SyntheticEvent } from "react";

/** Matches the panel-out / backdrop-out animations in the dialog CSS */
export const DIALOG_CLOSE_MS = 180;

export function useModalDialog({
  open,
  onOpen,
  canClose = true,
  focus,
}: {
  open: boolean;
  /** A selector for what gets focus on open, e.g. "input" (default: the browser's pick, the first button) */
  focus?: string;
  /** Runs just before the dialog shows: reset forms here */
  onOpen?: () => void;
  canClose?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);
  const latest = useRef({ onOpen, canClose, focus });
  latest.current = { onOpen, canClose, focus };

  const animateClose = useCallback(() => {
    const dialog = ref.current;
    if (!dialog?.open) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setClosing(true);
    window.setTimeout(() => {
      dialog.close();
      setClosing(false);
    }, reduce ? 0 : DIALOG_CLOSE_MS);
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      latest.current.onOpen?.();
      setClosing(false);
      dialog.showModal();
      const { focus } = latest.current;
      if (focus) dialog.querySelector<HTMLElement>(focus)?.focus();
    } else if (!open && dialog.open) {
      animateClose();
    }
  }, [open, animateClose]);

  const close = useCallback(() => {
    if (latest.current.canClose && !closing) animateClose();
  }, [animateClose, closing]);

  return {
    ref,
    closing,
    close,
    finish: animateClose,
    dialogProps: {
      ref,
      "data-closing": closing || undefined,
      onCancel: (e: SyntheticEvent<HTMLDialogElement>) => {
        e.preventDefault();
        close();
      },
      // a click on the backdrop (the dialog element itself, outside the panel)
      onClick: (e: MouseEvent<HTMLDialogElement>) => {
        if (e.target === e.currentTarget) close();
      },
    },
  };
}
