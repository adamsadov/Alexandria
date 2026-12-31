"use client";

/**
 * A club's schedule, live: the Next up card and the calendar are the app's own
 * (club/tabs), with answers and page-turning kept in this component. Its dates
 * sit around today, so they're only worked out in the browser.
 */
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { BookCover } from "@/components/books/BookCover";
import { ClubCrest } from "@/components/club/ClubCrest";
import { ClubCalendar } from "@/components/club/tabs/ClubCalendar";
import { NextUp } from "@/components/club/tabs/NextUp";
import { Rise, Stage } from "@/components/ui/Stage";
import { dayLabel, daysBetween, isoDay, timeLabel } from "@/lib/dates";
import { withAnswer } from "@/lib/eventReplies";
import type { ClubEvent } from "@/lib/clubRoom";
import { CLUB, clubEvents, readingWindow, VISITOR } from "./sample";
import { Head } from "./parts";
import shared from "./Landing.module.css";
import styles from "./Clubs.module.css";

export function Clubs() {
  return (
    <section id="clubs" className={styles.clubs} aria-labelledby="clubs-h">
      <div className={shared.wrap}>
        <Head id="clubs-h" title="Book clubs that finish the book">
          Pick a book, set the dates, and everyone can see what to read and when to turn up. Here&rsquo;s a club in the middle of Dracula. Tell them
          if you&rsquo;re coming.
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
  const [openId, setOpenId] = useState(2);
  const [direction, setDirection] = useState<"next" | "prev" | null>(null);
  const month = (at: number) => ({ y: new Date(at).getFullYear(), m: new Date(at).getMonth() });
  const [cursor, setCursor] = useState(() => month(now));
  const dates = useMemo(() => readingWindow(now), [now]);
  const open = events.find((e) => e.id === openId)!;
  const over = new Date(open.starts_at).getTime() < now;
  const today = isoDay(new Date(now));
  const gone = daysBetween(dates.start_date, today) + 1;
  const total = daysBetween(dates.start_date, dates.end_date) + 1;

  function show(event: ClubEvent) {
    setOpenId(event.id);
    const to = month(new Date(event.starts_at).getTime());
    if (to.y !== cursor.y || to.m !== cursor.m) {
      setDirection(to.y * 12 + to.m > cursor.y * 12 + cursor.m ? "next" : "prev");
      setCursor(to);
    }
  }

  return (
    <div className={styles.schedule}>
      <div className={styles.next}>
        {over ? (
          <Rise>
            <p className={styles.over}>
              <strong>{open.title}</strong> was on {dayLabel(open.starts_at, { weekday: true })}. Two people came. One of them was the host.
            </p>
          </Rise>
        ) : (
          <NextUp
            key={open.id}
            event={open}
            now={now}
            clubId={0}
            clubName={CLUB.name}
            exportable={false}
            onOpen={() => show(open)}
            viewerId={VISITOR.id}
            onReply={(event, answer) =>
              setEvents((list) => list.map((e) => (e.id === event.id ? { ...e, replies: withAnswer(e.replies, VISITOR, answer) } : e)))
            }
          />
        )}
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
        onOpen={show}
      />

      <aside className={styles.plan} aria-label="The plan">
        <div className={styles.book}>
          <BookCover src={CLUB.book.cover} title={CLUB.book.title} author={CLUB.book.author} />
          <div>
            <h3>{CLUB.book.title}</h3>
            <p>{CLUB.book.author}</p>
          </div>
        </div>
        <div className={styles.window}>
          <p>
            Day {gone} of {total}
          </p>
          <span className={styles.track} aria-hidden>
            <span style={{ "--pct": gone / total } as React.CSSProperties} />
          </span>
          <p className={styles.ends}>
            <span>{dayLabel(dates.start_date)}</span>
            <span>{dayLabel(dates.end_date)}</span>
          </p>
        </div>
        <ol className={styles.list}>
          {events
            .filter((e) => new Date(e.starts_at).getTime() > now)
            .map((e) => (
              <li key={e.id}>
                <button type="button" data-event-color={e.color} aria-pressed={e.id === openId} onClick={() => show(e)}>
                  <span className={styles.dot} aria-hidden />
                  <span>
                    <strong>{e.title}</strong>
                    <span>
                      {dayLabel(e.starts_at, { weekday: true })}, {timeLabel(e.starts_at)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
        </ol>
      </aside>
    </div>
  );
}
