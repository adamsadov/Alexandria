"use client";

/**
 * Announcements on a cork board in a wooden frame. Each one is a sheet of paper
 * held up by a push pin, set a little crooked; pinned announcements get a brass
 * tack and come first.
 *
 *   ┌─ frame ─────────────────────────────────────────────┐
 *   │  ●                      ●                            │
 *   │ ┌───────────────┐   ┌──────────────┐                │
 *   │ │ Meeting       │   │ New book!    │   cork          │
 *   │ │ Thursday at 8 │   │ We're reading│                 │
 *   │ │ — Ava · 3 Dec │   └──────────────┘                 │
 *   │ └───────────────┘                                    │
 *   └──────────────────────────────────────────────────────┘
 *
 * Owners post a new sheet, and pin, edit or take one down from the sheet itself.
 *
 * Each sheet can come down on its own (#76): whoever posts it picks how
 * long it stays up. Close to its time the corner curls and it says when;
 * when the time comes, it drops off the board, even with the page open.
 * Owners keep the ones that came down in a drawer under the board
 * (PastAnnouncements), to put back up or delete for good. The board holds
 * BOARD_LIMIT at once; the API refuses more.
 */
import { FormEvent, useCallback, useEffect, useId, useState } from "react";
import { Pencil, Pin, PinOff, Plus, ScrollText, Trash2 } from "lucide-react";
import {
  createAnnouncement,
  dayLabel,
  fetchAnnouncements,
  takeDownAnnouncement,
  updateAnnouncement,
  type Announcement,
  type AnnouncementDraft,
} from "@/lib/clubRoom";
import { ExpiryPicker } from "./ExpiryPicker";
import { PastAnnouncements } from "./PastAnnouncements";
import { comesDownAt, DEFAULT_KEEP, downWhen, isLive, msLeft, SOON_MS, type KeepFor } from "./expiry";
import { AnnouncementsSkeleton } from "./TabSkeletons";
import styles from "./Announcements.module.css";

/** Pin colours, picked by id so a sheet keeps its pin */
const PINS = ["red", "green", "blue", "cream"] as const;

/** The most announcements up at once (the API holds to it too) */
export const BOARD_LIMIT = 9;

/** How often the board looks at the clock (to curl corners and drop sheets) */
const TICK_MS = 20_000;
/** Matches the drop-off animation in the CSS */
const DROP_MS = 760;

