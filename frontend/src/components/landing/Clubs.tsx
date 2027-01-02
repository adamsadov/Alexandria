"use client";

/**
 * A club's schedule, live. The Next up card, calendar, plan and event window are
 * the app's own (club/tabs), shown as a member sees them; answers are kept in
 * this component and nothing is sent. The dates sit around today, so they're
 * only worked out in the browser.
 */
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { ClubCrest } from "@/components/club/ClubCrest";
import { ClubCalendar } from "@/components/club/tabs/ClubCalendar";
import { EventDialog, type Editing } from "@/components/club/tabs/EventDialog";
import type { ReplyProps } from "@/components/club/tabs/EventReplies";
import { NextUp } from "@/components/club/tabs/NextUp";
import { Plan } from "@/components/club/tabs/Schedule";
import { Rise, Stage } from "@/components/ui/Stage";
import { isoDay } from "@/lib/dates";
import { withAnswer } from "@/lib/eventReplies";
import type { ClubEvent } from "@/lib/clubRoom";
import { CLUB, CLUB_DETAIL, clubEvents, readingWindow, VISITOR } from "./sample";
import { Head } from "./parts";
import shared from "./Landing.module.css";
import styles from "./Clubs.module.css";

export function Clubs() {
  return (
    <section id="clubs" className={styles.clubs} aria-labelledby="clubs-h">
      <div className={shared.wrap}>
        <Head id="clubs-h" title="Book clubs that finish the book">
          Pick a book, set the dates, and everyone can see what to read and when to turn up. Each event can carry its links: the call, the notes, the snack
          list. Here&rsquo;s a club in the middle of Dracula, so tell them if you&rsquo;re coming.
        </Head>
        <Rise delay={120}>
          <div className={styles.room}>
            <div className={styles.banner}>
              <Image src="/banners/pharos.jpg" alt="" fill sizes="(max-width: 1240px) 100vw, 1240px" />
              <ClubCrest club={{ name: CLUB.name }} size={64} />
              <div>
                <p className={styles.name}>{CLUB.name}</p>
                <p className={styles.members}>
                  {CLUB.members} members, reading {CLUB.book.title}
                </p>
              </div>
            </div>
            <Stage amount={0.15} className={styles.inside}>
              <Room />
            </Stage>
          </div>
        </Rise>
      </div>
    </section>
  );
}

function Room() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);
  // the same room as the calendar will take, so nothing below it jumps
  if (now === null) return <div className={styles.waiting} />;
  return <Schedule now={now} />;
}

function Schedule({ now }: { now: number }) {
  const [events, setEvents] = useState(() => clubEvents(now));
  const [opened, setOpened] = useState<Editing | null>(null);
  const [direction, setDirection] = useState<"next" | "prev" | null>(null);
  const month = (at: number) => ({ y: new Date(at).getFullYear(), m: new Date(at).getMonth() });
  const [cursor, setCursor] = useState(() => month(now));
  const dates = useMemo(() => readingWindow(now), [now]);
  const [next, ...later] = events.filter((e) => new Date(e.starts_at).getTime() > now);
  const past = events.filter((e) => new Date(e.starts_at).getTime() <= now).reverse();

  // counts on past a close, so each opening gets a window of its own
  const openings = useRef(0);
  const open = (event: ClubEvent) => setOpened({ n: ++openings.current, event });
  const replying: ReplyProps = {
    viewerId: VISITOR.id,
    onReply: (event, answer) => setEvents((list) => list.map((e) => (e.id === event.id ? { ...e, replies: withAnswer(e.replies, VISITOR, answer) } : e))),
  };

  return (
    <div className={styles.schedule}>
      <div className={styles.next}>
        <NextUp event={next} now={now} clubId={0} clubName={CLUB.name} exportable={false} onOpen={() => open(next)} {...replying} />
      </div>
      <ClubCalendar
        cursor={cursor}
        direction={direction}
        onStep={(delta) => {
          setDirection(delta > 0 ? "next" : "prev");
          setCursor(({ y, m }) => month(new Date(y, m + delta, 1).getTime()));
        }}
        onToday={() => {
          setDirection(null);
          setCursor(month(now));
        }}
        events={events}
        schedule={dates}
        now={now}
        onOpen={open}
      />
      <Plan
        club={CLUB_DETAIL}
        schedule={dates}
        later={later}
        past={past}
        hasNext
        isOwner={false}
        today={isoDay(new Date(now))}
        onSaved={nothing}
        onRemoved={nothing}
        onAdd={nothing}
        onOpen={open}
      />
      <EventDialog
        editing={opened}
        events={events}
        replying={replying}
        isOwner={false}
        clubId={0}
        clubName={CLUB.name}
        exportable={false}
        onClose={() => setOpened(null)}
        onSaved={nothing}
        onDeleted={nothing}
      />
    </div>
  );
}

/** For what only a club's owners can do */
const nothing = () => {};
