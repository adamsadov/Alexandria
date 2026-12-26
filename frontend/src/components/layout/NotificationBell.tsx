"use client";

/**
 * The bell in the header (#75): a count of what's new, and a noticeboard
 * that drops down under it.
 *
 *   🔔³  →  ┌ Noticeboard ─────────────── Mark all read ┐
 *           │ (ce) celsus wants to join your circle      │
 *           │      2h ago            [✓ Accept] [×]      │
 *           │ (ad) ada accepted your friend request      │
 *           │ (ol) olga invited you to Night Readers     │
 *           │      1d ago        [✓ Join] [Not now]       │
 *           │ (ol) olga posted in Night Readers          │
 *           │      ┃ Meeting moved to Thursday           │   ← opens the club's announcements
 *           │      Mute this club                        │   ← then: For a week · Until I unmute
 *           │ (ol) olga planned something in Night Read… │
 *           │      ┃ Book night · Thu 14 Jan, 19:30      │   ← opens the event
 *           └─────────────── See your circle → ──────────┘
 *
 * The count is checked when the page loads, every minute while the tab is
 * in front, when you come back to the tab, and after any friend change.
 * Opening the board marks everything read, but what was new stays marked
 * until it closes, so you can see what you came for.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Bell, BellOff, CalendarClock, Check, Megaphone, UserCheck, UserPlus, Users } from "lucide-react";
import { ReaderAvatar } from "@/components/club/room/Social";
import { FriendButton } from "@/components/profile/FriendButton";
import { ago, dayLabel, timeLabel } from "@/lib/clubRoom";
import { muteClub } from "@/lib/clubs";
import { FRIENDS_CHANGED } from "@/lib/friends";
import { answerInvite, InviteError } from "@/lib/invites";
import { fetchNotifications, fetchUnread, markAllRead, type Notification } from "@/lib/notifications";
import styles from "./NotificationBell.module.css";

const CHECK_EVERY_MS = 60_000;

export function NotificationBell({ userId }: { userId: number }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [notes, setNotes] = useState<Notification[] | "error" | null>(null);
  /** what was unread when the board opened: those stay marked as new until it closes */
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const checkCount = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    fetchUnread().then(setUnread, () => {});
  }, []);

  const load = useCallback(async () => {
    try {
      const list = await fetchNotifications();
      setNotes(list.results);
      setUnread(list.unread);
      return list;
    } catch {
      setNotes((n) => (Array.isArray(n) ? n : "error"));
      return null;
    }
  }, []);

  /** Every note from a club says whether it's muted, so they all change together */
  const markMuted = useCallback((clubId: number, muted: boolean) => {
    setNotes((list) =>
      Array.isArray(list)
        ? list.map((n) =>
            n.club?.id !== clubId
              ? n
              : {
                  ...n,
                  announcement: n.announcement && { ...n.announcement, club_muted: muted },
                  event: n.event && { ...n.event, club_muted: muted },
                }
          )
        : list
    );
  }, []);

  // the count: now, every minute in front, on coming back, and after friend changes
  useEffect(() => {
    checkCount();
    const timer = window.setInterval(checkCount, CHECK_EVERY_MS);
    const onChanged = () => (open ? load() : checkCount());
    document.addEventListener("visibilitychange", checkCount);
    window.addEventListener("focus", checkCount);
    window.addEventListener(FRIENDS_CHANGED, onChanged);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", checkCount);
      window.removeEventListener("focus", checkCount);
      window.removeEventListener(FRIENDS_CHANGED, onChanged);
    };
  }, [checkCount, load, open]);

  // opening: fetch the list, remember what was new, then mark it all read
  useEffect(() => {
    if (!open) return;
    let live = true;
    load().then((list) => {
      if (!live || !list) return;
      setFresh(new Set(list.results.filter((n) => !n.read).map((n) => n.id)));
      if (list.unread > 0) markAllRead().then((n) => live && setUnread(n), () => {});
    });
    return () => {
      live = false;
    };
  }, [open, load]);

  // closing: outside click, Escape (focus back to the bell)
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    panel.current?.focus();
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
      setFresh(new Set());
    };
  }, [open]);

  const label = unread ? `Notifications, ${unread} new` : "Notifications";

  return (
    <div className={styles.root} ref={root}>
      <button
        ref={button}
        type="button"
        className={styles.bell}
        aria-label={label}
        aria-expanded={open}
        aria-controls={`${id}-board`}
        data-ringing={unread > 0 || undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <Bell aria-hidden />
        {unread > 0 && (
          <span key={unread} className={styles.count} aria-hidden>
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          ref={panel}
          id={`${id}-board`}
          className={styles.board}
          role="region"
          aria-label="Notifications"
          tabIndex={-1}
        >
          <div className={styles.head}>
            <p className={styles.title}>Noticeboard</p>
          </div>
          <Board notes={notes} fresh={fresh} onRetry={load} onPick={() => setOpen(false)} onMuted={markMuted} />
          <Link href={`/profile/${userId}#friends`} className={styles.foot} onClick={() => setOpen(false)}>
            See your circle <span aria-hidden>→</span>
          </Link>
        </div>
      )}
    </div>
  );
}

