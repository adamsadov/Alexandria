"use client";

/**
 * Club events (#61), inside the schedule's dialog: reading one, and the form
 * that adds or changes one.
 *
 *   Discussion night                                  (×)
 *   Thu 14 Jan · 19:30              in 3 days
 *   About Part one, read by 10 Jan
 *   Bring a snack.
 *   ┌ [doc] Agenda        Google Doc · docs.google.com  ↗ ┐
 *   └ [pdf] Chapter notes PDF · example.com             ↗ ┘
 *   [Add to my calendar]              [Remove] [Edit]      ← owners
 *
 * Links are addresses only. They open in a new tab, and always say where
 * they go. Each one's icon comes from its address (lib/eventLinks).
 */
import { FormEvent, useId, useRef, useState } from "react";
import {
  ArrowUpRight,
  CalendarArrowDown,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Link2,
  Pencil,
  Plus,
  Presentation,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { Dropdown } from "@/components/ui/Dropdown";
import {
  createEvent,
  dayLabel,
  deleteEvent,
  eventCalendarUrl,
  isoDay,
  timeLabel,
  updateEvent,
  type ClubEvent,
  type Milestone,
} from "@/lib/clubRoom";
import { LINK_KIND_LABEL, linkDomain, linkKind, webAddress, type LinkKind } from "@/lib/eventLinks";
import form from "@/components/shelves/ShelfFormDialog.module.css";
import styles from "./Events.module.css";

/** The server's limit too (ClubEventSerializer.MOST_LINKS) */
const MOST_LINKS = 8;

const ICONS: Record<LinkKind, typeof FileText> = {
  pdf: FileText,
  doc: FileText,
  sheet: FileSpreadsheet,
  slides: Presentation,
  form: ClipboardList,
  drive: HardDrive,
  call: Video,
  link: Link2,
};

function LinkIcon({ kind }: { kind: LinkKind }) {
  const Icon = ICONS[kind];
  return (
    <span className={styles.linkIcon} data-kind={kind} aria-hidden>
      {kind === "pdf" ? <b>PDF</b> : <Icon />}
    </span>
  );
}

/** "today", "tomorrow", "in 3 days"; nothing once it's over */
function until(startsAt: string) {
  const now = new Date();
  const day = new Date(startsAt);
  const days = Math.round(
    (new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime() -
      new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
      86400000
  );
  if (days < 0) return null;
  return days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
}

/* ------------------------------------------------------------------ reading one */

export function EventView({
  event,
  clubId,
  isOwner,
  busy,
  setBusy,
  onEdit,
  onDeleted,
}: {
  event: ClubEvent;
  clubId: number;
  isOwner: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onEdit: () => void;
  onDeleted: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const away = until(event.starts_at);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await deleteEvent(clubId, event.id);
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't remove it.");
      setBusy(false);
    }
  }

  return (
    <div className={form.form}>
      <div className={styles.when}>
        <strong>
          {dayLabel(event.starts_at, { weekday: true })}, {timeLabel(event.starts_at)}
        </strong>
        <span>{away ?? "It's over"}</span>
      </div>
      {event.stop && (
        <p className={styles.about}>
          About <em>{event.stop.title}</em>, read by {dayLabel(event.stop.target_date)}
        </p>
      )}
      {event.description && <p className={styles.note}>{event.description}</p>}
      {!!event.links?.length && (
        <ul className={styles.links}>
          {event.links.map((link, i) => {
            const kind = linkKind(link.url);
            const domain = linkDomain(link.url);
            return (
              <li key={i}>
                <a href={link.url} target="_blank" rel="noopener noreferrer" className={styles.link}>
                  <LinkIcon kind={kind} />
                  <span className={styles.linkText}>
                    <span className={styles.linkLabel}>{link.label || LINK_KIND_LABEL[kind]}</span>
                    <span className={styles.linkWhere}>
                      {link.label && kind !== "link" ? `${LINK_KIND_LABEL[kind]} · ` : ""}
                      {domain}
                    </span>
                  </span>
                  <ArrowUpRight aria-label="Opens in a new tab" className={styles.away} />
                </a>
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p className={form.alert} role="alert">
          {error}
        </p>
      )}
      {confirming ? (
        <div className={form.confirm} role="group" aria-label="Remove this event?">
          <p className={form.confirmText}>Remove this event and its links? This can&apos;t be undone.</p>
          <div className={form.actions}>
            <button type="button" className={form.secondary} onClick={() => setConfirming(false)} disabled={busy} autoFocus>
              Keep it
            </button>
            <button type="button" className={form.danger} onClick={remove} disabled={busy}>
              {busy ? "Removing" : "Remove it"}
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.viewActions}>
          <a className={styles.calendarButton} href={eventCalendarUrl(clubId, event.id)} download>
            <CalendarArrowDown aria-hidden />
            Add to my calendar
          </a>
          {isOwner && (
            <span className={styles.ownerTools}>
              <button data-action="edit" type="button" className={styles.tool} onClick={onEdit}>
                <Pencil aria-hidden />
                Edit
              </button>
              <button data-action="delete" type="button" className={styles.tool} data-danger onClick={() => setConfirming(true)}>
                <Trash2 aria-hidden />
                Remove
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ adding or changing one */

type LinkDraft = { key: number; label: string; url: string };

export function EventForm({
  event,
  clubId,
  stops,
  title,
  onTitle,
  date,
  onDate,
  busy,
  setBusy,
  onCancel,
  onSaved,
}: {
  event: ClubEvent | null;
  clubId: number;
  /** The stops it can be about */
  stops: Milestone[];
  /** Held by the dialog, so they stay when you switch between a stop and an event */
  title: string;
  onTitle: (title: string) => void;
  date: string;
  onDate: (date: string) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onCancel: () => void;
  onSaved: (event: ClubEvent, isNew: boolean) => void;
}) {
  const id = useId();
  const [time, setTime] = useState(() => (event ? timeLabel(event.starts_at) : "19:00"));
  const [stop, setStop] = useState<number>(event?.milestone ?? 0); // 0: none
  const [description, setDescription] = useState(event?.description ?? "");
  const [links, setLinks] = useState<LinkDraft[]>(() =>
    (event?.links ?? []).map((l, i) => ({ key: i, label: l.label ?? "", url: l.url }))
  );
  const nextKey = useRef(links.length);
  const [badLink, setBadLink] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  function patchLink(key: number, change: Partial<LinkDraft>) {
    setLinks((list) => list.map((l) => (l.key === key ? { ...l, ...change } : l)));
    if (badLink === key) {
      setBadLink(null);
      setError(null);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBadLink(null);
    if (!title.trim() || !date || !time) return setError("An event needs a name, a day and a time.");
    const startsAt = new Date(`${date}T${time}`);
    const moved = !event || date !== isoDay(new Date(event.starts_at)) || time !== timeLabel(event.starts_at);
    if (Number.isNaN(startsAt.getTime())) return setError("That day or time doesn't look right.");
    if (moved && startsAt <= new Date()) return setError("Pick a time that's still ahead.");

    const kept: { label: string; url: string }[] = [];
    for (const link of links) {
      if (!link.url.trim() && !link.label.trim()) continue; // an empty row
      const url = webAddress(link.url);
      if (!url) {
        setBadLink(link.key);
        return setError("That link isn't a web address. It should look like https://docs.google.com/…");
      }
      kept.push({ label: link.label.trim(), url });
    }

    setBusy(true);
    setError(null);
    try {
      const draft = {
        title: title.trim(),
        description: description.trim(),
        milestone: stop || null,
        links: kept,
        ...(moved ? { starts_at: startsAt.toISOString() } : {}),
      };
      const saved = event
        ? await updateEvent(clubId, event.id, draft)
        : await createEvent(clubId, { ...draft, starts_at: startsAt.toISOString() });
      onSaved(saved, !event);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the event.");
      setBusy(false);
    }
  }

  return (
    <form className={form.form} onSubmit={submit} noValidate>
      <div className={form.field}>
        <label htmlFor={`${id}-n`} className={form.label}>
          Name
        </label>
        <div className={form.inputWrap}>
          <input
            id={`${id}-n`}
            className={form.input}
            value={title}
            maxLength={120}
            placeholder="Discussion night"
            onChange={(e) => onTitle(e.target.value)}
          />
        </div>
      </div>

      <div className={styles.whenRow}>
        <div className={form.field}>
          <label htmlFor={`${id}-d`} className={form.label}>
            Day
          </label>
          <div className={form.inputWrap}>
            <input id={`${id}-d`} type="date" className={form.input} value={date} onChange={(e) => onDate(e.target.value)} />
          </div>
        </div>
        <div className={form.field}>
          <label htmlFor={`${id}-h`} className={form.label}>
            Time
          </label>
          <div className={form.inputWrap}>
            <input id={`${id}-h`} type="time" className={form.input} value={time} onChange={(e) => setTime(e.target.value)} />
          </div>
        </div>
      </div>

      {stops.length > 0 && (
        <div className={form.field}>
          <span className={form.label}>
            About a stop <span className={form.optional}>optional</span>
          </span>
          <Dropdown
            label="About a stop"
            className={styles.stopPick}
            value={stop}
            onChange={setStop}
            options={[
              { value: 0, label: "No stop in particular" },
              ...stops.map((s) => ({ value: s.id, label: s.title, meta: dayLabel(s.target_date) })),
            ]}
          />
        </div>
      )}

      <div className={form.field}>
        <label htmlFor={`${id}-x`} className={form.label}>
          A note <span className={form.optional}>optional</span>
        </label>
        <div className={form.inputWrap}>
          <textarea
            id={`${id}-x`}
            className={form.input}
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="We'll talk about the ending, so be caught up"
          />
        </div>
      </div>

      <div className={form.field} role="group" aria-labelledby={`${id}-l`}>
        <span id={`${id}-l`} className={form.label}>
          Links <span className={form.optional}>a Google Doc, a PDF, a video call</span>
        </span>
        {links.length > 0 && (
          <ul className={styles.linkRows}>
            {links.map((link, i) => (
              <li key={link.key} className={styles.linkRow} data-bad={badLink === link.key || undefined}>
                <LinkIcon kind={linkKind(webAddress(link.url) ?? "")} />
                <span className={styles.linkFields}>
                  <input
                    className={styles.urlInput}
                    inputMode="url"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={1000}
                    aria-label={`Link ${i + 1}: address`}
                    aria-invalid={badLink === link.key || undefined}
                    placeholder="Paste the address"
                    value={link.url}
                    autoFocus={!event && !link.url}
                    onChange={(e) => patchLink(link.key, { url: e.target.value })}
                  />
                  <input
                    className={styles.labelInput}
                    maxLength={80}
                    aria-label={`Link ${i + 1}: name`}
                    placeholder="What to call it, like Agenda"
                    value={link.label}
                    onChange={(e) => patchLink(link.key, { label: e.target.value })}
                  />
                </span>
                <button
                  type="button"
                  className={styles.dropLink}
                  aria-label={`Take link ${i + 1} off`}
                  onClick={() => setLinks((list) => list.filter((l) => l.key !== link.key))}
                >
                  <X aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        {links.length < MOST_LINKS && (
          <button
            data-action="add"
            type="button"
            className={styles.addLink}
            onClick={() => setLinks((list) => [...list, { key: nextKey.current++, label: "", url: "" }])}
          >
            <Plus aria-hidden />
            {links.length ? "Add another link" : "Add a link"}
          </button>
        )}
      </div>

      {error && (
        <p className={form.alert} role="alert">
          {error}
        </p>
      )}
      <div className={form.actions}>
        <button type="button" className={form.secondary} onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        <button type="submit" className={`${form.primary} ${styles.even}`} disabled={busy}>
          {busy ? "Saving" : event ? "Save" : "Add the event"}
        </button>
      </div>
    </form>
  );
}
