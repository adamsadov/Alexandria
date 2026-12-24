import { useLayoutEffect, useRef } from "react";

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

/**
 * Glides an element to its new height when what's inside it is swapped, so the
 * page below slides along instead of jumping. Put the ref on the element and
 * pass whatever decides its contents. A swap midway carries on from where the
 * glide had got to; with reduced motion it just changes.
 */
export function useSmoothHeight<T extends HTMLElement>(showing: unknown, duration = 460) {
  const ref = useRef<T>(null);
  const height = useRef<number | null>(null); // as last painted
  const glide = useRef<Animation | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const seen = new ResizeObserver(() => {
      height.current = el.offsetHeight;
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = height.current;
    glide.current?.cancel();
    const to = el.offsetHeight;
    if (from === null || Math.abs(from - to) < 1) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const animation = el.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration, easing: EASE });
    glide.current = animation;
    el.style.overflowY = "clip";
    const done = () => {
      if (glide.current !== animation) return; // a newer glide has taken over
      glide.current = null;
      el.style.overflowY = "";
    };
    animation.onfinish = done;
    animation.oncancel = done;
  }, [showing, duration]);

  return ref;
}
