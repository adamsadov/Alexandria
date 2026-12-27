/**
 * What's on a shelf with no books: one of three scenes, all at the back of
 * the compartment, behind the shade of the shelf above.
 *
 *   corner   an old web in the back corner, a few threads gone
 *   drape    a sheet web slung from the ceiling to the right-hand wall
 *   dust     pale shapes on the wall where books stood, drifts, motes in the light
 *
 * Shelves take turns by their place in the case, so neighbours never match
 * and a shelf keeps its scene. The webs are drawn from numbers (not random),
 * so the server and the browser draw the same one.
 */
import styles from "./EmptyNook.module.css";

export type EmptyScene = "corner" | "drape" | "dust";

const SCENES: EmptyScene[] = ["corner", "drape", "dust"];

const LINES: Record<EmptyScene, string> = {
  corner: "Kinda dusty in here...",
  drape: "Nobody's reached up here in a while",
  dust: "You can still see where the books stood",
};

export function sceneFor(index: number): EmptyScene {
  return SCENES[index % SCENES.length];
}

/** The empty compartment; `children` takes the place of its line */
export function EmptyNook({ scene, children }: { scene: EmptyScene; children?: React.ReactNode }) {
  return (
    <div className={styles.nook} data-scene={scene}>
      {/* the side walls and ceiling running to the back, which the webs are tied to */}
      <span className={styles.recess} aria-hidden />
      {scene === "corner" && <Web className={styles.corner} box="0 0 170 130" {...CORNER} />}
      {scene === "drape" && <Web className={styles.drape} box="0 0 260 130" {...DRAPE} />}
      {scene === "dust" && <Dust />}
      {children ?? <p className={styles.line}>{LINES[scene]}</p>}
    </div>
  );
}

type Point = [number, number];
type Threads = { frame: string[]; silk: string[] };

const at = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;
const between = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** A thread from a to b, its middle pulled toward `to` by `pull` */
function sag(a: Point, b: Point, to: Point, pull: number) {
  const mid = between(a, b, 0.5);
  return `M ${at(a)} Q ${at(between(mid, to, pull))} ${at(b)}`;
}

/**
 * The corner web: spokes of uneven length from the corner, and rings that sag
 * back toward it. Some ring threads have broken, as they do.
 */
const CORNER: Threads = (() => {
  const corner: Point = [0, 0];
  const spokes: [angle: number, length: number][] = [
    [0, 158],
    [13, 132],
    [29, 118],
    [46, 124],
    [62, 104],
    [77, 112],
    [90, 122],
  ];
  const tip = (i: number, t: number): Point => {
    const [angle, length] = spokes[i];
    const rad = (angle * Math.PI) / 180;
    return [Math.cos(rad) * length * t, Math.sin(rad) * length * t];
  };
  const broken = new Set(["5-1", "6-3", "6-4", "4-5", "2-0"]);
  const silk: string[] = [];
  [0.16, 0.28, 0.41, 0.54, 0.68, 0.81, 0.93].forEach((t, ring) => {
    for (let i = 0; i < spokes.length - 1; i++) {
      if (broken.has(`${ring}-${i}`)) continue;
      // a little uneven from spoke to spoke
      const a = tip(i, t + ((i * 7 + ring * 3) % 5) * 0.006);
      const b = tip(i + 1, t + (((i + 1) * 7 + ring * 3) % 5) * 0.006);
      silk.push(sag(a, b, corner, 0.13));
    }
  });
  return { frame: spokes.map((_, i) => `M 0 0 L ${at(tip(i, 1))}`), silk };
})();

/**
 * The sheet web: long threads from the ceiling to the right-hand wall, each
 * hanging lower than the last, with short ties between them.
 */
const DRAPE: Threads = (() => {
  const W = 260;
  const corner: Point = [W, 0];
  const threads: { from: Point; to: Point; low: Point }[] = [
    { from: [8, 0], to: [W, 122], low: [150, 74] },
    { from: [52, 0], to: [W, 98], low: [172, 54] },
    { from: [98, 0], to: [W, 74], low: [194, 38] },
    { from: [142, 0], to: [W, 52], low: [214, 25] },
    { from: [184, 0], to: [W, 32], low: [232, 14] },
    { from: [220, 0], to: [W, 15], low: [246, 6] },
  ];
  const on = (i: number, t: number): Point => {
    const { from, to, low } = threads[i];
    return between(between(from, low, t), between(low, to, t), t);
  };
  const silk: string[] = [];
  threads.slice(0, -1).forEach((_, i) => {
    [0.14, 0.27, 0.39, 0.5, 0.62, 0.74, 0.87].forEach((t, j) => {
      if ((i * 5 + j * 3) % 11 === 4) return; // a gap here and there
      silk.push(sag(on(i, t), on(i + 1, t + ((j % 3) - 1) * 0.02), corner, 0.03));
    });
  });
  return {
    frame: threads.map(({ from, to, low }) => `M ${at(from)} Q ${at(low)} ${at(to)}`),
    silk,
  };
})();

/** The threads twice: once as the shadow they throw on the back wall, once as silk */
function Web({ className, box, frame, silk }: { className: string; box: string } & Threads) {
  const threads = (
    <>
      {silk.map((d, i) => (
        <path key={`s${i}`} pathLength={1} className={styles.silk} d={d} style={{ "--d": i } as React.CSSProperties} />
      ))}
      {frame.map((d, i) => (
        <path
          key={`f${i}`}
          pathLength={1}
          className={styles.frame}
          d={d}
          style={{ "--d": i * 2 } as React.CSSProperties}
        />
      ))}
    </>
  );
  return (
    <svg className={`${styles.web} ${className}`} viewBox={box} aria-hidden>
      <g className={styles.shadow}>{threads}</g>
      <g className={styles.threads}>{threads}</g>
    </svg>
  );
}

/** Where the books stood: how far along, how wide, how tall, and which way one leaned */
const GHOSTS = [
  { x: 0, w: 34, h: 96, lean: 0 },
  { x: 37, w: 24, h: 84, lean: 0 },
  { x: 64, w: 40, h: 106, lean: 0 },
  { x: 107, w: 28, h: 90, lean: 0 },
  { x: 146, w: 30, h: 94, lean: 9 },
];

/** x and y in %, size in px, seconds to drift */
const MOTES = [
  [58, 30, 2, 11],
  [66, 54, 3, 14],
  [72, 22, 2, 9],
  [77, 66, 2, 13],
  [83, 40, 3, 16],
  [88, 60, 2, 10],
  [63, 74, 2, 12],
  [92, 28, 2, 15],
];

function Dust() {
  return (
    <span className={styles.dust} aria-hidden>
      <span className={styles.beam} />
      <span className={styles.ghosts}>
        {GHOSTS.map((g) => (
          <i
            key={g.x}
            style={{ left: g.x, width: g.w, height: g.h, transform: g.lean ? `rotate(${g.lean}deg)` : undefined }}
          />
        ))}
      </span>
      <span className={styles.drift} />
      {MOTES.map(([x, y, size, seconds], i) => (
        <i
          key={i}
          className={styles.mote}
          style={{
            left: `${x}%`,
            top: `${y}%`,
            width: size,
            height: size,
            animationDuration: `${seconds}s`,
            animationDelay: `${-i * 1.7}s`,
          }}
        />
      ))}
    </span>
  );
}