function Board({
  notes,
  fresh,
  onRetry,
  onPick,
  onMuted,
}: {
  notes: Notification[] | "error" | null;
  fresh: Set<number>;
  onRetry: () => void;
  onPick: () => void;
  onMuted: (clubId: number, muted: boolean) => void;
}) {
  if (notes === null) {
    return (
      <ul className={styles.list} aria-hidden>
        {[0, 1, 2].map((i) => (
          <li key={i} className={styles.skeleton} style={{ "--i": i } as React.CSSProperties}>
            <span />
            <span />
          </li>
        ))}
      </ul>
    );
  }
  if (notes === "error") {
    return (
      <div className={styles.quiet}>
        <p className={styles.quietTitle}>The noticeboard is out of reach</p>
        <button type="button" className={styles.retry} onClick={onRetry}>
          Try again
        </button>
      </div>
    );
  }
  if (notes.length === 0) {
    return (
      <div className={styles.quiet}>
        <EmptyMailbox />
        <p className={styles.quietTitle}>Nothing pinned up yet</p>
        <p className={styles.quietLine}>Friend requests, club invites, and announcements and events from your clubs will turn up here.</p>
      </div>
    );
  }
  return (
    <ul className={styles.list}>
      {notes.map((n, i) => (
        <Note key={n.id} note={n} isNew={fresh.has(n.id)} index={i} onPick={onPick} onMuted={onMuted} />
      ))}
    </ul>
  );
}

function Note({
  note,
  isNew,
  index,
  onPick,
  onMuted,
}: {
  note: Notification;
  isNew: boolean;
  index: number;
  onPick: () => void;
  onMuted: (clubId: number, muted: boolean) => void;
}) {
  const actor = note.actor;
  const request = note.request;
  const asking = note.kind === "friend_request";
  const club = note.club;
  // until you've joined, a private club's page is closed to you: just its name
  const joined =
    note.kind === "club_invite_accepted" || note.kind === "announcement" || note.kind === "club_event" ||
    request?.status === "accepted";
  const clubLink = club && !joined ? (
    <strong className={styles.clubName}>{club.name}</strong>
  ) : club ? (
    <Link href={`/club/${club.id}`} className={styles.actor} onClick={onPick}>
      {club.name}
    </Link>
  ) : (
    "a club"
  );

  let line: React.ReactNode;
  let after: React.ReactNode = null;
  let mute: React.ReactNode = null;
  if (note.kind === "announcement") {
    line = <>posted in {clubLink}</>;
    if (club && note.announcement) {
      after = (
        <Link href={`/club/${club.id}?tab=announcements`} className={styles.notice} onClick={onPick}>
          {note.announcement.title}
        </Link>
      );
      mute = <MuteFromNote clubId={club.id} clubName={club.name} muted={note.announcement.club_muted} onMuted={onMuted} />;
    }
  } else if (note.kind === "club_event") {
    line = <>planned something in {clubLink}</>;
    if (club && note.event) {
      after = (
        <Link href={`/club/${club.id}?tab=schedule&event=${note.event.id}`} className={styles.notice} onClick={onPick}>
          {note.event.title} · {dayLabel(note.event.starts_at, { weekday: true })}, {timeLabel(note.event.starts_at)}
        </Link>
      );
      mute = <MuteFromNote clubId={club.id} clubName={club.name} muted={note.event.club_muted} onMuted={onMuted} />;
    }
  } else if (note.kind === "club_invite") {
    line = <>invited you to {clubLink}</>;
    if (request?.status === "pending") after = <InviteAnswer inviteId={request.id} onPick={onPick} />;
    else if (request?.status === "accepted") after = <span className={styles.outcome}>You joined</span>;
    else if (request?.status === "declined") after = <span className={styles.outcome}>Declined</span>;
    else if (request?.status === "expired") after = <span className={styles.outcome}>This invite has expired</span>;
    else if (request?.status === "cancelled") after = <span className={styles.outcome}>Taken back</span>;
  } else if (note.kind === "club_invite_accepted") {
    line = <>joined {clubLink} from your invite</>;
  } else if (asking) {
    line = <>wants to join your circle</>;
    if (request?.status === "pending" && actor) {
      after = (
        <FriendButton size="row" userId={actor.id} username={actor.username}
          relationship={{ status: "request_received", request_id: request.id }} />
      );
    } else if (request?.status === "accepted") {
      after = <span className={styles.outcome}>You&rsquo;re friends now</span>;
    } else if (request?.status === "declined") {
      after = <span className={styles.outcome}>Declined</span>;
    }
  } else {
    line = <>accepted your friend request</>;
  }

  return (
    <li className={styles.note} data-new={isNew || undefined} style={{ "--i": Math.min(index, 8) } as React.CSSProperties}>
      <span className={styles.who}>
        {actor && <ReaderAvatar name={actor.username} src={actor.profile_pic} size={38} />}
        <span className={styles.kind} aria-hidden>
          {note.kind === "announcement" ? (
            <Megaphone />
          ) : note.kind === "club_event" ? (
            <CalendarClock />
          ) : note.kind === "club_invite" || note.kind === "club_invite_accepted" ? (
            <Users />
          ) : asking ? (
            <UserPlus />
          ) : (
            <UserCheck />
          )}
        </span>
      </span>
      <span className={styles.text}>
        <span>
          {actor ? (
            <Link href={`/profile/${actor.id}`} className={styles.actor} onClick={onPick}>
              {actor.username}
            </Link>
          ) : (
            "A reader"
          )}{" "}
          {line}
        </span>
        <span className={styles.when}>
          {isNew && <span className={styles.newDot} aria-label="New" />}
          {ago(note.created_on)}
        </span>
        {after && <span className={styles.after}>{after}</span>}
        {mute}
      </span>
    </li>
  );
}

