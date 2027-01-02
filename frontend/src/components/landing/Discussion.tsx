"use client";

/**
 * A discussion with its spoilers covered. The slider is your page: every
 * comment written past it wears the app's own SpoilerVeil, and clears the
 * moment you've read that far. Hearts and emoji are the app's too, as demos.
 */
import { useState } from "react";
import { CornerDownRight } from "lucide-react";
import { LikeButton, Reactions, ReaderAvatar, SpoilerVeil } from "@/components/club/room/Social";
import club from "@/components/club/tabs/Discussions.module.css";
import { Stage } from "@/components/ui/Stage";
import { CHAPTER, CLUB, LINES, READERS, THREAD, type Line } from "./sample";
import { Head } from "./parts";
import shared from "./Landing.module.css";
import styles from "./Discussion.module.css";

export function Discussion() {
  const [page, setPage] = useState(37);
  const hidden = countHidden(LINES, page);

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
            <div className={styles.slider} style={{ "--at": (page - CHAPTER.from) / (CHAPTER.to - CHAPTER.from) } as React.CSSProperties}>
              <input
                id="landing-page-slider"
                type="range"
                min={CHAPTER.from}
                max={CHAPTER.to}
                value={page}
                onChange={(e) => setPage(Number(e.target.value))}
                aria-valuetext={`Page ${page} of ${CLUB.pages}`}
              />
            </div>
            <p aria-live="polite">
              {hidden === 0
                ? `Chapter ${CHAPTER.number} done. Nothing left to spoil.`
                : `${hidden} ${hidden === 1 ? "comment is" : "comments are"} still covered.`}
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
          {/* `club.thread` only for its icon colours and motion curves */}
          <div className={`${club.thread} ${styles.lines}`}>
            <ol className={club.tree}>
              {LINES.map((line) => (
                <Comment key={line.id} line={line} page={page} />
              ))}
            </ol>
          </div>
        </Stage>
      </div>
    </section>
  );
}

const countHidden = (lines: Line[], page: number): number => lines.reduce((n, l) => n + (l.page > page ? 1 : 0) + countHidden(l.replies ?? [], page), 0);

/** A comment and its replies, hung on the same curved lines as in a club (Discussions.module.css) */
function Comment({ line, page, parent, depth = 0 }: { line: Line; page: number; parent?: string; depth?: number }) {
  const spoiler = line.page > page;
  return (
    <li className={`${club.node} ${club.item}`} data-depth={depth} data-thread={line.replies ? true : undefined}>
      <div className={club.comment}>
        <div className={club.rail}>
          <ReaderAvatar name={line.who} src={READERS[line.who]} size={depth ? 30 : 36} />
        </div>
        <div className={club.commentMain}>
          <p className={club.commentHead}>
            <span className={club.who}>{line.who}</span>
            {parent && (
              <span className={`${club.replyingTo} ${styles.to}`}>
                <CornerDownRight aria-hidden />
                {parent}
              </span>
            )}
            <span className={club.when}>{line.ago}</span>
            <span className={club.pageTag}>p. {line.page}</span>
          </p>
          <SpoilerVeil id={`landing-${line.id}`} spoiler={spoiler} page={line.page} viewerPage={page} compact>
            <div className={`${club.commentBody} ${styles.text}`}>
              <p>{line.text}</p>
            </div>
          </SpoilerVeil>
          <div className={club.actions}>
            <LikeButton kind="comment" id={line.id} liked={false} count={line.likes} size="sm" demo />
            <Reactions commentId={line.id} initial={line.reactions} demo />
          </div>
        </div>
      </div>
      {line.replies && (
        <ol className={club.children}>
          {line.replies.map((reply) => (
            <Comment key={reply.id} line={reply} page={page} parent={line.who} depth={depth + 1} />
          ))}
        </ol>
      )}
    </li>
  );
}
