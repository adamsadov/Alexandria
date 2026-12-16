"use client";

/**
 * The achievement showcase: three medals a reader picked, stood on plinths
 * (the first in the middle, a step higher), then the rest of the collection.
 *
 *   MedalShowcase       the plinths, and "every medal" folded underneath
 *   ChooseMedalsDialog  pick up to three earned medals, in order
 *
 * Sample data until the achievements backend lands (#63): the picks only
 * live in the page's state for now.
 */
import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowRight,
  BookCheck,
  BookOpen,
  Check,
  ChevronDown,
  Crown,
  Feather,
  Flame,
  Library,
  Moon,
  PenLine,
  Plus,
  Sparkles,
  Star,
  Users,
  X,
} from "lucide-react";
import { useModalDialog } from "@/components/ui/useModalDialog";
import { SHOWCASE_SLOTS, type Medal } from "@/lib/profile";
import dialog from "./ProfileDialog.module.css";
import page from "./ProfilePage.module.css";
import styles from "./Showcase.module.css";

const ICONS: Record<Medal["icon"], React.ComponentType<{ "aria-hidden"?: boolean }>> = {
  "first-book": BookCheck,
  "ten-books": Library,
  reviewer: Star,
  journal: Feather,
  club: Users,
  streak: Flame,
  genres: BookOpen,
  century: Library,
  founder: Crown,
  night: Moon,
};

function MedalFace({ medal, size = "md" }: { medal: Medal; size?: "md" | "lg" }) {
  const Icon = ICONS[medal.icon];
  return (
    <span className={`${page.medalDisc} ${styles.disc}`} data-size={size} aria-hidden>
      <Icon aria-hidden />
    </span>
  );
}

/** Plinth order on the page: the first pick stands in the middle */
const PLINTHS = [1, 0, 2];

