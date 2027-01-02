"use client";

/**
 * A sentence where only one part is in focus at a time: the rest is blurred
 * and a pair of brass corners slides to whichever part is sharp. It reads
 * itself through twice when you reach it, then waits; point at any part to
 * bring that one into focus.
 *
 *   <FocusWords parts={["Nobody", "needs to know"]} />
 *
 * Cheap on purpose: each part is drawn once sharp and once blurred, and only
 * their opacity changes, so no blur is ever recalculated.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useInView } from "./Stage";
import styles from "./FocusWords.module.css";

/** About the pace you'd read it at, then a slower second time round */
const FIRST_MS = 720;
const AGAIN_MS = 960;
const ROUNDS = 2;

export function FocusWords({ parts, className }: { parts: string[]; className?: string }) {
  const [box, inView] = useInView<HTMLSpanElement>({ once: false, amount: 0.5 });
  const words = useRef<(HTMLSpanElement | null)[]>([]);
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const steps = useRef(0);
  const [frame, setFrame] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const measure = useCallback(() => {
    const el = words.current[at];
    if (el) setFrame({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
  }, [at]);

  useEffect(() => {
    measure();
    if (!box.current) return;
    // also once the serif has loaded, or the line wraps differently
    const observer = new ResizeObserver(measure);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [measure, box]);

  useEffect(() => {
    if (!inView || held) return;
    if (steps.current >= parts.length * ROUNDS - 1) return;
    const first = steps.current < parts.length - 1;
    const timer = window.setTimeout(
      () => {
        steps.current += 1;
        setAt((i) => (i + 1) % parts.length);
      },
      first ? FIRST_MS : AGAIN_MS,
    );
    return () => window.clearTimeout(timer);
  }, [inView, held, at, parts.length]);

  return (
    <>
      <span className={styles.sr}>{parts.join(" ")}</span>
      <span ref={box} className={[styles.words, className].filter(Boolean).join(" ")} aria-hidden onPointerLeave={() => setHeld(false)}>
        {parts.map((part, i) => (
          <span
            key={i}
            ref={(el) => {
              words.current[i] = el;
            }}
            className={styles.word}
            data-on={i === at || undefined}
            onPointerEnter={() => {
              setHeld(true);
              setAt(i);
            }}
          >
            <span className={styles.sharp}>{part}</span>
            <span className={styles.soft}>{part}</span>
          </span>
        ))}
        {frame && (
          <span className={styles.frame} style={{ "--x": `${frame.x}px`, "--y": `${frame.y}px`, width: frame.w, height: frame.h } as CSSProperties}>
            <i />
            <i />
            <i />
            <i />
          </span>
        )}
      </span>
    </>
  );
}
