"use client";

/**
 * The reading streak, as an oil lamp kept lit.
 *
 *   - The flame grows with the streak (a week, a month, a hundred days), and
 *     flickers; tap the lamp and it flares and throws a few sparks.
 *   - The last four weeks are a row of little lamps that light one after
 *     another, oldest first. Today's waits, unlit, until you've read.
 *   - Under them, how far it is to the next milestone.
 *
 * Sample data until the streaks backend lands (#68).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { STREAK_MILESTONES, type Streak } from "@/lib/profile";
import { CountUp } from "./ProfileSections";
import styles from "./ReadingStreak.module.css";

const DAYS = 28;
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** How big the flame burns: a candle at first, a beacon at a hundred days */
function tier(days: number) {
  if (days >= 100) return 4;
  if (days >= 30) return 3;
  if (days >= 7) return 2;
  if (days >= 1) return 1;
  return 0;
}

export function ReadingStreak({ streak, isYou, name }: { streak: Streak; isYou: boolean; name: string }) {
  const [flare, setFlare] = useState(0);
  const lit = streak.current > 0;
  const level = tier(streak.current);

  // The last 28 days, oldest first, ending today
  const days = useMemo(() => {
    const read = new Set(streak.days);
    const today = new Date();
    return Array.from({ length: DAYS }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (DAYS - 1 - i));
      const iso = isoDay(d);
      return {
        iso,
        weekday: d.getDay(),
        read: i === DAYS - 1 ? streak.today : read.has(iso),
        today: i === DAYS - 1,
        label: d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }),
      };
    });
  }, [streak.days, streak.today]);

  const next = STREAK_MILESTONES.find((m) => m.days > streak.current);
  const prev = [...STREAK_MILESTONES].reverse().find((m) => m.days <= streak.current);
  const from = prev?.days ?? 0;
  const toGo = next ? next.days - streak.current : 0;
  const pct = next ? ((streak.current - from) / (next.days - from)) * 100 : 100;

  const status = !lit
    ? isYou
      ? "The lamp is out. Read a page to light it."
      : `${name}'s lamp is out for now.`
    : streak.today
      ? isYou
        ? "Lit today. See you tomorrow."
        : "Lit today."
      : isYou
        ? "Read a page today to keep it burning."
        : "Last lit yesterday.";

  return (
    <div className={styles.streak} data-level={level}>
      <div className={styles.top}>
        <button
          type="button"
          className={styles.lampButton}
          onClick={() => setFlare((n) => n + 1)}
          aria-label={lit ? "Stoke the lamp" : "The lamp is out"}
          disabled={!lit}
        >
          <Lamp lit={lit} flare={flare} />
        </button>

        <div className={styles.count}>
          <p className={styles.number}>
            <CountUp value={streak.current} />
            <span className={styles.unit}>{streak.current === 1 ? "day" : "days"}</span>
          </p>
          <p className={styles.best}>
            {streak.longest > streak.current ? (
              <>
                Best: <strong>{streak.longest} days</strong>
              </>
            ) : (
              lit && <strong>Your longest yet</strong>
            )}
          </p>
        </div>
      </div>

      <p className={styles.status} data-waiting={(lit && !streak.today && isYou) || undefined}>
        {status}
      </p>

      <div className={styles.calendar}>
        <div className={styles.weekdays} aria-hidden>
          {days.slice(0, 7).map((d) => (
            <span key={d.iso}>{WEEKDAYS[d.weekday]}</span>
          ))}
        </div>
        <ol className={styles.days} aria-label="The last four weeks">
          {days.map((d, i) => (
            <li
              key={d.iso}
              className={styles.day}
              data-read={d.read || undefined}
              data-today={d.today || undefined}
              style={{ "--i": i } as React.CSSProperties}
              title={`${d.label}${d.read ? ": read" : ""}`}
            >
              <span className={styles.sr}>
                {d.label}: {d.read ? "read" : d.today ? "not yet" : "no reading"}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {next ? (
        <div className={styles.milestone}>
          <div className={styles.milestoneHead}>
            <span>
              Next: <strong>{next.name}</strong>
            </span>
            <span>
              {toGo} {toGo === 1 ? "day" : "days"} to go
            </span>
          </div>
          <span
            className={styles.track}
            role="progressbar"
            aria-label={`Towards ${next.name.toLowerCase()} of reading`}
            aria-valuemin={from}
            aria-valuemax={next.days}
            aria-valuenow={streak.current}
          >
            <span className={styles.fill} style={{ "--pct": `${pct}%` } as React.CSSProperties} />
          </span>
          <div className={styles.marks} aria-hidden>
            <span>{from}</span>
            <span>{next.days}</span>
          </div>
        </div>
      ) : (
        <p className={styles.milestoneHead}>
          <strong>A year without a dark night.</strong>
        </p>
      )}
    </div>
  );
}

/** A clay oil lamp; the flame and its glow scale with the streak's level (set on the wrapper) */
function Lamp({ lit, flare }: { lit: boolean; flare: number }) {
  const sparks = useRef<HTMLSpanElement>(null);

  // a few sparks fly up when the lamp is stoked
  useEffect(() => {
    if (!flare || !sparks.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const host = sparks.current;
    for (let i = 0; i < 7; i++) {
      const spark = document.createElement("i");
      const dx = (Math.random() - 0.5) * 60;
      const dy = -40 - Math.random() * 46;
      host.appendChild(spark);
      spark
        .animate(
          [
            { transform: "translate(0, 0) scale(1)", opacity: 1 },
            { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0 },
          ],
          { duration: 700 + Math.random() * 500, easing: "cubic-bezier(0.16, 1, 0.3, 1)", delay: i * 25 }
        )
        .finished.then(() => spark.remove(), () => spark.remove());
    }
  }, [flare]);

  return (
    <span className={styles.lamp} data-lit={lit || undefined}>
      <span className={styles.glow} aria-hidden />
      <span key={flare} className={styles.flameWrap} data-flare={flare > 0 || undefined} aria-hidden>
        <svg viewBox="-12 -34 24 36" className={styles.flame}>
          <path className={styles.flameOuter} d="M0 0 C-9 -5 -8 -17 0 -32 C8 -17 9 -5 0 0 Z" />
          <path className={styles.flameInner} d="M0 -1 C-4.5 -4 -4 -11 0 -19 C4 -11 4.5 -4 0 -1 Z" />
        </svg>
      </span>
      <span ref={sparks} className={styles.sparks} aria-hidden />
      <svg viewBox="0 0 120 64" className={styles.body} aria-hidden>
        {/* handle */}
        <path d="M22 34 C8 32 6 18 18 16" className={styles.handle} />
        {/* body and nozzle */}
        <path
          className={styles.clay}
          d="M20 38 C20 24 40 18 60 18 C76 18 88 22 96 27 L110 25 C116 25 117 32 111 33 L97 36 C90 44 76 48 60 48 C38 48 20 46 20 38 Z"
        />
        {/* the filling hole and a band of decoration */}
        <ellipse cx="56" cy="24" rx="9" ry="3.2" className={styles.hole} />
        <path d="M30 36 C44 40 76 40 90 34" className={styles.band} />
        {/* foot */}
        <ellipse cx="58" cy="52" rx="20" ry="3" className={styles.foot} />
      </svg>
    </span>
  );
}
