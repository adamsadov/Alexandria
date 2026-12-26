"use client";

/**
 * A panel that floats beside the button that opened it: the date and time
 * pickers, the "add to calendar" menu. It's shown in the browser's top layer
 * (the popover API), so a dialog's edges never cut it off, and on a phone the
 * stylesheet turns it into a sheet along the bottom.
 *
 *   const panel = useFloatingPanel<HTMLButtonElement>();
 *   <button ref={panel.trigger} onClick={panel.toggle}>…</button>
 *   {panel.open && <div {...panel.props} className={styles.panel}>…</div>}
 *
 * Escape, a click elsewhere and tabbing out close it. Escape closes only the
 * panel, not the dialog it's in.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

const GAP = 6;
const EDGE = 8;

export const SHEET = "(max-width: 480px)";

export function useFloatingPanel<T extends HTMLElement>() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<T>(null);
  const panel = useRef<HTMLDivElement>(null);

  const show = useCallback(() => setOpen(true), []);
  const close = useCallback((refocus = true) => {
    setOpen(false);
    if (refocus) trigger.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    el.showPopover?.();

    const place = () => {
      const from = trigger.current?.getBoundingClientRect();
      if (!from) return;
      const { offsetWidth: w, offsetHeight: h } = el;
      const below = window.innerHeight - from.bottom - GAP - EDGE;
      const above = from.top - GAP - EDGE;
      const up = h > below && above > below;
      const top = up ? from.top - GAP - h : from.bottom + GAP;
      el.style.top = `${Math.max(EDGE, Math.min(top, window.innerHeight - h - EDGE))}px`;
      el.style.left = `${Math.max(EDGE, Math.min(from.left, window.innerWidth - w - EDGE))}px`;
      el.dataset.side = up ? "top" : "bottom";
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const inside = (target: EventTarget | null) =>
      target instanceof Node && (panel.current?.contains(target) || trigger.current?.contains(target));

    const onDown = (e: PointerEvent) => {
      if (inside(e.target)) return;
      setOpen(false);
      // This tap only puts the panel away: on the dialog's backdrop it would
      // close the dialog too, and under a phone's sheet press what's behind it.
      if (e.target instanceof HTMLDialogElement || window.matchMedia(SHEET).matches) {
        const swallow = (click: Event) => {
          click.preventDefault();
          click.stopPropagation();
        };
        document.addEventListener("click", swallow, { capture: true, once: true });
        window.setTimeout(() => document.removeEventListener("click", swallow, true), 600);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    const onFocus = (e: FocusEvent) => {
      if (!inside(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("focusin", onFocus);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("focusin", onFocus);
    };
  }, [open, close]);

  return {
    open,
    show,
    close,
    toggle: () => (open ? close() : show()),
    trigger,
    panel,
    props: { ref: panel, popover: "manual" as const },
  };
}
