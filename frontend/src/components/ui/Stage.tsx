"use client";

/**
 * Holds back the animations inside it until it scrolls into view, so a shelf
 * fills or a calendar opens while you're looking and not before. Anything
 * inside can use plain CSS animations; they wait, paused, at their first frame.
 *
 *   <Stage>…</Stage>               plays once, the first time you reach it
 *   <Stage loop>…</Stage>          for loops: also pauses them off screen
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import styles from "./Stage.module.css";

export function useInView<T extends HTMLElement>({ once = true, amount = 0.2 } = {}) {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        // something taller than the screen may never show `amount` of itself
        const seen = entry.isIntersecting && (entry.intersectionRatio >= amount || entry.intersectionRect.height > window.innerHeight * 0.4);
        if (seen) {
          setInView(true);
          if (once) observer.disconnect();
        } else if (!once && !entry.isIntersecting) setInView(false);
      },
      { threshold: [0, 0.05, 0.1, 0.2, 0.35, 0.5] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [once, amount]);
  return [ref, inView] as const;
}

export function Stage({
  children,
  className,
  style,
  loop = false,
  amount,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  loop?: boolean;
  amount?: number;
}) {
  const [ref, inView] = useInView<HTMLDivElement>({ once: !loop, amount });
  return (
    <div ref={ref} className={[styles.stage, className].filter(Boolean).join(" ")} data-in={inView || undefined} style={style}>
      {children}
    </div>
  );
}

/** Rises into place the first time it's seen. `delay` in ms */
export function Rise({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <Stage amount={0.1}>
      <div className={[styles.rise, className].filter(Boolean).join(" ")} style={{ "--delay": `${delay}ms` } as CSSProperties}>
        {children}
      </div>
    </Stage>
  );
}