export function AnnouncementsTab({ clubId, isOwner }: { clubId: number; isOwner: boolean }) {
  const [items, setItems] = useState<Announcement[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [past, setPast] = useState<Announcement[] | null>(null);
  const [dropping, setDropping] = useState<Set<number>>(() => new Set());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const controller = new AbortController();
    fetchAnnouncements(clubId, controller.signal)
      .then((list) => setItems(sorted(list)))
      .catch((err) => !controller.signal.aborted && setError(err.message));
    return () => controller.abort();
  }, [clubId]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  /** Let a sheet fall off the board, then file it with the past ones */
  const drop = useCallback((gone: Announcement) => {
    setDropping((s) => new Set(s).add(gone.id));
    window.setTimeout(() => {
      setItems((list) => (list ?? []).filter((x) => x.id !== gone.id));
      setPast((list) => (list ? [gone, ...list.filter((x) => x.id !== gone.id)] : list));
      setDropping((s) => {
        const next = new Set(s);
        next.delete(gone.id);
        return next;
      });
    }, DROP_MS);
  }, []);

  // time's up for a sheet while the page is open
  useEffect(() => {
    for (const item of items ?? []) {
      if (!isLive(item, now) && !dropping.has(item.id) && editing !== item.id) drop(item);
    }
  }, [now, items, dropping, editing, drop]);

  if (error && !items) return <p className={styles.error}>{error}</p>;
  if (!items) return <AnnouncementsSkeleton />;

  const full = items.filter((x) => !dropping.has(x.id)).length >= BOARD_LIMIT;

  const replace = (saved: Announcement) => {
    if (!isLive(saved)) {
      setItems((list) => (list ?? []).map((x) => (x.id === saved.id ? saved : x)));
      drop(saved);
      return;
    }
    setItems((list) => sorted((list ?? []).map((x) => (x.id === saved.id ? saved : x))));
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <div>
          <h2 className={styles.heading}>Announcements</h2>
          <p className={styles.sub}>
            {items.length ? "Word from the club's owners. Pinned ones stay at the top." : "Nothing on the board yet."}
          </p>
          {isOwner && full && (
            <p className={styles.full} role="status">
              The board is full ({BOARD_LIMIT} of {BOARD_LIMIT}). Take one down to post another.
            </p>
          )}
        </div>
        {isOwner && !composing && (
          <button
            data-action="add"
            type="button"
            className={styles.primary}
            onClick={() => setComposing(true)}
            disabled={full}
            title={full ? `The board holds ${BOARD_LIMIT} announcements` : undefined}
          >
            <Plus aria-hidden />
            <span>Post an announcement</span>
          </button>
        )}
      </div>

      <div className={styles.frame}>
        <div className={styles.cork}>
          {items.length === 0 && !composing ? (
            <div className={styles.empty}>
              <span className={`${styles.pin} ${styles.lonePin}`} data-color="red" aria-hidden />
              <ScrollText aria-hidden />
              <p>The board is bare.</p>
              <span>
                {isOwner
                  ? "Post the next meeting, a reading reminder, or a welcome for new members."
                  : "When the owners post news about meetings or the next book, it'll go up here."}
              </span>
            </div>
          ) : (
            <ol className={styles.notes}>
              {composing && (
                <li className={styles.slot} style={{ "--i": 0 } as React.CSSProperties}>
                  <NoteForm
                    onCancel={() => setComposing(false)}
                    onSave={async (draft) => {
                      const made = await createAnnouncement(clubId, draft);
                      setItems((list) => sorted([made, ...(list ?? [])]));
                      setComposing(false);
                    }}
                  />
                </li>
              )}
              {items.map((item, i) => (
                <li
                  key={item.id}
                  className={styles.slot}
                  data-dropping={dropping.has(item.id) || undefined}
                  style={{ "--i": Math.min(i, 8) } as React.CSSProperties}
                >
                  {editing === item.id ? (
                    <NoteForm
                      item={item}
                      onCancel={() => setEditing(null)}
                      onSave={async (draft) => {
                        replace(await updateAnnouncement(item.id, draft));
                        setEditing(null);
                      }}
                    />
                  ) : (
                    <Note
                      item={item}
                      isOwner={isOwner}
                      now={now}
                      onEdit={() => setEditing(item.id)}
                      onPin={async () => replace(await updateAnnouncement(item.id, { is_pinned: !item.is_pinned }))}
                      onTakeDown={async () => drop(await takeDownAnnouncement(item.id))}
                    />
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {isOwner && (
        <PastAnnouncements
          clubId={clubId}
          items={past}
          setItems={setPast}
          boardFull={full}
          onRestored={(saved) => setItems((list) => sorted([saved, ...(list ?? []).filter((x) => x.id !== saved.id)]))}
        />
      )}
    </div>
  );
}

function sorted(list: Announcement[]) {
  return [...list].sort(
    (a, b) => Number(!!b.is_pinned) - Number(!!a.is_pinned) || b.created_on.localeCompare(a.created_on)
  );
}

function Note({
  item,
  isOwner,
  now,
  onEdit,
  onPin,
  onTakeDown,
}: {
  item: Announcement;
  isOwner: boolean;
  now: number;
  onEdit: () => void;
  onPin: () => Promise<void>;
  onTakeDown: () => Promise<void>;
}) {
  const left = item.is_pinned ? Infinity : msLeft(item, now);
  const soon = left < SOON_MS;
  // everyone sees it once it's close; owners always know when theirs come down
  const showWhen = item.expires_on && !item.is_pinned && (soon || isOwner);
  const long = item.content.length > 420;
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setBusy(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work.");
      setBusy(false);
    }
  }

  return (
    <article className={styles.note} data-pinned={item.is_pinned || undefined} data-soon={soon || undefined}>
      <span className={styles.paper} aria-hidden />
      <span className={styles.pin} data-color={item.is_pinned ? "brass" : PINS[item.id % PINS.length]} aria-hidden />
      {item.is_pinned && <span className={styles.pinnedTag}>Pinned</span>}
      <h3 className={styles.title}>{item.title}</h3>
      <div className={styles.text} data-clamped={(long && !open) || undefined}>
        {item.content.split(/\n{2,}/).map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      {long && (
        <button type="button" className={styles.more} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          {open ? "Show less" : "Read the rest"}
        </button>
      )}
      {showWhen && (
        <p className={styles.expiry} data-soon={soon || undefined}>
          Comes down{" "}
          <strong>
            <time dateTime={item.expires_on!}>{downWhen(item.expires_on!, new Date(now))}</time>
          </strong>
        </p>
      )}
      <p className={styles.sign}>
        <span>— {item.created_by_username || "The owners"}</span>
        <time dateTime={item.created_on}>{dayLabel(item.created_on)}</time>
      </p>
      {isOwner && (
        <div className={styles.tools}>
          {confirming ? (
            <>
              <span className={styles.confirmText}>Take this one down? It moves to past announcements.</span>
              <button type="button" className={styles.tool} onClick={() => setConfirming(false)} disabled={busy}>
                Keep it
              </button>
              <button data-danger="solid" type="button" className={styles.toolDanger} onClick={() => run(onTakeDown)} disabled={busy}>
                {busy ? "Taking it down" : "Take it down"}
              </button>
            </>
          ) : (
            <>
              <button type="button" className={styles.tool} onClick={() => run(onPin)} disabled={busy}>
                {item.is_pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
                {item.is_pinned ? "Unpin" : "Pin to top"}
              </button>
              <button data-action="edit" type="button" className={styles.tool} onClick={onEdit}>
                <Pencil aria-hidden />
                Edit
              </button>
              <button data-action="delete" data-danger="soft" type="button" className={styles.tool} onClick={() => setConfirming(true)} aria-label="Take down">
                <Trash2 aria-hidden />
              </button>
            </>
          )}
          {error && (
            <span className={styles.toolError} role="alert">
              {error}
            </span>
          )}
        </div>
      )}
    </article>
  );
}

function NoteForm({
  item,
  onCancel,
  onSave,
}: {
  item?: Announcement;
  onCancel: () => void;
  onSave: (draft: AnnouncementDraft) => Promise<void>;
}) {
  const id = useId();
  const [title, setTitle] = useState(item?.title ?? "");
  const [content, setContent] = useState(item?.content ?? "");
  const [pinned, setPinned] = useState(!!item?.is_pinned);
  const [keep, setKeep] = useState<KeepFor>(item ? "asis" : DEFAULT_KEEP);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError("It needs a heading and a few words.");
      return;
    }
    if (keep === "date" && !date) {
      setError("Pick the day it comes down.");
      return;
    }
    const when = comesDownAt(keep, date, item?.expires_on ?? null);
    setBusy(true);
    setError(null);
    try {
      await onSave({
        title: title.trim(),
        content: content.trim(),
        is_pinned: pinned,
        ...(keep === "asis" ? {} : { expires_on: when ? when.toISOString() : null }),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't post it.");
      setBusy(false);
    }
  }

  return (
    <form className={`${styles.note} ${styles.formNote}`} onSubmit={submit} noValidate>
      <span className={styles.paper} aria-hidden />
      <span className={styles.pin} data-color="brass" aria-hidden />
      <input
        className={styles.formTitle}
        placeholder="Heading"
        aria-label="Heading"
        value={title}
        maxLength={250}
        autoFocus
        onChange={(e) => setTitle(e.target.value)}
      />
      <textarea
        className={styles.formText}
        placeholder="What should the club know?"
        aria-label="The announcement"
        rows={5}
        maxLength={5000}
        value={content}
        onChange={(e) => setContent(e.target.value)}
      />
      <label className={styles.pinToggle} htmlFor={`${id}-pin`}>
        <input id={`${id}-pin`} type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
        <span>Pin it to the top</span>
      </label>
      <ExpiryPicker
        value={keep}
        date={date}
        onChange={(k, d) => {
          setKeep(k);
          setDate(d);
        }}
        current={item ? (item.expires_on ?? null) : undefined}
        pinned={pinned}
      />
      {error && (
        <span className={styles.toolError} role="alert">
          {error}
        </span>
      )}
      <div className={styles.formActions}>
        <button type="button" className={styles.secondary} onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="submit" className={styles.primary} disabled={busy}>
          {busy ? "Pinning it up" : item ? "Save" : "Post"}
        </button>
      </div>
    </form>
  );
}
