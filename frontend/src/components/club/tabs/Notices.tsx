"use client";

/**
 * Announcements, as notices nailed up in the reading room: each one a papyrus
 * scroll that unrolls into place, rods top and bottom. Pinned notices wear a
 * wax seal and come first.
 *
 *   [Post a notice]                                  (owners)
 *   ╔═ rod ═══════════╗  ╔═ rod ═══════════╗
 *   ║ (seal) Meeting   ║  ║ New book!        ║
 *   ║ Thursday at 8…   ║  ║ We're reading…   ║
 *   ║ — Ava · 3 Dec    ║  ║ — Ben · 1 Dec    ║
 *   ╚═ rod ═══════════╝  ╚═ rod ═══════════╝
 *
 * Owners can pin, edit or take a notice down from the scroll itself.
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
import { NoticesSkeleton } from "./TabSkeletons";
import styles from "./Notices.module.css";

export function NoticesTab({ clubId, isOwner }: { clubId: number; isOwner: boolean }) {
  const [notices, setNotices] = useState<Announcement[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchAnnouncements(clubId, controller.signal)
      .then(setNotices)
      .catch((err) => !controller.signal.aborted && setError(err.message));
    return () => controller.abort();
  }, [clubId]);

  const sorted = (list: Announcement[]) =>
    [...list].sort(
      (a, b) => Number(!!b.is_pinned) - Number(!!a.is_pinned) || b.created_on.localeCompare(a.created_on)
    );

  if (error && !notices) return <p className={styles.error}>{error}</p>;
  if (!notices) return <NoticesSkeleton />;

  return (
    <div className={styles.board}>
      <div className={styles.head}>
        <div>
          <h2 className={styles.heading}>Notices</h2>
          <p className={styles.sub}>
            {notices.length
              ? "Word from the club's owners, newest first. Sealed ones stay at the top."
              : "Nothing nailed up yet."}
          </p>
        </div>
        {isOwner && !composing && (
          <button type="button" className={styles.primary} onClick={() => setComposing(true)}>
            <Plus aria-hidden />
            <span>Post a notice</span>
          </button>
        )}
      </div>

      {composing && (
        <NoticeForm
          onCancel={() => setComposing(false)}
          onSave={async (draft) => {
            const made = await createAnnouncement(clubId, draft);
            setNotices((n) => sorted([made, ...(n ?? [])]));
            setComposing(false);
          }}
        />
      )}

      {notices.length === 0 && !composing ? (
        <div className={styles.empty}>
          <ScrollText aria-hidden />
          <p>The notice board is bare.</p>
          <span>
            {isOwner
              ? "Post the next meeting, a reading reminder, or a welcome for new members."
              : "When the owners post news about meetings or the next book, it'll be pinned here."}
          </span>
        </div>
      ) : (
        <ol className={styles.scrolls}>
          {notices.map((notice, i) =>
            editing === notice.id ? (
              <li key={notice.id} className={styles.wide}>
                <NoticeForm
                  notice={notice}
                  onCancel={() => setEditing(null)}
                  onSave={async (draft) => {
                    const saved = await updateAnnouncement(notice.id, draft);
                    setNotices((n) => sorted((n ?? []).map((x) => (x.id === saved.id ? saved : x))));
                    setEditing(null);
                  }}
                />
              </li>
            ) : (
              <li key={notice.id} style={{ "--i": Math.min(i, 8), "--tilt": `${((notice.id * 37) % 5) - 2}deg` } as React.CSSProperties}>
                <Scroll
                  notice={notice}
                  isOwner={isOwner}
                  onEdit={() => setEditing(notice.id)}
                  onPin={async () => {
                    const saved = await updateAnnouncement(notice.id, { is_pinned: !notice.is_pinned });
                    setNotices((n) => sorted((n ?? []).map((x) => (x.id === saved.id ? saved : x))));
                  }}
                  onDelete={async () => {
                    await deleteAnnouncement(notice.id);
                    setNotices((n) => (n ?? []).filter((x) => x.id !== notice.id));
                  }}
                />
              </li>
            )
          )}
        </ol>
      )}
    </div>
  );
}

function Scroll({
  notice,
  isOwner,
  onEdit,
  onPin,
  onDelete,
}: {
  notice: Announcement;
  isOwner: boolean;
  onEdit: () => void;
  onPin: () => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [long] = useState(notice.content.length > 420);
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work.");
      setBusy(false);
    }
  }

  return (
    <article className={styles.scroll} data-pinned={notice.is_pinned || undefined}>
      <span className={styles.rod} aria-hidden />
      <div className={styles.sheet}>
        {notice.is_pinned && (
          <span className={styles.seal} title="Pinned">
            <span aria-hidden>A</span>
            <span className={styles.srOnly}>Pinned</span>
          </span>
        )}
        <h3 className={styles.title}>{notice.title}</h3>
        <div className={styles.text} data-clamped={(long && !open) || undefined}>
          {notice.content.split(/\n{2,}/).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
        {long && (
          <button type="button" className={styles.unroll} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
            {open ? "Roll it back up" : "Unroll the rest"}
          </button>
        )}
        <p className={styles.sign}>
          <span>— {notice.created_by_username || "The owners"}</span>
          <time dateTime={notice.created_on}>{dayLabel(notice.created_on)}</time>
        </p>
        {isOwner && (
          <div className={styles.tools}>
            {confirming ? (
              <>
                <span className={styles.confirmText}>Take this notice down?</span>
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
                  {notice.is_pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
                  {notice.is_pinned ? "Unseal" : "Seal to top"}
                </button>
                <button type="button" className={styles.tool} onClick={onEdit}>
                  <Pencil aria-hidden />
                  Edit
                </button>
                <button type="button" className={styles.tool} onClick={() => setConfirming(true)} aria-label="Take down">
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
      </div>
      <span className={styles.rod} aria-hidden />
    </article>
  );
}

function NoticeForm({
  notice,
  onCancel,
  onSave,
}: {
  notice?: Announcement;
  onCancel: () => void;
  onSave: (draft: { title: string; content: string; is_pinned: boolean }) => Promise<void>;
}) {
  const id = useId();
  const [title, setTitle] = useState(notice?.title ?? "");
  const [content, setContent] = useState(notice?.content ?? "");
  const [pinned, setPinned] = useState(!!notice?.is_pinned);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError("A notice needs a heading and a few words.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave({ title: title.trim(), content: content.trim(), is_pinned: pinned });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't post the notice.");
      setBusy(false);
    }
  }

  return (
    <form className={`${styles.scroll} ${styles.formScroll}`} onSubmit={submit} noValidate>
      <span className={styles.rod} aria-hidden />
      <div className={styles.sheet}>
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
          aria-label="The notice"
          rows={5}
          maxLength={5000}
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <div className={styles.formFoot}>
          <label className={styles.pinToggle} htmlFor={`${id}-pin`}>
            <input id={`${id}-pin`} type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
            <span>Seal it to the top</span>
          </label>
          <div className={styles.formActions}>
            {error && (
              <span className={styles.toolError} role="alert">
                {error}
              </span>
            )}
            <button type="button" className={styles.secondary} onClick={onCancel} disabled={busy}>
              Cancel
            </button>
            <button type="submit" className={styles.primary} disabled={busy}>
              {busy ? "Nailing it up" : notice ? "Save notice" : "Post notice"}
            </button>
          </div>
        </div>
      </div>
      <span className={styles.rod} aria-hidden />
    </form>
  );
}
