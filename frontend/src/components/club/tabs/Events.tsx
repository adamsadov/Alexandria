"use client";

/**
 * Club events (#61), inside the schedule's dialog: reading one, and the form
 * that adds or changes one.
 *
 *   Discussion night                                  (×)
 *   Thu 14 Jan, 7:30 PM             in 3 days
 *   Bring a snack.
 *   [✓ Going 5 | ? Maybe 2 | ✕ Can't go 1]                 ← EventReplies
 *   ┌ [▤] Agenda        Google Docs · docs.google.com ↗ ┐
 *   └ [PDF] Notes       PDF · example.com             ↗ ┘
 *   [Add to my calendar]              [Edit] [Remove]      ← owners
 *
 * Links are addresses only. They open in a new tab, and always say where
 * they go. Each one's icon comes from its address (lib/eventLinks).
 */
import { FormEvent, useId, useRef, useState } from "react";
import { ArrowUpRight, Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { DatePicker } from "@/components/ui/DatePicker";
import { TimePicker } from "@/components/ui/TimePicker";
import { createEvent, deleteEvent, updateEvent, type ClubEvent, type EventColor } from "@/lib/clubRoom";
import { dayLabel, isoDay, timeLabel, timeOfDay } from "@/lib/dates";
import { kindLabel, linkDomain, linkKind, webAddress } from "@/lib/eventLinks";
import form from "@/components/shelves/ShelfFormDialog.module.css";
import { CalendarMenu } from "./CalendarMenu";
import { EventReplies, type ReplyProps } from "./EventReplies";
import { howSoon } from "./howSoon";
import { LinkIcon } from "./LinkIcon";
import styles from "./Events.module.css";

/** The server's limit too (ClubEventSerializer.MOST_LINKS) */
const MOST_LINKS = 8;

/** In the order they're offered; the shades are in styles/event-colors.css */
const COLORS: { value: EventColor; name: string }[] = [
  { value: "green", name: "Green" },
  { value: "teal", name: "Teal" },
  { value: "blue", name: "Blue" },
  { value: "plum", name: "Plum" },
  { value: "rose", name: "Rose" },
  { value: "copper", name: "Copper" },
  { value: "gold", name: "Gold" },
  { value: "slate", name: "Slate" },
];

/* ------------------------------------------------------------------ reading one */

export function EventView({
  event,
  replying,
  clubId,
  clubName,
  exportable = true,
  isOwner,
  busy,
  setBusy,
  onEdit,
  onDeleted,
}: {
  event: ClubEvent;
  replying: ReplyProps;
  clubId: number;
  clubName: string;
  exportable?: boolean;
  isOwner: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onEdit: () => void;
  onDeleted: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const soon = howSoon(event.starts_at, Date.now());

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
      <div className={styles.when} data-event-color={event.color}>
        <strong>
          {dayLabel(event.starts_at, { weekday: true })}, {timeLabel(event.starts_at)}
        </strong>
        <span>{soon === "now" ? "happening now" : (soon ?? "It's over")}</span>
      </div>
      {event.description && <p className={styles.note}>{event.description}</p>}
      <EventReplies event={event} over={!soon} {...replying} />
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
                    <span className={styles.linkLabel}>{link.label || kindLabel(kind)}</span>
                    <span className={styles.linkWhere}>
                      {link.label && kind !== "link" ? `${kindLabel(kind)} · ` : ""}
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
            <button data-danger="solid" type="button" className={form.danger} onClick={remove} disabled={busy}>
              {busy ? "Removing" : "Remove it"}
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.viewActions}>
          {exportable && <CalendarMenu event={event} clubId={clubId} clubName={clubName} />}
          {isOwner && (
            <span className={styles.ownerTools}>
              <button data-action="edit" type="button" className={styles.tool} onClick={onEdit}>
                <Pencil aria-hidden />
                Edit
              </button>
              <button data-action="delete" type="button" className={styles.tool} data-danger="soft" onClick={() => setConfirming(true)}>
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
  startOn,
  busy,
  setBusy,
  onCancel,
  onSaved,
}: {
  event: ClubEvent | null;
  clubId: number;
  /** The day a new one starts out on */
  startOn: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onCancel: () => void;
  onSaved: (event: ClubEvent, isNew: boolean) => void;
}) {
  const id = useId();
  const today = isoDay(new Date());
  const [title, setTitle] = useState(event?.title ?? "");
  const [date, setDate] = useState(() => (event ? isoDay(new Date(event.starts_at)) : startOn));
  const [time, setTime] = useState(() => (event ? timeOfDay(event.starts_at) : "19:00"));
  const [color, setColor] = useState<EventColor>(event?.color ?? "green");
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
    const moved = !event || date !== isoDay(new Date(event.starts_at)) || time !== timeOfDay(event.starts_at);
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
        color,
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
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
      </div>

      <div className={styles.whenRow}>
        <div className={form.field}>
          <label htmlFor={`${id}-d`} className={form.label}>
            Day
          </label>
          {/* one that's over can keep its day while the rest is changed */}
          <DatePicker id={`${id}-d`} label="Day" value={date} onChange={setDate} min={date < today ? date : today} />
        </div>
        <div className={form.field}>
          <label htmlFor={`${id}-h`} className={form.label}>
            Time
          </label>
          <TimePicker id={`${id}-h`} label="Time" value={time} onChange={setTime} />
        </div>
      </div>

      <fieldset className={styles.colors}>
        <legend className={form.label}>
          Colour <span className={form.optional}>on the calendar</span>
        </legend>
        <div>
          {COLORS.map((c) => (
            <label key={c.value} data-event-color={c.value} title={c.name}>
              <input
                type="radio"
                name={`${id}-c`}
                value={c.value}
                aria-label={c.name}
                checked={color === c.value}
                onChange={() => setColor(c.value)}
              />
              <Check aria-hidden strokeWidth={3} />
            </label>
          ))}
        </div>
      </fieldset>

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
