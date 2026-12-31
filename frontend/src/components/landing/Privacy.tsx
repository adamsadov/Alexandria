"use client";

/** The one dark room on the page: a sentence that won't show itself all at once, and three things to lock */
import { useState, type ReactNode } from "react";
import { Lock, LockOpen } from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { ClubCrest } from "@/components/club/ClubCrest";
import { Notebook, notebookHost } from "@/components/journals/Notebook";
import { FocusWords } from "@/components/ui/FocusWords";
import { Rise } from "@/components/ui/Stage";
import { BOOKS } from "./books";
import { SECRET_BOOKS } from "./sample";
import shared from "./Landing.module.css";
import styles from "./Privacy.module.css";

export function Privacy() {
  return (
    <section id="privacy" className={styles.privacy} aria-labelledby="privacy-h">
      <div className={shared.wrap}>
        <h2 id="privacy-h" className={styles.line}>
          <FocusWords parts={["Nobody", "needs to know", "about your", "vampire phase"]} />
        </h2>
        <Rise>
          <p className={styles.lede}>
            Any shelf, journal or club can be private. A private shelf or journal is yours alone, and only members can see a private club.
          </p>
        </Rise>
        <div className={styles.things}>
          <Secret what="A shelf" open="On your profile for anyone to browse" shut="Only you can see it">
            <span className={styles.covers}>
              {SECRET_BOOKS.map((b) => (
                <BookCover key={b.key} src={b.cover} title={b.title} author={b.author} />
              ))}
            </span>
          </Secret>
          <Secret what="A journal" open="Readers can open it from your profile" shut="Only you can open it" delay={90}>
            {(locked) => (
              <span className={`${notebookHost} ${styles.notebook}`}>
                <Notebook title={BOOKS.twilight.title} authors={BOOKS.twilight.author} color="lavender" isPrivate={locked} />
              </span>
            )}
          </Secret>
          <Secret what="A club" open="Anyone can find it and join" shut="Members only, by invitation" delay={180}>
            <span className={styles.club}>
              <ClubCrest club={{ name: "Reformed Twihards" }} size={92} />
              <span>Reformed Twihards</span>
            </span>
          </Secret>
        </div>
      </div>
    </section>
  );
}

function Secret({
  what,
  open,
  shut,
  delay,
  children,
}: {
  what: string;
  open: string;
  shut: string;
  delay?: number;
  children: ReactNode | ((locked: boolean) => ReactNode);
}) {
  const [locked, setLocked] = useState(true);
  return (
    <Rise delay={delay}>
      <div className={styles.secret} data-locked={locked || undefined}>
        <div className={styles.thing} aria-hidden inert>
          {typeof children === "function" ? children(locked) : children}
        </div>
        <button type="button" role="switch" aria-checked={locked} aria-label={`${what}: private`} onClick={() => setLocked((l) => !l)}>
          <span className={styles.text}>
            <strong>{what}</strong>
            <span key={String(locked)}>{locked ? shut : open}</span>
          </span>
          <span className={styles.track} aria-hidden>
            <span className={styles.knob}>{locked ? <Lock /> : <LockOpen />}</span>
          </span>
        </button>
      </div>
    </Rise>
  );
}
