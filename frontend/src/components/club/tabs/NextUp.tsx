"use client";

/**
 * The next event, across the top of the schedule so it's the first thing you
 * see (on a phone too):
 *
 *   ┌──────┬──────────────────────────────────────────────┐
 *   │ THU  │ Next up · in 3 days                          │
 *   │  14  │ Discussion night                             │
 *   │ JAN  │ 7:30 PM · Bring a snack.                     │
 *   │      │ [▭ Zoom] [▤ Agenda]   (Add to my calendar)   │
 *   ├──────┴──────────────────────────────────────────────┤
 *   │ [✓ Going 5 | ? Maybe 2 | ✕ Can't go 1]  (A)(B) … ⌄  │  EventReplies
 *   └─────────────────────────────────────────────────────┘
 *
 * The date wears the event's colour. Pressing anywhere but a link opens it.
 */
import type { ClubEvent } from "@/lib/clubRoom";
import { timeLabel } from "@/lib/dates";
import { isCall, kindLabel, linkKind } from "@/lib/eventLinks";
import { CalendarMenu } from "./CalendarMenu";
import { EventReplies, type ReplyProps } from "./EventReplies";
import { howSoon } from "./howSoon";
import { LinkIcon } from "./LinkIcon";
import styles from "./NextUp.module.css";

const MOST_LINKS = 3;

export function NextUp({
  event,
  now,
  clubId,
  clubName,
  onOpen,
  exportable = true,
  ...replying
}: ReplyProps & {
  event: ClubEvent;
  now: number;
  clubId: number;
  clubName: string;
  onOpen: () => void;
  /** Offer "Add to my calendar" (not for the landing page's made-up events) */
  exportable?: boolean;
}) {
  const at = new Date(event.starts_at);
  const part = (options: Intl.DateTimeFormatOptions) => at.toLocaleDateString("en-GB", options);
  const on = now >= at.getTime();
  // the call first: it's what you'll be looking for
  const links = [...(event.links ?? [])].sort((a, b) => Number(isCall(b.url)) - Number(isCall(a.url)));
  const more = links.length - MOST_LINKS;

  return (
    <section
      className={styles.next}
      data-event-color={event.color}
      data-on={on || undefined}
      aria-label={`Next event: ${event.title}`}
    >
      <p className={styles.date} aria-hidden>
        <span>{part({ weekday: "short" })}</span>
        <strong>{at.getDate()}</strong>
        <span>{part({ month: "short" })}</span>
      </p>
      <div className={styles.body}>
        <p className={styles.soon}>
          {on ? (
            <strong>Happening now</strong>
          ) : (
            <>
              Next up <strong>{howSoon(event.starts_at, now)}</strong>
            </>
          )}
        </p>
        <h2 className={styles.title}>
          <button type="button" onClick={onOpen}>
            {event.title}
          </button>
        </h2>
        <p className={styles.when}>
          <time dateTime={event.starts_at}>
            <span className={styles.srOnly}>{part({ weekday: "long", day: "numeric", month: "long" })}, </span>
            {timeLabel(event.starts_at)}
          </time>
          {event.description && <span className={styles.note}>{event.description}</span>}
        </p>
      </div>
      <div className={styles.actions}>
        {links.slice(0, MOST_LINKS).map((link, i) => {
          const kind = linkKind(link.url);
          return (
            <a key={i} href={link.url} target="_blank" rel="noopener noreferrer" className={styles.link} title={link.url}>
              <LinkIcon kind={kind} />
              <span>{link.label || kindLabel(kind)}</span>
              <span className={styles.srOnly}> (opens in a new tab)</span>
            </a>
          );
        })}
        {more > 0 && (
          <button type="button" className={styles.more} onClick={onOpen}>
            {more} more
          </button>
        )}
        {exportable && <CalendarMenu event={event} clubId={clubId} clubName={clubName} className={styles.calendar} />}
      </div>
      <div className={styles.replies}>
        <EventReplies event={event} over={false} {...replying} />
      </div>
    </section>
  );
}
