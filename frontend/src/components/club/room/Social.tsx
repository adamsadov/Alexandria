"use client";

/**
 * The small pieces every club conversation uses:
 *
 *   <ReaderAvatar>   a reader's picture, or their initials on green
 *   <LikeButton>     ♥ 12: the heart springs, sparks burst, the count rolls
 *   <Reactions>      🔥 3  😂 1  [☺+]: emoji chips and a palette to add one
 *   <SpoilerVeil>    blurs words written past your page until you say it's fine
 *   <ReportDialog>   "What's wrong with it?": reasons, a note, then a thank-you
 *
 * Likes and reactions change on screen straight away and quietly undo if the
 * server says no. With `demo` they only change on screen (the landing page).
 */
import { FormEvent, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Check, EyeOff, Flag, Heart, SmilePlus, X } from "lucide-react";
import { mediaUrl } from "@/lib/api";
import { initials } from "@/lib/portraits";
import {
  REACTIONS,
  REPORT_REASONS,
  report,
  toggleLike,
  toggleReaction,
  type Reaction,
  type ReportReason,
} from "@/lib/clubRoom";
import { useModalDialog } from "@/components/ui/useModalDialog";
import form from "@/components/shelves/ShelfFormDialog.module.css";
import styles from "./Social.module.css";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/* ------------------------------------------------------------------ avatar */

