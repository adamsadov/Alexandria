"use client";

/**
 * Who's coming to an event (#87), on the Next up card and in its dialog.
 *
 *   ┌──────────────┬────────────┬──────────────┐
 *   │ [✓ Going  5] │  ? Maybe 2 │ ✕ Can't go 1 │   (A)(B)(C) You, Ava and 3 others are going ⌄
 *   └──────────────┴────────────┴──────────────┘
 *     Going 5              Maybe 2            Can't go 1        ← opens
 *     (A) You  (B) Ava …   (F) Finn …         (H) Hana
 *
 * A pill slides under your answer, the counts roll, and saying yes throws a
 * little confetti. Pressing your answer again takes it back. Visitors to a
 * public club, and anyone once the event is over, get the counts without the
 * buttons; only members can open the list of names.
 */
import { useId, useState } from "react";
import { Check, ChevronDown, HelpCircle, X } from "lucide-react";
import type { ClubEvent } from "@/lib/clubRoom";
import { ANSWERS, whosGoing, type Answer } from "@/lib/eventReplies";
import { Odometer } from "../room/Odometer";
import { ReaderAvatar } from "../room/Social";
import styles from "./EventReplies.module.css";

const ICONS = { going: Check, maybe: HelpCircle, cant: X };
/** Each answer's colour, from the event presets: they're checked in both themes */
const COLORS = { going: "green", maybe: "gold", cant: "slate" } as const;
const FACES = 4;
const CONFETTI = Array.from({ length: 14 }, (_, i) => i);

export type ReplyProps = {
  viewerId: number | null;
  onReply: (event: ClubEvent, answer: Answer | null) => void;
  /** Why the last answer didn't save */
  failed?: string | null;
};

export function EventReplies({ event, over, viewerId, onReply, failed }: ReplyProps & { event: ClubEvent; over: boolean }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  // the answer you just gave, so only a press animates and not the page loading
  const [pressed, setPressed] = useState<{ answer: Answer; n: number } | null>(null);

  const { replies } = event;
  const mine = replies.mine as Answer | null;
  // you first, here and in the sentence
  const people = replies.people && [...replies.people].sort((a, b) => Number(b.id === viewerId) - Number(a.id === viewerId));
  const canAnswer = !!people && !over;
  const faces = people?.filter((p) => p.answer === "going").slice(0, FACES) ?? [];

  function choose(answer: Answer) {
    const next = answer === mine ? null : answer;
    setPressed((p) => (next ? { answer: next, n: (p?.n ?? 0) + 1 } : null));
    onReply(event, next);
  }

  return (
    <div className={styles.replies}>
      <div className={styles.row}>
        {canAnswer ? (
          <div className={styles.choices} role="group" aria-label="Are you coming?">
            {mine && (
              <span
                className={styles.pill}
                data-event-color={COLORS[mine]}
                style={{ "--at": ANSWERS.findIndex((a) => a.value === mine) } as React.CSSProperties}
                aria-hidden
              />
            )}
            {ANSWERS.map(({ value, label }) => {
              const Icon = ICONS[value];
              const just = pressed?.answer === value && mine === value ? pressed.n : 0;
              return (
                <button
                  key={value}
                  type="button"
                  className={styles.choice}
                  data-event-color={COLORS[value]}
                  data-answer={value}
                  aria-pressed={mine === value}
                  onClick={() => choose(value)}
                >
                  <span key={just} className={styles.icon} data-just={just || undefined} aria-hidden>
                    <Icon strokeWidth={2.4} />
                    {just > 0 && value === "going" && (
                      <span className={styles.confetti} data-event-color={event.color}>
                        {CONFETTI.map((i) => (
                          <i key={i} style={{ "--i": i } as React.CSSProperties} />
                        ))}
                      </span>
                    )}
                  </span>
                  <span className={styles.label}>{label}</span>
                  <span className={styles.count} data-none={!replies[value] || undefined}>
                    <Odometer value={replies[value]} />
                    <span className={styles.srOnly}>, {replies[value]} so far</span>
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <ul className={styles.tally} aria-label="Replies">
            {ANSWERS.map(({ value, label }) => {
              const Icon = ICONS[value];
              return (
                <li key={value} data-event-color={COLORS[value]}>
                  <Icon strokeWidth={2.4} aria-hidden />
                  <strong>{replies[value]}</strong> {label.toLowerCase()}
                </li>
              );
            })}
          </ul>
        )}

        {people &&
          (people.length ? (
            <button
              type="button"
              className={styles.toggle}
              aria-expanded={open}
              aria-controls={`${id}-who`}
              onClick={() => setOpen((v) => !v)}
            >
              {faces.length > 0 && (
                <span className={styles.faces} aria-hidden>
                  {faces.map((p) => (
                    <span key={p.id}>
                      <ReaderAvatar name={p.username} src={p.profile_pic} size={28} />
                    </span>
                  ))}
                </span>
              )}
              <span className={styles.sentence}>
                {whosGoing(replies, viewerId, over)}
                <span className={styles.srOnly}>. {open ? "Hide" : "Show"} everyone&apos;s replies</span>
              </span>
              <ChevronDown aria-hidden />
            </button>
          ) : (
            <p className={styles.none}>{over ? "Nobody replied to this one." : "No replies yet. Are you coming?"}</p>
          ))}
      </div>

      {failed && (
        <p className={styles.failed} role="alert">
          {failed}
        </p>
      )}

      {!!people?.length && (
        <div id={`${id}-who`} className={styles.drawer} data-open={open || undefined} inert={!open}>
          <div className={styles.clip}>
            <div className={styles.groups}>
              {ANSWERS.map(({ value, label }) => {
                const group = people.filter((p) => p.answer === value);
                const Icon = ICONS[value];
                if (!group.length) return null;
                return (
                  <section key={value} className={styles.group} data-event-color={COLORS[value]} aria-labelledby={`${id}-${value}`}>
                    <h4 id={`${id}-${value}`}>
                      <Icon strokeWidth={2.4} aria-hidden />
                      {label} <span>{group.length}</span>
                    </h4>
                    <ul>
                      {group.map((p, i) => (
                        <li key={p.id} style={{ "--i": Math.min(i, 10) } as React.CSSProperties}>
                          <ReaderAvatar name={p.username} src={p.profile_pic} size={28} />
                          <span>{p.id === viewerId ? "You" : p.username}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
