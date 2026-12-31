"use client";

/**
 * A discussion with its spoilers covered. The slider is your page: every
 * comment written past it wears the app's own SpoilerVeil, and clears the
 * moment you've read that far.
 */
import { useState } from "react";
import { CornerDownRight, Heart } from "lucide-react";
import { ReaderAvatar, SpoilerVeil } from "@/components/club/room/Social";
import { Stage } from "@/components/ui/Stage";
import { CLUB, LINES, THREAD, type Line } from "./sample";
import { Head } from "./parts";
import shared from "./Landing.module.css";
import styles from "./Discussion.module.css";

export function Discussion() {
  const [page, setPage] = useState(30);
  const hidden = LINES.filter((l) => l.page > page).length;

  return (
    <section className={styles.discussion} aria-labelledby="discussion-h">
      <div className={`${shared.wrap} ${styles.split}`}>
        <div className={styles.left}>
          <Head id="discussion-h" title="Talk about the book without ruining it">
            Every comment says which page it goes up to. If you haven&rsquo;t read that far, it stays covered until you have. Drag your page forward and watch.
          </Head>
          <div className={styles.reader}>
            <label htmlFor="landing-page-slider">
              You&rsquo;re on page <output>{page}</output>
            </label>
            <div className={styles.slider} style={{ "--at": page / CLUB.pages } as React.CSSProperties}>
              <input
                id="landing-page-slider"
                type="range"
                min={1}
                max={CLUB.pages}
                value={page}
                onChange={(e) => setPage(Number(e.target.value))}
                aria-valuetext={`Page ${page} of ${CLUB.pages}`}
              />
              {LINES.map((l) => (
                <i key={l.id} style={{ "--p": l.page / CLUB.pages } as React.CSSProperties} data-read={l.page <= page || undefined} aria-hidden />
              ))}
            </div>
            <p aria-live="polite">
              {hidden === 0 ? "Nothing left to spoil. Well done." : `${hidden} ${hidden === 1 ? "comment is" : "comments are"} still covered.`}
            </p>
          </div>
        </div>

        <Stage className={styles.thread}>
          <div className={styles.opening}>
            <p className={styles.title}>{THREAD.title}</p>
            <p className={styles.by}>
              {THREAD.by} started this in {CLUB.name}
            </p>
          </div>
          <ol className={styles.lines}>
            {LINES.map((line, i) => (
              <Comment key={line.id} line={line} index={i} page={page} />
            ))}
          </ol>
        </Stage>
      </div>
    </section>
  );
}

function Comment({ line, index, page }: { line: Line; index: number; page: number }) {
  const [liked, setLiked] = useState(false);
  const spoiler = line.page > page;
  return (
    <li className={styles.line} data-reply={line.replyTo ? true : undefined} style={{ "--i": index } as React.CSSProperties}>
      <ReaderAvatar name={line.who} size={line.replyTo ? 32 : 40} />
      <div className={styles.body}>
        <p className={styles.meta}>
          <strong>{line.who}</strong>
          {line.replyTo && (
            <span className={styles.to}>
              <CornerDownRight aria-hidden />
              {line.replyTo}
            </span>
          )}
          <span>{line.ago}</span>
          <span className={styles.page}>p. {line.page}</span>
        </p>
        <SpoilerVeil id={`landing-${line.id}`} spoiler={spoiler} page={line.page} viewerPage={page} compact>
          <p className={styles.text}>{line.text}</p>
        </SpoilerVeil>
        {!spoiler && (
          <button type="button" className={styles.like} aria-pressed={liked} aria-label={`Like what ${line.who} said`} onClick={() => setLiked((l) => !l)}>
            <Heart aria-hidden />
            {line.likes + (liked ? 1 : 0)}
          </button>
        )}
      </div>
    </li>
  );
}