export function ReaderAvatar({ name, src, size = 36 }: { name: string; src?: string | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  const url = mediaUrl(src);
  return (
    <span className={styles.avatar} style={{ "--size": `${size}px` } as React.CSSProperties} aria-hidden>
      {url && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <span>{initials(name)}</span>
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ like */

export function LikeButton({
  kind,
  id,
  liked: initialLiked,
  count: initialCount,
  size = "md",
  demo = false,
}: {
  kind: "post" | "comment";
  id: number;
  liked: boolean;
  count: number;
  size?: "sm" | "md";
  demo?: boolean;
}) {
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [burst, setBurst] = useState(0);
  const pending = useRef(false);

  async function toggle() {
    if (pending.current) return;
    pending.current = true;
    const next = !liked;
    setLiked(next);
    setCount((n) => Math.max(0, n + (next ? 1 : -1)));
    if (next) setBurst((n) => n + 1);
    if (demo) {
      pending.current = false;
      return;
    }
    try {
      const result = await toggleLike(kind, id);
      setLiked(result.liked);
      setCount(result.like_count);
    } catch {
      setLiked(!next);
      setCount((n) => Math.max(0, n + (next ? -1 : 1)));
    } finally {
      pending.current = false;
    }
  }

  return (
    <button
      type="button"
      className={cx(styles.like, size === "sm" && styles.likeSm)}
      data-on={liked || undefined}
      aria-pressed={liked}
      aria-label={liked ? `Unlike (${count} likes)` : `Like (${count} likes)`}
      onClick={toggle}
    >
      <span className={styles.heartWrap} aria-hidden>
        <Heart className={styles.heart} key={`h${burst}`} />
        {burst > 0 && liked && (
          <span className={styles.burst} key={burst}>
            {Array.from({ length: 8 }, (_, i) => (
              <i key={i} style={{ "--a": `${i * 45}deg` } as React.CSSProperties} />
            ))}
          </span>
        )}
      </span>
      <span className={styles.count} aria-hidden>
        <span key={count} className={styles.countRoll} data-dir={liked ? "up" : "down"}>
          {count}
        </span>
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ reactions */

export function Reactions({ commentId, initial, demo = false }: { commentId: number; initial: Reaction[]; demo?: boolean }) {
  const [reactions, setReactions] = useState(initial);
  const [open, setOpen] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const palette = useRef<HTMLDivElement>(null);
  const paletteId = useId();

  // On a narrow screen it slides left until the last emoji fits
  useLayoutEffect(() => {
    const el = palette.current;
    if (!open || !el || !wrap.current) return;
    const room = document.documentElement.clientWidth - 12 - wrap.current.getBoundingClientRect().left;
    el.style.left = `${Math.min(0, room - el.offsetWidth)}px`;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  async function react(emoji: string) {
    setOpen(false);
    const before = reactions;
    const existing = reactions.find((r) => r.emoji === emoji);
    let next: Reaction[];
    if (existing?.mine) {
      next = reactions
        .map((r) => (r.emoji === emoji ? { ...r, count: r.count - 1, mine: false } : r))
        .filter((r) => r.count > 0);
    } else if (existing) {
      next = reactions.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1, mine: true } : r));
      setFresh(emoji);
    } else {
      next = [...reactions, { emoji, count: 1, mine: true }];
      setFresh(emoji);
    }
    setReactions(next);
    if (demo) return;
    try {
      setReactions(await toggleReaction(commentId, emoji));
    } catch {
      setReactions(before);
    }
  }

  return (
    <div className={styles.reactions} ref={wrap}>
      {reactions.map((r) => (
        <button
          key={r.emoji}
          type="button"
          className={styles.chip}
          data-mine={r.mine || undefined}
          data-fresh={fresh === r.emoji || undefined}
          onAnimationEnd={() => setFresh(null)}
          aria-pressed={r.mine}
          aria-label={`${r.emoji} ${r.count}${r.mine ? ", including you" : ""}`}
          onClick={() => react(r.emoji)}
        >
          <span className={styles.chipEmoji} aria-hidden>
            {r.emoji}
          </span>
          <span aria-hidden>{r.count}</span>
        </button>
      ))}
      <button
        type="button"
        className={styles.addReaction}
        aria-label="Add a reaction"
        aria-expanded={open}
        aria-controls={paletteId}
        onClick={() => setOpen((o) => !o)}
      >
        <SmilePlus aria-hidden />
      </button>
      {open && (
        <div ref={palette} className={styles.palette} id={paletteId} role="menu" aria-label="Reactions">
          {REACTIONS.map((emoji, i) => (
            <button
              key={emoji}
              type="button"
              role="menuitem"
              className={styles.paletteItem}
              style={{ "--i": i } as React.CSSProperties}
              onClick={() => react(emoji)}
              aria-label={`React with ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ spoilers */

const REVEALED_KEY = "ax-revealed-spoilers";

function revealedSet(): Set<string> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(REVEALED_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

/**
 * Words written past your page, blurred. "Show it anyway" asks once more, then
 * stays shown for this visit. `id` keys what's been revealed ("post-3").
 */
export function SpoilerVeil({
  id,
  spoiler,
  page,
  viewerPage,
  children,
  compact = false,
}: {
  id: string;
  spoiler: boolean;
  page: number | null | undefined;
  viewerPage: number | null | undefined;
  children: ReactNode;
  compact?: boolean;
}) {
  const [revealed, setRevealed] = useState(false);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (spoiler && revealedSet().has(id)) setRevealed(true);
  }, [id, spoiler]);

  if (!spoiler || revealed) return <>{children}</>;

  function reveal() {
    const set = revealedSet();
    set.add(id);
    try {
      sessionStorage.setItem(REVEALED_KEY, JSON.stringify([...set]));
    } catch {
      /* private mode: reveal for now only */
    }
    setRevealed(true);
  }

  return (
    <div className={cx(styles.veil, compact && styles.veilCompact)}>
      <div className={styles.veiled} aria-hidden inert>
        {children}
      </div>
      <div className={styles.veilNote} role="group" aria-label="Spoiler">
        <EyeOff aria-hidden />
        <p>
          <strong>Up to page {page}.</strong>{" "}
          {viewerPage ? `You're on page ${viewerPage}.` : "You haven't marked your page yet."}
        </p>
        {asking ? (
          <span className={styles.veilAsk}>
            <span>It goes past where you are. Read it anyway?</span>
            <button type="button" className={styles.veilYes} onClick={reveal} autoFocus>
              Yes, show me
            </button>
            <button type="button" className={styles.veilNo} onClick={() => setAsking(false)}>
              Not yet
            </button>
          </span>
        ) : (
          <button type="button" className={styles.veilShow} onClick={() => setAsking(true)}>
            Show it anyway
          </button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ reports */

const KIND_LABEL = { club: "this club", post: "this discussion", comment: "this reply" };

export function ReportButton({
  kind,
  target,
  className,
  label = false,
}: {
  kind: "club" | "post" | "comment";
  target: number;
  className?: string;
  label?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className={cx(styles.report, className)}
        onClick={() => setOpen(true)}
        aria-label={`Report ${KIND_LABEL[kind]}`}
        title={label ? undefined : "Report"}
      >
        <Flag aria-hidden />
        {label && <span>Report</span>}
      </button>
      <ReportDialog open={open} kind={kind} target={target} onClose={() => setOpen(false)} />
    </>
  );
}

function ReportDialog({
  open,
  kind,
  target,
  onClose,
}: {
  open: boolean;
  kind: "club" | "post" | "comment";
  target: number;
  onClose: () => void;
}) {
  const id = useId();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [phase, setPhase] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const { close, dialogProps } = useModalDialog({
    open,
    canClose: phase !== "sending",
    onOpen: () => {
      setReason(null);
      setDetails("");
      setPhase("idle");
      setError(null);
    },
  });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!reason) {
      setError("Pick what's wrong first.");
      return;
    }
    setPhase("sending");
    setError(null);
    try {
      await report(kind, target, reason, details.trim());
      setPhase("sent");
    } catch (err) {
      setPhase("idle");
      setError(err instanceof Error ? err.message : "Couldn't send the report.");
    }
  }

  return (
    <dialog {...dialogProps} className={form.dialog} aria-labelledby={`${id}-t`} onClose={onClose}>
      <div className={form.panel}>
        <header className={form.head}>
          <h2 id={`${id}-t`} className={form.title}>
            {phase === "sent" ? "Thank you" : `Report ${KIND_LABEL[kind]}`}
          </h2>
          <button type="button" className={form.close} onClick={close} aria-label="Close">
            <X aria-hidden />
          </button>
        </header>
        {phase === "sent" ? (
          <div className={form.form}>
            <p className={styles.reportThanks}>
              <Check aria-hidden />
              We&apos;ve filed your report. Nobody else can see that you sent it.
            </p>
            <div className={form.actions}>
              <button type="button" className={form.primary} onClick={close}>
                <span>Done</span>
              </button>
            </div>
          </div>
        ) : (
          <form className={form.form} onSubmit={onSubmit} noValidate>
            <fieldset className={styles.reasons}>
              <legend className={form.label}>What&apos;s wrong with it?</legend>
              {REPORT_REASONS.map((r) => (
                <label key={r.value} className={styles.reason} data-on={reason === r.value || undefined}>
                  <input
                    type="radio"
                    name={`${id}-reason`}
                    value={r.value}
                    checked={reason === r.value}
                    onChange={() => {
                      setReason(r.value);
                      setError(null);
                    }}
                  />
                  <span>{r.label}</span>
                </label>
              ))}
            </fieldset>
            <div className={form.field}>
              <label htmlFor={`${id}-d`} className={form.label}>
                Anything we should know? <span className={form.optional}>optional</span>
              </label>
              <div className={form.inputWrap}>
                <textarea
                  id={`${id}-d`}
                  className={form.input}
                  rows={3}
                  maxLength={1000}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                />
              </div>
            </div>
            {error && (
              <p className={form.alert} role="alert">
                {error}
              </p>
            )}
            <div className={form.actions}>
              <button type="button" className={form.secondary} onClick={close} disabled={phase === "sending"}>
                Cancel
              </button>
              <button type="submit" className={form.primary} disabled={phase === "sending"}>
                <span>{phase === "sending" ? "Sending" : "Send report"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
}
