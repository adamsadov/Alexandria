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
 */
import { FormEvent, useEffect, useId, useState } from "react";
import { Pencil, Pin, PinOff, Plus, ScrollText, Trash2 } from "lucide-react";
import {
  createAnnouncement,
  dayLabel,
  deleteAnnouncement,
  fetchAnnouncements,
  updateAnnouncement,
  type Announcement,
} from "@/lib/clubRoom";
import { AnnouncementsSkeleton } from "./TabSkeletons";
import styles from "./Announcements.module.css";

/** Pin colours, picked by id so a sheet keeps its pin */
const PINS = ["red", "green", "blue", "cream"] as const;

export function AnnouncementsTab({ clubId, isOwner }: { clubId: number; isOwner: boolean }) {
  const [items, setItems] = useState<Announcement[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchAnnouncements(clubId, controller.signal)
      .then((list) => setItems(sorted(list)))
      .catch((err) => !controller.signal.aborted && setError(err.message));
    return () => controller.abort();
  }, [clubId]);

  if (error && !items) return <p className={styles.error}>{error}</p>;
  if (!items) return <AnnouncementsSkeleton />;

  const replace = (saved: Announcement) =>
    setItems((list) => sorted((list ?? []).map((x) => (x.id === saved.id ? saved : x))));

  return (
    <div className={styles.wrap}>
      <div className={styles.head}>
        <div>
          <h2 className={styles.heading}>Announcements</h2>
          <p className={styles.sub}>
            {items.length ? "Word from the club's owners. Pinned ones stay at the top." : "Nothing on the board yet."}
          </p>
        </div>
        {isOwner && !composing && (
          <button data-action="add" type="button" className={styles.primary} onClick={() => setComposing(true)}>
            <Plus aria-hidden />
            <span>Post an announcement</span>
          </button>
        )}
      </div>

      <div className={styles.frame}>
        <div className={styles.cork}>
          {items.length === 0 && !composing ? (
            <div className={styles.empty}>
              <span className={styles.lonePin} aria-hidden />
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
                <li className={styles.slot} style={{ "--tilt": "-0.6deg", "--i": 0 } as React.CSSProperties}>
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
                  style={{ "--i": Math.min(i, 8), "--tilt": `${((item.id * 37) % 7) / 2 - 1.5}deg` } as React.CSSProperties}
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
                      onEdit={() => setEditing(item.id)}
                      onPin={async () => replace(await updateAnnouncement(item.id, { is_pinned: !item.is_pinned }))}
                      onDelete={async () => {
                        await deleteAnnouncement(item.id);
                        setItems((list) => (list ?? []).filter((x) => x.id !== item.id));
                      }}
                    />
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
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
  onEdit,
  onPin,
  onDelete,
}: {
  item: Announcement;
  isOwner: boolean;
  onEdit: () => void;
  onPin: () => Promise<void>;
  onDelete: () => Promise<void>;
}) {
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
    <article className={styles.note} data-pinned={item.is_pinned || undefined}>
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
      <p className={styles.sign}>
        <span>— {item.created_by_username || "The owners"}</span>
        <time dateTime={item.created_on}>{dayLabel(item.created_on)}</time>
      </p>
      {isOwner && (
        <div className={styles.tools}>
          {confirming ? (
            <>
              <span className={styles.confirmText}>Take this one down?</span>
              <button type="button" className={styles.tool} onClick={() => setConfirming(false)} disabled={busy}>
                Keep it
              </button>
              <button type="button" className={styles.toolDanger} onClick={() => run(onDelete)} disabled={busy}>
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
              <button data-action="delete" type="button" className={`${styles.tool} ${styles.trash}`} onClick={() => setConfirming(true)} aria-label="Take down">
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
  onSave: (draft: { title: string; content: string; is_pinned: boolean }) => Promise<void>;
}) {
  const id = useId();
  const [title, setTitle] = useState(item?.title ?? "");
  const [content, setContent] = useState(item?.content ?? "");
  const [pinned, setPinned] = useState(!!item?.is_pinned);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError("It needs a heading and a few words.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave({ title: title.trim(), content: content.trim(), is_pinned: pinned });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't post it.");
      setBusy(false);
    }
  }

  return (
    <form className={`${styles.note} ${styles.formNote}`} onSubmit={submit} noValidate>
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