/** Mute the club an announcement or event came from, right where the noise is */
function MuteFromNote({
  clubId,
  clubName,
  muted,
  onMuted,
}: {
  clubId: number;
  clubName: string;
  muted: boolean;
  onMuted: (clubId: number, muted: boolean) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const change = async (until: "week" | "forever" | null) => {
    setBusy(true);
    setProblem(null);
    try {
      onMuted(clubId, (await muteClub(clubId, until)) !== null);
      setChoosing(false);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Couldn't change that.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className={styles.mute} role="group" aria-label={`Notifications from ${clubName}`}>
      {muted ? (
        <>
          <span className={styles.mutedNote}>
            <BellOff aria-hidden /> Club muted
          </span>
          <button type="button" disabled={busy} onClick={() => change(null)}>
            Unmute
          </button>
        </>
      ) : choosing ? (
        <>
          <button type="button" disabled={busy} autoFocus onClick={() => change("week")}>
            For a week
          </button>
          <button type="button" disabled={busy} onClick={() => change("forever")}>
            Until I unmute
          </button>
          <button type="button" disabled={busy} data-quiet onClick={() => setChoosing(false)}>
            Never mind
          </button>
        </>
      ) : (
        <button type="button" data-quiet onClick={() => setChoosing(true)}>
          Mute this club
        </button>
      )}
      {problem && (
        <span className={styles.answerProblem} role="status">
          {problem}
        </span>
      )}
    </span>
  );
}

/** Join or decline a club invite, right in the noticeboard; joining goes to the club */
function InviteAnswer({ inviteId, onPick }: { inviteId: number; onPick: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const answer = async (action: "accept" | "decline") => {
    setBusy(true);
    setProblem(null);
    try {
      const { club_id } = await answerInvite(inviteId, action);
      if (action === "accept") {
        onPick();
        router.push(`/club/${club_id}`);
      }
    } catch (e) {
      setProblem(e instanceof InviteError ? e.message : "Couldn't answer the invite.");
      setBusy(false);
    }
  };

  return (
    <span className={styles.answer}>
      <span className={styles.answerButtons}>
        <button type="button" className={styles.join} disabled={busy} onClick={() => answer("accept")}>
          <Check aria-hidden />
          Join
        </button>
        <button type="button" className={styles.notNow} disabled={busy} onClick={() => answer("decline")}>
          Not now
        </button>
      </span>
      {problem && (
        <span className={styles.answerProblem} role="status">
          {problem}
        </span>
      )}
    </span>
  );
}

/** Nothing yet: a mailbox on its post, door open, nothing inside, flag down */
function EmptyMailbox() {
  return (
    <svg className={styles.blank} viewBox="0 0 120 90" aria-hidden>
      <path className={styles.ground} d="M28 84 H92" />
      {/* the post */}
      <path className={styles.line} d="M54 52 V84" />
      {/* the box, from the side: a rounded top, a flat floor */}
      <path className={styles.line} d="M80 24 H40 a14 14 0 0 0 -14 14 V52 H80" />
      {/* its open front, with nothing inside */}
      <path className={`${styles.line} ${styles.inside}`} d="M80 52 V38 a8 14 0 0 1 16 0 V52 Z" />
      {/* the door, hanging open */}
      <path className={styles.door} d="M80 52 L83 65 H99 L96 52" />
      {/* the flag, lowered */}
      <circle className={styles.pivot} cx="38" cy="40" r="1.6" />
      <path className={styles.flag} d="M38 40 H58 V46 H48 V40" />
    </svg>
  );
}
