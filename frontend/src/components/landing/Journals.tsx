"use client";

/**
 * Four journals on a desk. Pick one and its page lies open beside them; the
 * cover picker is the app's own and rebinds whichever is open.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CoverPicker } from "@/components/journals/CoverPicker";
import { Notebook, notebookHost } from "@/components/journals/Notebook";
import { Stage } from "@/components/ui/Stage";
import type { JournalColor } from "@/lib/journals";
import { JOURNALS } from "./sample";
import { Head } from "./parts";
import shared from "./Landing.module.css";
import styles from "./Journals.module.css";

export function Journals() {
  const [openId, setOpenId] = useState(JOURNALS[0].id);
  const [colors, setColors] = useState<Record<string, JournalColor>>(() => Object.fromEntries(JOURNALS.map((j) => [j.id, j.color])));
  const open = JOURNALS.find((j) => j.id === openId)!;
  const entry = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();

  // The page is cut to what's written on it, and glides when you switch
  useEffect(() => {
    const el = entry.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, [openId]);

  return (
    <section id="journals" className={styles.journals} aria-labelledby="journals-h">
      <div className={shared.wrap}>
        <Head id="journals-h" title="A journal for every book">
          Write as you read, mark the page you&rsquo;re on, and bind it in any colour you like. Take one off the pile to read it.
        </Head>
        <div className={styles.desk}>
          <Stage className={styles.books}>
            {JOURNALS.map((j, i) => (
              <div key={j.id} className={styles.slot} style={{ "--i": i } as CSSProperties}>
                <button
                  type="button"
                  className={`${notebookHost} ${styles.book}`}
                  data-foil-host
                  data-locked={(j.locked && j.id !== openId) || undefined}
                  data-open={j.id === openId || undefined}
                  aria-pressed={j.id === openId}
                  aria-label={`${j.book.title} journal${j.locked ? ", private" : ""}`}
                  onClick={() => setOpenId(j.id)}
                >
                  <Notebook title={j.book.title} authors={j.book.author} color={colors[j.id]} isPrivate={j.locked} firstLine={j.entry.title} />
                  <span className={styles.state} aria-hidden>
                    <span>Open</span>
                    <span>Reading now</span>
                  </span>
                </button>
              </div>
            ))}
          </Stage>

          <div className={styles.side}>
            <article className={styles.sheet} aria-live="polite">
              <div className={styles.cut} style={{ height }}>
                <div key={open.id} ref={entry} className={styles.entry}>
                  <p className={styles.when}>
                    {open.entry.when}
                    <span>p. {open.entry.page}</span>
                  </p>
                  <h3>{open.entry.title}</h3>
                  {open.entry.text.map((t) => (
                    <p key={t}>{t}</p>
                  ))}
                </div>
              </div>
            </article>
            <CoverPicker value={colors[open.id]} onChange={(color) => setColors((c) => ({ ...c, [open.id]: color }))} />
          </div>
        </div>
      </div>
    </section>
  );
}
