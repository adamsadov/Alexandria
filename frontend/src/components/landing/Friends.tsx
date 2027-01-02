"use client";

import { useState, type CSSProperties } from "react";
import { Check, UserPlus } from "lucide-react";
import { BookCover } from "@/components/books/BookCover";
import { ReaderAvatar } from "@/components/club/room/Social";
import { Stage } from "@/components/ui/Stage";
import { FRIENDS, READERS } from "./sample";
import { Head } from "./parts";
import shared from "./Landing.module.css";
import styles from "./Friends.module.css";

export function Friends() {
  return (
    <section id="friends" className={styles.friends} aria-labelledby="friends-h">
      <div className={shared.wrap}>
        <Head id="friends-h" title="Friends, and what they’re reading">
          Find them by name, see the book they have on the go, and borrow their taste from the shelves they share.
        </Head>
        <Stage className={styles.cards}>
          {FRIENDS.map((f, i) => (
            <Friend key={f.name} friend={f} index={i} />
          ))}
        </Stage>
      </div>
    </section>
  );
}

function Friend({ friend: f, index }: { friend: (typeof FRIENDS)[number]; index: number }) {
  const [asked, setAsked] = useState(false);
  const pct = Math.round((f.page / f.pages) * 100);
  return (
    <article className={styles.card} style={{ "--i": index } as CSSProperties}>
      <header>
        <ReaderAvatar name={f.name} src={READERS[f.name]} size={54} />
        <div>
          <h3>{f.name}</h3>
          <p>
            {f.read} books read, {f.clubs} {f.clubs === 1 ? "club" : "clubs"}
          </p>
        </div>
      </header>
      <p className={styles.bio}>{f.bio}</p>
      <div className={styles.reading}>
        <span className={styles.cover}>
          <BookCover src={f.book.cover} title={f.book.title} author={f.book.author} />
        </span>
        <div>
          <p className={styles.title}>{f.book.title}</p>
          <p>
            Page {f.page} of {f.pages}
          </p>
          <span className={styles.track} aria-hidden>
            <span style={{ "--pct": pct / 100 } as CSSProperties} />
          </span>
        </div>
      </div>
      <button type="button" className={styles.add} aria-pressed={asked} onClick={() => setAsked((a) => !a)}>
        <span key={String(asked)}>
          {asked ? <Check aria-hidden /> : <UserPlus aria-hidden />}
          {asked ? "Request sent" : "Add friend"}
        </span>
      </button>
    </article>
  );
}
