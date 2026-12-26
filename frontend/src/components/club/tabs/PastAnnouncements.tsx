"use client";

/**
 * Owners only: the announcements that have come down (#76), kept in a
 * drawer under the board. Each can go back up for a while, or be deleted
 * for good.
 *
 *   [🗄 Past announcements ▾]
 *   ┌ drawer ───────────────────────────────────────────┐
 *   │ ┌ Meeting moved ─┐ ┌ Bring snacks ──┐              │
 *   │ │ came down 3 Jan │ │ came down 1 Jan │   faded,    │
 *   │ │ [↥ Put back up] │ │ [↥ Put back up] │   filed     │
 *   │ └─────────────────┘ └─────────────────┘             │
 *   └───────────────────────────────────────────────────┘
 */
import { useEffect, useState } from "react";
import { Archive, ArchiveRestore, ChevronDown, Trash2 } from "lucide-react";
import { deleteAnnouncement, fetchPastAnnouncements, updateAnnouncement, type Announcement } from "@/lib/clubRoom";
import { ExpiryPicker } from "./ExpiryPicker";
import { comesDownAt, DEFAULT_KEEP, longDate, type KeepFor } from "./expiry";
import styles from "./Announcements.module.css";

export function PastAnnouncements({
  clubId,
  items,
  setItems,
  boardFull,
  onRestored,
}: {
  clubId: number;
  items: Announcement[] | null;
  /** No room on the board: putting one back up waits until one comes down */
  boardFull: boolean;
  setItems: (update: (list: Announcement[] | null) => Announcement[] | null) => void;
  onRestored: (saved: Announcement) => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || items) return;
    const controller = new AbortController();
    fetchPastAnnouncements(clubId, controller.signal)
      .then((list) => setItems(() => list))
      .catch((err) => !controller.signal.aborted && setError(err.message));
    return () => controller.abort();
  }, [open, items, clubId, setItems]);

  return (
    <section className={styles.past} aria-label="Past announcements">
      <button type="button" className={styles.pastToggle} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Archive aria-hidden />
        <span>Past announcements</span>
        {items && items.length > 0 && <span className={styles.pastCount}>{items.length}</span>}
        <ChevronDown aria-hidden className={styles.chevron} />
      </button>
      <div className={styles.drawer} data-open={open || undefined}>
        <div className={styles.drawerInner}>
          {error && !items ? (
            <p className={styles.pastQuiet}>{error}</p>
          ) : !items ? (
            <ul className={styles.pastGrid} aria-hidden>
              {[0, 1, 2].map((i) => (
                <li key={i} className={styles.pastSkeleton} />
              ))}
            </ul>
          ) : items.length === 0 ? (
            <p className={styles.pastQuiet}>
              Nothing has come down yet. Announcements land here when their time is up or you take one down.
            </p>
          ) : (
            <ul className={styles.pastGrid}>
              {items.map((item, i) => (
                <PastCard
                  key={item.id}
                  item={item}
                  index={i}
                  boardFull={boardFull}
                  onRestored={(saved) => {
                    setItems((list) => (list ?? []).filter((x) => x.id !== saved.id));
                    onRestored(saved);
                  }}
                  onDeleted={() => setItems((list) => (list ?? []).filter((x) => x.id !== item.id))}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function PastCard({
  item,
  index,
  boardFull,
  onRestored,
  onDeleted,
}: {
  item: Announcement;
  index: number;
  boardFull: boolean;
  onRestored: (saved: Announcement) => void;
  onDeleted: () => void;
}) {
  const [mode, setMode] = useState<"idle" | "restoring" | "deleting">("idle");
  const [keep, setKeep] = useState<KeepFor>(DEFAULT_KEEP);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState<"up" | "gone" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cameDown = item.expires_on ? new Date(item.expires_on) : null;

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

  const putBack = () =>
    run(async () => {
      const when = comesDownAt(keep, "");
      const saved = await updateAnnouncement(item.id, { expires_on: when ? when.toISOString() : null });
      setLeaving("up");
      window.setTimeout(() => onRestored(saved), 420);
    });

  const remove = () =>
    run(async () => {
      await deleteAnnouncement(item.id);
      setLeaving("gone");
      window.setTimeout(onDeleted, 380);
    });

  return (
    <li className={styles.pastCard} data-leaving={leaving || undefined} style={{ "--i": Math.min(index, 8) } as React.CSSProperties}>
      <h4 className={styles.pastTitle}>{item.title}</h4>
      <p className={styles.pastText}>{item.content}</p>
      <p className={styles.pastMeta}>
        {cameDown ? <>Came down {pastWhen(cameDown)}</> : "Came down"}
        {item.created_by_username && <> · {item.created_by_username}</>}
      </p>
      {mode === "restoring" ? (
        <div className={styles.pastRestore}>
          <ExpiryPicker value={keep} date="" onChange={(k) => setKeep(k)} compact />
          <div className={styles.pastActions}>
            <button type="button" className={styles.tool} onClick={() => setMode("idle")} disabled={busy}>
              Cancel
            </button>
            <button type="button" className={styles.restoreButton} onClick={putBack} disabled={busy}>
              <ArchiveRestore aria-hidden />
              {busy ? "Pinning it up" : "Put it up"}
            </button>
          </div>
        </div>
      ) : mode === "deleting" ? (
        <div className={styles.pastActions}>
          <span className={styles.confirmText}>Delete it for good?</span>
          <button type="button" className={styles.tool} onClick={() => setMode("idle")} disabled={busy}>
            Keep it
          </button>
          <button data-danger="solid" type="button" className={styles.toolDanger} onClick={remove} disabled={busy}>
            {busy ? "Deleting" : "Delete"}
          </button>
        </div>
      ) : (
        <div className={styles.pastActions}>
          <button
            type="button"
            className={styles.restoreButton}
            onClick={() => setMode("restoring")}
            disabled={boardFull}
            title={boardFull ? "The board is full. Take one down first." : undefined}
          >
            <ArchiveRestore aria-hidden />
            Put back up
          </button>
          <button
            type="button"
            data-danger="soft"
            className={styles.tool}
            onClick={() => setMode("deleting")}
            aria-label={`Delete “${item.title}” for good`}
          >
            <Trash2 aria-hidden />
          </button>
        </div>
      )}
      {error && (
        <span className={styles.toolError} role="alert">
          {error}
        </span>
      )}
    </li>
  );
}

/** "today", "yesterday", "on 3 January" */
function pastWhen(d: Date) {
  const today = new Date();
  const days = Math.round(
    (new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() -
      new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
      86400000
  );
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `on ${longDate(d)}`;
}
