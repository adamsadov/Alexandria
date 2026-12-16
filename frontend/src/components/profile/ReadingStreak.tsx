"use client";

/**
 * The reading streak, as a lantern kept lit.
 *
 *   - The candle in the lantern burns brighter with the streak (a week, a
 *     month, a hundred days), and flickers; tap the lantern and it swings
 *     and the flame jumps up, throwing a few sparks out of the cap.
 *   - The last four weeks are four shelves: a book for every day you read,
 *     shelved one after another, oldest first. A missed day is a gap the next
 *     book leans into. Today's place waits, outlined, until you've read.
 *   - Under them, how far it is to the next milestone.
 *
 * The lantern and books are drawn here, in SVG and CSS. Sample data until
 * the streaks backend lands (#68).
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { STREAK_MILESTONES, type Streak } from "@/lib/profile";
import { CountUp } from "./ProfileSections";
import styles from "./ReadingStreak.module.css";

const DAYS = 28;
const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Leather bindings for the books on the shelves */
const BINDINGS = ["#6e2a2a", "#2f4a3a", "#2b3a55", "#7a5a2a", "#4b2e4f", "#5a3d2b", "#3d4b2a"];

/** A small stable hash, so each day keeps the same book between visits */
function hash(text: string) {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h;
}

/** How bright the lantern burns: a glimmer at first, a beacon at a hundred days */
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
    const list = Array.from({ length: DAYS }, (_, i) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (DAYS - 1 - i));
      const iso = isoDay(d);
      const h = hash(iso);
      return {
        iso,
        weekday: d.getDay(),
        read: i === DAYS - 1 ? streak.today : read.has(iso),
        today: i === DAYS - 1,
        label: d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }),
        binding: BINDINGS[h % BINDINGS.length],
        height: 72 + (h % 6) * 5, // % of the shelf
        width: 30 + ((h >> 3) % 4) * 4, // % of the slot
        lean: false,
      };
    });
    // a book with an empty place on its left (on the same shelf) leans into it
    list.forEach((d, i) => {
      d.lean = d.read && i % 7 !== 0 && !list[i - 1].read && !list[i - 1].today;
    });
    return list;
  }, [streak.days, streak.today]);

  const next = STREAK_MILESTONES.find((m) => m.days > streak.current);
  const prev = [...STREAK_MILESTONES].reverse().find((m) => m.days <= streak.current);
  const from = prev?.days ?? 0;
  const toGo = next ? next.days - streak.current : 0;
  const pct = next ? ((streak.current - from) / (next.days - from)) * 100 : 100;

  const status = !lit
    ? isYou
      ? "The lantern is out. Read a page to light it."
      : `${name}'s lantern is out for now.`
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
          className={styles.lanternButton}
          onClick={() => setFlare((n) => n + 1)}
          aria-label={lit ? "Turn up the lantern" : "The lantern is out"}
          disabled={!lit}
        >
          <Lantern lit={lit} flare={flare} />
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
              title={`${d.label}${d.read ? ": read" : ""}`}
            >
              {(d.read || d.today) && (
                <span
                  className={styles.book}
                  data-lean={d.lean || undefined}
                  style={
                    {
                      "--i": i,
                      "--binding": d.binding,
                      "--h": `${d.height}%`,
                      "--w": `${d.width}%`,
                    } as React.CSSProperties
                  }
                  aria-hidden
                />
              )}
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

/**
 * An old hanging lantern: a ring, a peaked cap with a vent, a frame of four
 * panes around a candle, and a base. The candle's flame and the glow in the
 * glass scale with the streak's level (set on the wrapper).
 */
function Lantern({ lit, flare }: { lit: boolean; flare: number }) {
  const sparks = useRef<HTMLSpanElement>(null);
  const glassId = `glass-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  // a few sparks fly out of the cap when the lantern is turned up
  useEffect(() => {
    if (!flare || !sparks.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const host = sparks.current;
    for (let i = 0; i < 7; i++) {
      const spark = document.createElement("i");
      const dx = (Math.random() - 0.5) * 50;
      const dy = -30 - Math.random() * 40;
      host.appendChild(spark);
      spark
        .animate(
          [
            { transform: "translate(0, 0) scale(1)", opacity: 1 },
            { transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0 },
          ],
          { duration: 700 + Math.random() * 500, easing: "cubic-bezier(0.16, 1, 0.3, 1)", delay: 120 + i * 30 }
        )
        .finished.then(() => spark.remove(), () => spark.remove());
    }
  }, [flare]);

  return (
    <span className={styles.lantern} data-lit={lit || undefined}>
      <span className={styles.halo} aria-hidden />
      <span ref={sparks} className={styles.sparks} aria-hidden />
      <span key={flare} className={styles.swing} data-flare={flare > 0 || undefined} aria-hidden>
        <svg viewBox="0 0 80 124" className={styles.body}>
          <defs>
            <radialGradient id={glassId} cx="50%" cy="66%" r="70%">
              <stop offset="0" className={styles.stopHot} />
              <stop offset="0.45" className={styles.stopFire} />
              <stop offset="1" className={styles.stopEdge} />
            </radialGradient>
          </defs>

          {/* the ring it hangs from */}
          <circle cx="40" cy="7" r="5" className={styles.ring} />

          {/* the glass, dark until lit, and the light inside it */}
          <path d="M23 35 H57 L59 89 H21 Z" className={styles.glassBack} />
          <path d="M23 35 H57 L59 89 H21 Z" className={styles.glassLight} fill={`url(#${glassId})`} />

          {/* the candle and its flame */}
          <rect x="35.5" y="72" width="9" height="17" rx="1.2" className={styles.candle} />
          <path d="M35.5 74 C37 74 37.5 77 38.6 77 C39.6 77 39.6 74 41 74 C42.4 74 43 76 44.5 75.6" className={styles.drip} />
          <line x1="40" y1="72" x2="40" y2="69.5" className={styles.wick} />
          <g transform="translate(40 71)">
            <g className={styles.flame}>
              <path className={styles.flameOuter} d="M0 0 C-6 -3.5 -5.5 -12 0 -22 C5.5 -12 6 -3.5 0 0 Z" />
              <path className={styles.flameInner} d="M0 -1 C-3 -3 -2.6 -7.5 0 -13 C2.6 -7.5 3 -3 0 -1 Z" />
            </g>
          </g>

          {/* the frame: corner posts, the two nearer posts, a guard wire */}
          <path d="M23 35 L21 89 M57 35 L59 89" className={styles.post} />
          <path d="M31.5 35 L30.5 89 M48.5 35 L49.5 89" className={styles.postThin} />
          <path d="M22.2 56 H57.8" className={styles.postThin} />

          {/* the cap: a peaked roof, a knob, and a vent band */}
          <path d="M40 14 L59 30 H21 Z" className={styles.metal} />
          <rect x="36.5" y="11" width="7" height="4.5" rx="1.5" className={styles.metal} />
          <path d="M30 24 h4 M46 24 h4 M38 21 h4" className={styles.vent} />
          <rect x="18.5" y="29.5" width="43" height="6" rx="2" className={styles.metal} />
          <path d="M21 31.4 H59" className={styles.shine} />

          {/* the base */}
          <path d="M18.5 88.5 H61.5 L57.5 98.5 H22.5 Z" className={styles.metal} />
          <path d="M21 90.4 H59" className={styles.shine} />
          <rect x="25" y="98" width="30" height="5" rx="2" className={styles.iron} />
        </svg>
      </span>
    </span>
  );
}
