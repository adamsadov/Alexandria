"use client";

/**
 * The index tabs down a notebook's right edge (along the top on a phone), one
 * for each entry in page order, with "New entry" always in reach at the end.
 *
 * A long journal has more tabs than the page is tall, so they scroll within
 * it: tabs shrink and fade as they pass the edge, and an arrow shows on
 * whichever end has more. Colours take turns in a fixed order, so two tabs
 * side by side never match.
 */
import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import type { JournalEntry } from "@/lib/journals";
import styles from "./EntryTabs.module.css";

/** The order tabs take turns in (their colours are in EntryTabs.module.css) */
const TAB_INKS = ["green", "red", "navy", "umber"] as const;

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function EntryTabs({
  entries,
  currentId,
  writing,
  onOpen,
  onNew,
}: {
  entries: JournalEntry[];
  currentId: number | null;
  /** A new entry is open */
  writing: boolean;
  onOpen: (entry: JournalEntry) => void;
  /** Left out on someone else's journal */
  onNew?: () => void;
}) {
  const scroller = useRef<HTMLOListElement>(null);
  // Which ways there are more tabs than fit
  const [more, setMore] = useState({ before: false, after: false });

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const check = () => {
      // down the side on a wide screen, sideways on a phone
      const across = el.scrollWidth - el.clientWidth > 4;
      const [at, room] = across
        ? [el.scrollLeft, el.scrollWidth - el.clientWidth]
        : [el.scrollTop, el.scrollHeight - el.clientHeight];
      const next = { before: at > 4, after: room - at > 4 };
      setMore((m) => (m.before === next.before && m.after === next.after ? m : next));
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    el.addEventListener("scroll", check, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", check);
    };
  }, [entries.length]);

  // Keep the open entry's tab in the middle. Only the tabs scroll, never the page.
  useEffect(() => {
    const el = scroller.current;
    const tab = el?.querySelector<HTMLElement>("[data-active]")?.closest("li");
    if (!el || !tab) return;
    const box = el.getBoundingClientRect();
    const own = tab.getBoundingClientRect();
    const across = el.scrollWidth - el.clientWidth > 4;
    el.scrollBy({
      top: across ? 0 : own.top + own.height / 2 - (box.top + box.height / 2),
      left: across ? own.left + own.width / 2 - (box.left + box.width / 2) : 0,
      behavior: still() ? "auto" : "smooth",
    });
  }, [currentId, entries.length]);

  const slide = (direction: 1 | -1) => {
    const el = scroller.current;
    el?.scrollBy({ top: direction * el.clientHeight * 0.7, behavior: still() ? "auto" : "smooth" });
  };

  return (
    <nav className={styles.tabs} aria-label="Entries, in page order">
      <div className={styles.view} data-before={more.before || undefined} data-after={more.after || undefined}>
        <ol ref={scroller}>
          {entries.map((entry, i) => {
            const active = currentId === entry.id;
            return (
              <li key={entry.id} style={{ "--i": Math.min(i, 16) } as React.CSSProperties}>
                <button
                  type="button"
                  className={styles.tab}
                  data-ink={TAB_INKS[i % TAB_INKS.length]}
                  data-active={active || undefined}
                  aria-current={active ? "page" : undefined}
                  onClick={() => onOpen(entry)}
                >
                  <span className={styles.page}>{entry.page_num ? `p. ${entry.page_num}` : "—"}</span>
                  <span className={styles.title}>{entry.title || "Untitled"}</span>
                </button>
              </li>
            );
          })}
        </ol>
        {/* for the mouse only: the keyboard moves through the tabs themselves */}
        <button
          type="button"
          className={styles.arrow}
          data-to="before"
          onClick={() => slide(-1)}
          tabIndex={-1}
          aria-hidden
        >
          <ChevronUp />
        </button>
        <button
          type="button"
          className={styles.arrow}
          data-to="after"
          onClick={() => slide(1)}
          tabIndex={-1}
          aria-hidden
        >
          <ChevronDown />
        </button>
      </div>
      {onNew && (
        <button
          type="button"
          data-action="add"
          className={`${styles.tab} ${styles.newTab}`}
          data-active={writing || undefined}
          onClick={onNew}
          aria-label="Write a new entry"
        >
          <Plus aria-hidden />
          <span className={styles.title}>New entry</span>
        </button>
      )}
    </nav>
  );
}
