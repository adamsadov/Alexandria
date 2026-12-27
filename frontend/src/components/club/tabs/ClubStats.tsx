"use client";

/**
 * The club in four cards, each with a small picture of what it counts. The
 * first three open their tab.
 *
 *   ┌ 12            (A)(B)(C) ┐ ┌ 4            ▮▮▮ ┐
 *   │ readers · open to anyone │ │ books finished    │
 *   ┌ 31                  ❝ ❞ ┐ ┌ [20 Dec]           ┐
 *   │ discussions              │ │ founded, 7 days ago│
 */
import { Lock, Unlock } from "lucide-react";
import { CountUp } from "@/components/ui/CountUp";
import { mediaUrl } from "@/lib/api";
import { ago } from "@/lib/clubRoom";
import type { ClubDetail } from "@/lib/clubs";
import { ReaderAvatar } from "../room/Social";
import styles from "./ClubStats.module.css";

export type StatTab = "members" | "books" | "discussions";

export function ClubStats({ club, onOpen }: { club: ClubDetail; onOpen: (tab: StatTab) => void }) {
  const founded = club.created_on ? new Date(club.created_on) : null;
  const finished = club.reading_history.slice(0, 3);
  return (
    <ul className={styles.stats} aria-label="The club in numbers">
      <Card i={0} onOpen={() => onOpen("members")} opens="See the members">
        <span className={styles.art} aria-hidden>
          <span className={styles.faces}>
            {club.members.slice(0, 4).map((m) => (
              <ReaderAvatar key={m.id} name={m.username} src={m.profile_pic} size={34} />
            ))}
          </span>
        </span>
        <Figure value={club.member_count} label={club.member_count === 1 ? "reader" : "readers"} />
        <span className={styles.note}>
          {club.is_private ? <Lock aria-hidden /> : <Unlock aria-hidden />}
          {club.is_private ? "Invite only" : "Open to anyone"}
        </span>
      </Card>

      <Card i={1} onOpen={() => onOpen("books")} opens="See the books">
        <span className={styles.art} aria-hidden>
          <span className={styles.books}>
            {(finished.length ? finished : [null, null, null]).map((h, i) => {
              const cover = mediaUrl(h?.book_details?.cover_url);
              return (
                <i key={i} data-blank={!h || undefined}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {cover && <img src={cover} alt="" loading="lazy" />}
                </i>
              );
            })}
          </span>
        </span>
        <Figure value={club.books_read} label={club.books_read === 1 ? "book finished" : "books finished"} />
        <span className={styles.note}>{club.book_details ? "And one open now" : "Choosing the next one"}</span>
      </Card>

      <Card i={2} onOpen={() => onOpen("discussions")} opens="See the discussions">
        <span className={styles.art} aria-hidden>
          <span className={styles.talk}>
            <i />
            <i />
          </span>
        </span>
        <Figure value={club.discussion_count} label={club.discussion_count === 1 ? "discussion" : "discussions"} />
        <span className={styles.note}>{club.discussion_count ? "Pull up a chair" : "Be the first to speak"}</span>
      </Card>

      {founded && (
        <Card i={3}>
          <span className={styles.leaf} aria-hidden>
            <b>{founded.toLocaleDateString("en-GB", { month: "short" })}</b>
            {founded.getDate()}
          </span>
          <span className={styles.founded}>
            Founded {founded.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
          </span>
          <span className={styles.note}>{ago(club.created_on!)}</span>
        </Card>
      )}
    </ul>
  );
}

function Card({
  i,
  onOpen,
  opens,
  children,
}: {
  i: number;
  onOpen?: () => void;
  opens?: string;
  children: React.ReactNode;
}) {
  return (
    <li className={styles.card} data-opens={!!onOpen || undefined} style={{ "--i": i } as React.CSSProperties}>
      {children}
      {onOpen && <button type="button" className={styles.hit} onClick={onOpen} aria-label={opens} />}
    </li>
  );
}

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <span className={styles.figure}>
      <strong>
        <CountUp value={value} />
      </strong>{" "}
      {label}
    </span>
  );
}
