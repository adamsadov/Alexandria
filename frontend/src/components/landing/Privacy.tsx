"use client";

/** The one dark room on the page: a sentence that won't show itself all at once, and three things to lock */
import { useState, type ReactNode } from "react";
import { Lock, LockOpen } from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { ClubCrest } from "@/components/club/ClubCrest";
import { ReaderAvatar } from "@/components/club/room/Social";
import { Notebook, notebookHost } from "@/components/journals/Notebook";
import { FocusWords } from "@/components/ui/FocusWords";
import { Rise } from "@/components/ui/Stage";
import { BOOKS } from "./books";
import { READERS, SECRET_BOOKS } from "./sample";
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
          <Secret what="A shelf" open="On your profile for anyone to browse" shut="Only you can see it" scene="curtain">
            <span className={styles.nook}>
              {SECRET_BOOKS.map((b) => (
                <BookCover key={b.key} src={b.cover} title={b.title} author={b.author} />
              ))}
            </span>
            <span className={styles.plate}>Research purposes</span>
          </Secret>
          <Secret what="A journal" open="Readers can open it from your profile" shut="Only you can open it" scene="desk" delay={90}>
            {(locked) => (
              <span className={`${notebookHost} ${styles.notebook}`} data-open={!locked || undefined}>
                <Notebook title={BOOKS.twilight.title} authors={BOOKS.twilight.author} color="butter" isPrivate={locked} firstLine="He sparkles. I'm fine." />
              </span>
            )}
          </Secret>
          <Secret what="A club" open="Anyone can find it and join" shut="Members only, by invitation" scene="doors" delay={180}>
            <span className={styles.club}>
              <ClubCrest club={{ name: "Nocturne", club_image: "/landing/nocturne.svg" }} size={104} />
              <span>Nocturne</span>
              <span className={styles.faces}>
                {Object.entries(READERS).map(([name, src]) => (
                  <ReaderAvatar key={name} name={name} src={src} size={38} />
                ))}
              </span>
              <span className={styles.members}>achu3, mossandmead and 3 others are members</span>
            </span>
          </Secret>
        </div>
      </div>
    </section>
  );
}

/** One of a pair: a lamplit window over a panel, a brass plate and knob, and a kick plate */
function Door({ className }: { className: string }) {
  return (
    <span className={`${styles.door} ${className}`}>
      <i className={styles.glass} />
      <i className={styles.panel} />
      <i className={styles.handle} />
    </span>
  );
}

/** One private thing. Locked, its scene shuts: a curtain is drawn, a strap is locked, doors close. */
function Secret({
  what,
  open,
  shut,
  scene,
  delay,
  children,
}: {
  what: string;
  open: string;
  shut: string;
  scene: "curtain" | "desk" | "doors";
  delay?: number;
  children: ReactNode | ((locked: boolean) => ReactNode);
}) {
  const [locked, setLocked] = useState(true);
  return (
    <Rise delay={delay}>
      <div className={styles.secret} data-scene={scene} data-locked={locked || undefined}>
        <div className={styles.thing} aria-hidden inert>
          {typeof children === "function" ? children(locked) : children}
          {scene === "curtain" && (
            <>
              <span className={styles.leftSide} />
              <span className={styles.rightSide} />
              <span className={styles.rod} />
            </>
          )}
          {scene === "doors" && (
            <>
              <Door className={styles.leftSide} />
              <Door className={styles.rightSide} />
            </>
          )}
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