export function MedalShowcase({
  medals,
  picks,
  isYou,
  onChoose,
}: {
  medals: Medal[];
  picks: string[];
  isYou: boolean;
  onChoose: () => void;
}) {
  const [all, setAll] = useState(false);
  const chosen = picks.map((id) => medals.find((m) => m.id === id && m.earned)).filter(Boolean) as Medal[];
  const earned = medals.filter((m) => m.earned).length;

  return (
    <div className={styles.showcase}>
      <ol className={styles.plinths} aria-label="Showcase">
        {PLINTHS.map((slot, n) => {
          const medal = chosen[slot];
          return (
            <li
              key={slot}
              className={styles.plinth}
              data-slot={slot + 1}
              style={{ "--n": n } as React.CSSProperties}
              value={slot + 1}
            >
              {medal ? (
                <div className={`${page.medal} ${styles.standing}`} data-tier={medal.tier} data-earned tabIndex={0}>
                  <MedalFace medal={medal} size={slot === 0 ? "lg" : "md"} />
                  <span className={page.medalName}>{medal.name}</span>
                  <span className={page.medalHint}>{medal.hint}</span>
                </div>
              ) : isYou ? (
                <button type="button" className={styles.emptyMount} onClick={onChoose} aria-label="Choose a medal for this spot">
                  <Plus aria-hidden />
                </button>
              ) : (
                <span className={styles.emptyMount} data-quiet aria-hidden />
              )}
              <span className={styles.stone} aria-hidden />
            </li>
          );
        })}
      </ol>

      <div className={styles.foot}>
        <button
          type="button"
          className={styles.toggle}
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
        >
          <span>
            {earned} of {medals.length} earned
          </span>
          <ChevronDown aria-hidden data-open={all || undefined} />
        </button>
        {isYou && (
          <button data-action="edit" type="button" className={styles.choose} onClick={onChoose}>
            <Sparkles aria-hidden />
            Choose medals
          </button>
        )}
      </div>

      <div className={styles.drawer} data-open={all || undefined}>
        <div>
          <ul className={`${page.medals} ${styles.collection}`}>
            {medals.map((medal, i) => (
              <li key={medal.id} style={{ "--i": i } as React.CSSProperties}>
                <div
                  className={page.medal}
                  data-tier={medal.tier}
                  data-earned={medal.earned || undefined}
                  tabIndex={all ? 0 : -1}
                >
                  <MedalFace medal={medal} />
                  <span className={page.medalName}>{medal.name}</span>
                  <span className={page.medalHint}>{medal.earned ? "Earned" : medal.hint}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className={page.preview}>
        <PenLine aria-hidden />
        A preview: medals start counting soon.
      </p>
    </div>
  );
}

export function ChooseMedalsDialog({
  open,
  medals,
  picks,
  onClose,
  onSaved,
}: {
  open: boolean;
  medals: Medal[];
  picks: string[];
  onClose: () => void;
  onSaved: (picks: string[]) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string[]>(picks);
  const [full, setFull] = useState(0);
  const counter = useRef<HTMLParagraphElement>(null);
  const { close, finish, dialogProps } = useModalDialog({
    open,
    onOpen: () => {
      setDraft(picks.filter((p) => medals.some((m) => m.id === p && m.earned)));
      setFull(0);
    },
  });

  // three already in: nudge the counter so it's clear why nothing happened
  useEffect(() => {
    if (!full || !counter.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    counter.current.animate(
      [{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(5px)" }, { transform: "translateX(0)" }],
      { duration: 340, easing: "cubic-bezier(0.36, 0.07, 0.19, 0.97)" }
    );
  }, [full]);

  function toggle(medal: Medal) {
    setDraft((d) => {
      if (d.includes(medal.id)) return d.filter((x) => x !== medal.id);
      if (d.length >= SHOWCASE_SLOTS) {
        setFull((n) => n + 1);
        return d;
      }
      return [...d, medal.id];
    });
  }

  const earned = medals.filter((m) => m.earned);
  const locked = medals.filter((m) => !m.earned);

  return (
    <dialog {...dialogProps} className={`${dialog.dialog} ${styles.dialog}`} aria-labelledby={`${id}-title`} onClose={onClose}>
      <div className={dialog.panel}>
        <header className={dialog.head}>
          <h2 id={`${id}-title`} className={dialog.title}>
            Your showcase
          </h2>
          <button type="button" className={dialog.close} onClick={close} aria-label="Close">
            <X aria-hidden />
          </button>
        </header>

        <form
          className={dialog.form}
          onSubmit={(e) => {
            e.preventDefault();
            onSaved(draft);
            finish();
          }}
        >
          <p ref={counter} className={styles.counter} data-full={draft.length === SHOWCASE_SLOTS || undefined} aria-live="polite">
            {draft.length === SHOWCASE_SLOTS && full > 0
              ? "Three is the most it holds. Take one out first."
              : `Pick up to three to stand on the plinths: ${draft.length} of ${SHOWCASE_SLOTS} chosen.`}
          </p>

          <ul className={styles.choices}>
            {earned.map((medal, i) => {
              const at = draft.indexOf(medal.id);
              return (
                <li key={medal.id} style={{ "--i": i } as React.CSSProperties}>
                  <button
                    type="button"
                    className={`${page.medal} ${styles.choice}`}
                    data-tier={medal.tier}
                    data-earned
                    data-picked={at >= 0 || undefined}
                    aria-pressed={at >= 0}
                    onClick={() => toggle(medal)}
                  >
                    <MedalFace medal={medal} />
                    <span className={page.medalName}>{medal.name}</span>
                    <span className={page.medalHint}>{medal.hint}</span>
                    {at >= 0 && (
                      <span key={at} className={styles.order} aria-label={`spot ${at + 1}`}>
                        {at + 1}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          {locked.length > 0 && (
            <>
              <p className={dialog.label}>Still to earn</p>
              <ul className={`${styles.choices} ${styles.locked}`}>
                {locked.map((medal) => (
                  <li key={medal.id}>
                    <div className={page.medal} data-tier={medal.tier}>
                      <MedalFace medal={medal} />
                      <span className={page.medalName}>{medal.name}</span>
                      <span className={page.medalHint}>{medal.hint}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}

          <div className={dialog.actions}>
            <button type="button" className={dialog.secondary} onClick={close}>
              Cancel
            </button>
            <button type="submit" className={dialog.primary}>
              <span>Set the showcase</span>
              <span className={dialog.primaryIcon} aria-hidden>
                {draft.length ? <Check /> : <ArrowRight />}
              </span>
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
