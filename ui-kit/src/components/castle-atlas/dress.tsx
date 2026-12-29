import * as React from "react";
import { roughWidth } from "./shared";
import type { AtlasBookPaint } from "./types";

/**
 * the dress of the atlas (the owner's word of 24.12.2026, .local/game-design.md "Атлас-книга"): what makes it an old book of a fantasy world and not a panel. the desk it lies on, lit
 * by a candle by day and by the moon by night, with motes of dust in the light; the cover of the shut book, tooled in gold with a star rose, a crescent and a gem in its title, its spine
 * banded, its corners of brass and a strap with a brass clasp over its edge; the inside of the cover in marbled paper; round the open book its brass corners, the silk headbands at the
 * spine and the ribbon of the bookmark hanging out below; the icons of the tabs; on the pages the compass rose of the whole map, the glints on its water and the sparks over the beacons.
 * the pictures are markup in the paints of the book (palette.ts); what moves, moves by CSS on the compositor (castle-atlas.css).
 */

const f = (n: number): string => (Math.round(n * 100) / 100).toString();

/** a star of n points: outer radius r, inner ri */
const starPath = (cx: number, cy: number, r: number, ri: number, n: number, turn = 0): string => {
  let d = "";
  for (let i = 0; i < n * 2; i++) {
    const a = turn + (i * Math.PI) / n - Math.PI / 2,
      q = i % 2 ? ri : r;
    d += `${i ? "L" : "M"}${f(cx + q * Math.cos(a))} ${f(cy + q * Math.sin(a))}`;
  }
  return d + "Z";
};

/** a gilt line pressed into leather: a dark edge under it, a light one over it, the gold between */
function Tooled({ d, B, w = 1.6, fill = false }: { d: string; B: AtlasBookPaint; w?: number; fill?: boolean }) {
  const paint = (c: string) => (fill ? { fill: c, stroke: "none" } : { fill: "none", stroke: c, strokeWidth: w, strokeLinecap: "round" as const, strokeLinejoin: "round" as const });
  return (
    <g>
      <path d={d} transform="translate(0.8 1)" {...paint(B.leatherDark)} opacity={0.9} />
      <path d={d} transform="translate(-0.5 -0.6)" {...paint(B.leatherLight)} opacity={0.55} />
      <path d={d} {...paint(B.gilt)} />
    </g>
  );
}

/** a scroll of vine for a corner of a tooled frame, in a box of 44 by 44 with its corner at the origin, opening to the lower right */
const VINE =
  "M3 40C3 20 20 3 40 3" +
  "M11 40C11 25 25 11 40 11" +
  "M3 40c6 -2 9 -7 9 -13c0 -5 -4 -8 -8 -6c-3 2 -2 6 1 6" +
  "M40 3c-2 6 -7 9 -13 9c-5 0 -8 -4 -6 -8c2 -3 6 -2 6 1" +
  "M19 19c4 -1 7 1 7 4c0 3 -3 4 -5 2";

/**
 * the front of the shut book: leather tooled in gold. down its left edge the banded spine; a double frame round it with vines in its corners; in the middle a medallion with a star rose,
 * a crescent and stars, crowned by a gem; under it the title on a raised plaque; brass on the outer corners
 */
export function LidFront({ B, w, h, title, spine }: { B: AtlasBookPaint; w: number; h: number; title: string; spine: number }) {
  const gid = React.useId().replace(/:/g, "");
  const x0 = spine + 14,
    y0 = 14,
    x1 = w - 14,
    y1 = h - 14;
  const cx = (spine + w) / 2,
    rad = Math.max(30, Math.min(w - spine, h) * 0.17),
    cy = h * 0.42;
  // the plaque stays inside the inner frame, and the title inside the plaque
  const room = x1 - x0 - 56;
  const fs = Math.max(12, Math.min(rad * 0.62, room / (Math.max(1, roughWidth(title, 1)) + 2.2)));
  const plaqueW = Math.min(room, roughWidth(title, fs) + fs * 2.2),
    plaqueH = fs * 1.9,
    py = cy + rad + fs * 1.5;
  const plaque = (x: number, y: number, pw: number, ph: number) => {
    const n = ph * 0.28;
    return `M${f(x + n)} ${f(y)}H${f(x + pw - n)}L${f(x + pw)} ${f(y + n)}V${f(y + ph - n)}L${f(x + pw - n)} ${f(y + ph)}H${f(x + n)}L${f(x)} ${f(y + ph - n)}V${f(y + n)}Z`;
  };
  const bands = [0.12, 0.3, 0.5, 0.7, 0.88];
  return (
    <div data-part="lid-front">
      <div data-part="lid-sheen" />
      <svg data-part="lid-tooling" viewBox={`0 0 ${f(w)} ${f(h)}`} width={w} height={h} aria-hidden="true">
        <defs>
          <linearGradient id={`${gid}g`} x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0" stopColor={B.brassLight} />
            <stop offset="0.45" stopColor={B.gilt} />
            <stop offset="1" stopColor={B.brassDark} />
          </linearGradient>
          <linearGradient id={`${gid}b`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={B.leatherDark} />
            <stop offset="0.35" stopColor={B.leatherLight} />
            <stop offset="0.65" stopColor={B.leather} />
            <stop offset="1" stopColor={B.leatherDark} />
          </linearGradient>
          <radialGradient id={`${gid}m`} cx="0.5" cy="0.4" r="0.6">
            <stop offset="0" stopColor={B.leatherLight} stopOpacity="0.55" />
            <stop offset="1" stopColor={B.leatherDark} stopOpacity="0.5" />
          </radialGradient>
          <linearGradient id={`${gid}j`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={B.gemLight} />
            <stop offset="0.5" stopColor={B.gem} />
            <stop offset="1" stopColor={B.leatherDark} />
          </linearGradient>
        </defs>
        {/* the spine: its raised bands, each a cord under the leather, and the groove of the hinge */}
        <rect x={0} y={0} width={spine} height={h} fill={B.leatherDark} opacity={0.35} />
        {bands.map((b) => (
          <g key={b}>
            <rect x={1} y={h * b - 6} width={spine - 2} height={12} rx={4} fill={`url(#${gid}b)`} />
            <path d={`M2 ${f(h * b - 7.5)}H${f(spine - 2)}M2 ${f(h * b + 7.5)}H${f(spine - 2)}`} stroke={B.gilt} strokeWidth={0.9} opacity={0.8} />
          </g>
        ))}
        <path d={`M${f(spine + 1)} 0V${f(h)}`} stroke={B.leatherDark} strokeWidth={3} opacity={0.7} />
        <path d={`M${f(spine + 3)} 0V${f(h)}`} stroke={B.leatherLight} strokeWidth={1} opacity={0.4} />
        {/* the frames: a double rule, a row of tiny stars between the two frames, vines in the inner corners */}
        <Tooled B={B} w={2} d={`M${x0} ${y0}H${x1}V${y1}H${x0}Z`} />
        <Tooled B={B} w={0.9} d={`M${x0 + 5} ${y0 + 5}H${x1 - 5}V${y1 - 5}H${x0 + 5}Z`} />
        <Tooled B={B} w={1.2} d={`M${x0 + 20} ${y0 + 20}H${x1 - 20}V${y1 - 20}H${x0 + 20}Z`} />
        {Array.from({ length: Math.max(2, Math.floor((x1 - x0 - 40) / 26)) }, (_, i) => i).map((i, _, all) => {
          const x = x0 + 20 + ((i + 0.5) * (x1 - x0 - 40)) / all.length;
          return (
            <g key={`h${i}`}>
              <path d={starPath(x, y0 + 12.5, 3, 1.2, 4)} fill={B.gilt} />
              <path d={starPath(x, y1 - 12.5, 3, 1.2, 4)} fill={B.gilt} />
            </g>
          );
        })}
        {Array.from({ length: Math.max(2, Math.floor((y1 - y0 - 40) / 26)) }, (_, i) => i).map((i, _, all) => {
          const y = y0 + 20 + ((i + 0.5) * (y1 - y0 - 40)) / all.length;
          return (
            <g key={`v${i}`}>
              <path d={starPath(x0 + 12.5, y, 3, 1.2, 4)} fill={B.gilt} />
              <path d={starPath(x1 - 12.5, y, 3, 1.2, 4)} fill={B.gilt} />
            </g>
          );
        })}
        {(
          [
            [x0 + 22, y0 + 22, 1, 1],
            [x1 - 22, y0 + 22, -1, 1],
            [x0 + 22, y1 - 22, 1, -1],
            [x1 - 22, y1 - 22, -1, -1],
          ] as const
        ).map(([x, y, sx, sy]) => (
          <g key={`${x},${y}`} transform={`translate(${f(x)} ${f(y)}) scale(${sx} ${sy})`}>
            <Tooled B={B} w={1.3} d={VINE} />
            <path d={starPath(30, 30, 4, 1.6, 4)} fill={B.gilt} />
          </g>
        ))}
        {/* the medallion: a raised round with a star rose, a crescent and small stars */}
        <circle cx={cx} cy={cy} r={rad * 1.08} fill={`url(#${gid}m)`} />
        <Tooled B={B} w={2.2} d={`M${f(cx - rad)} ${f(cy)}a${f(rad)} ${f(rad)} 0 1 0 ${f(rad * 2)} 0a${f(rad)} ${f(rad)} 0 1 0 ${f(-rad * 2)} 0Z`} />
        <circle cx={cx} cy={cy} r={rad * 0.84} fill="none" stroke={B.gilt} strokeWidth={0.9} strokeDasharray="2 3" />
        <Tooled B={B} fill d={starPath(cx, cy, rad * 0.78, rad * 0.14, 4)} />
        <Tooled B={B} fill d={starPath(cx, cy, rad * 0.46, rad * 0.1, 4, Math.PI / 4)} />
        <circle cx={cx} cy={cy} r={rad * 0.1} fill={B.leatherDark} stroke={B.gilt} strokeWidth={1.4} />
        <Tooled
          B={B}
          fill
          d={`M${f(cx + rad * 0.98)} ${f(cy - rad * 0.62)}a${f(rad * 0.3)} ${f(rad * 0.3)} 0 1 1 ${f(rad * 0.02)} ${f(rad * 0.58)}a${f(rad * 0.22)} ${f(rad * 0.22)} 0 1 0 ${f(-rad * 0.02)} ${f(-rad * 0.58)}Z`}
        />
        {[
          [-1.05, -0.7, 0.12],
          [-1.25, 0.25, 0.08],
          [1.2, 0.55, 0.09],
          [-0.8, 1.0, 0.07],
          [0.75, 1.05, 0.1],
        ].map(([dx, dy, s]) => (
          <path key={`${dx}`} d={starPath(cx + dx * rad, cy + dy * rad, rad * s, rad * s * 0.35, 4)} fill={B.gilt} />
        ))}
        {/* the gem crowning the medallion, in a brass setting; its shine moves (castle-atlas.css) */}
        <g transform={`translate(${f(cx)} ${f(cy - rad * 1.08)})`}>
          <circle r={rad * 0.26} fill={`url(#${gid}g)`} stroke={B.brassDark} strokeWidth={1.2} />
          <path d={`M0 ${f(-rad * 0.2)}L${f(rad * 0.16)} 0L0 ${f(rad * 0.2)}L${f(-rad * 0.16)} 0Z`} fill={`url(#${gid}j)`} stroke={B.brassDark} strokeWidth={0.8} />
          <path d={`M0 ${f(-rad * 0.2)}L${f(rad * 0.16)} 0H${f(-rad * 0.16)}Z`} fill={B.gemLight} opacity={0.45} />
          <path d={`M0 ${f(rad * 0.2)}L${f(rad * 0.16)} 0H0Z`} fill={B.leatherDark} opacity={0.35} />
          <path data-part="gem-shine" d={starPath(-rad * 0.05, -rad * 0.08, rad * 0.11, rad * 0.025, 4)} fill={B.gemLight} />
        </g>
        {/* the title, raised on a plaque with cut corners */}
        <path d={plaque(cx - plaqueW / 2, py - plaqueH * 0.72, plaqueW, plaqueH)} fill={B.leatherDark} opacity={0.45} transform="translate(1 1.5)" />
        <path d={plaque(cx - plaqueW / 2, py - plaqueH * 0.72, plaqueW, plaqueH)} fill={B.leather} stroke={`url(#${gid}g)`} strokeWidth={2} />
        <path d={plaque(cx - plaqueW / 2 + 4, py - plaqueH * 0.72 + 4, plaqueW - 8, plaqueH - 8)} fill="none" stroke={B.gilt} strokeWidth={0.7} opacity={0.8} />
        <text x={cx + 0.8} y={py + 1.2} textAnchor="middle" fontSize={fs} fontWeight={700} fill={B.leatherDark} letterSpacing="0.06em">
          {title}
        </text>
        <text x={cx} y={py} textAnchor="middle" fontSize={fs} fontWeight={700} fill={`url(#${gid}g)`} letterSpacing="0.06em">
          {title}
        </text>
        {[-1, 0, 1].map((i) => (
          <path key={i} d={starPath(cx + i * fs * 0.9, py + plaqueH * 0.75, fs * 0.2, fs * 0.07, 4)} fill={B.gilt} opacity={i ? 0.75 : 1} />
        ))}
      </svg>
      <Brass B={B} at="top-right" />
      <Brass B={B} at="bottom-right" />
    </div>
  );
}

/** the inside of the cover: marbled paper inside a margin of leather, with a fine gilt line at the margin's edge (the textures are properties of the book, castle-atlas.css) */
export function LidBack() {
  return (
    <div data-part="lid-back">
      <div data-part="endpaper" />
    </div>
  );
}

/** a corner of brass, cast with a star and held by two studs; `at` is the corner of the cover it covers */
export function Brass({ B, at }: { B: AtlasBookPaint; at: "top-left" | "top-right" | "bottom-left" | "bottom-right" }) {
  const gid = React.useId().replace(/:/g, "");
  return (
    <svg data-part="brass" data-at={at} viewBox="0 0 40 40" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={B.brassLight} />
          <stop offset="0.4" stopColor={B.brass} />
          <stop offset="1" stopColor={B.brassDark} />
        </linearGradient>
      </defs>
      <path d="M0 0H38Q34 6 26 8Q12 12 8 26Q6 34 0 38Z" fill={B.brassDark} transform="translate(1.2 1.2)" opacity={0.6} />
      <path d="M0 0H38Q34 6 26 8Q12 12 8 26Q6 34 0 38Z" fill={`url(#${gid})`} stroke={B.brassDark} strokeWidth={1} />
      <path d="M3 3H30Q26 7 20 8.5Q9 11 6.5 22Q5 27 3 30Z" fill="none" stroke={B.brassLight} strokeWidth={0.9} opacity={0.7} />
      <path d={starPath(10, 10, 5, 1.8, 4)} fill={B.brassLight} stroke={B.brassDark} strokeWidth={0.6} />
      <circle cx={24} cy={4.5} r={1.8} fill={B.brassLight} stroke={B.brassDark} strokeWidth={0.6} />
      <circle cx={4.5} cy={24} r={1.8} fill={B.brassLight} stroke={B.brassDark} strokeWidth={0.6} />
    </svg>
  );
}

/** the clasp: a strap of leather ending in a plate of brass with a stud; on the shut book it lies over the edge onto the cover, on the open book it hangs from the back board */
export function Clasp({ B, part }: { B: AtlasBookPaint; part: "clasp" | "strap" }) {
  const gid = React.useId().replace(/:/g, "");
  return (
    <div data-part={part} aria-hidden="true">
      <div data-part="strap-leather" />
      <svg data-part="strap-plate" viewBox="0 0 34 40">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={B.brassLight} />
            <stop offset="0.45" stopColor={B.brass} />
            <stop offset="1" stopColor={B.brassDark} />
          </linearGradient>
        </defs>
        <path d="M2 4Q2 1 5 1H24Q33 1 33 20Q33 39 24 39H5Q2 39 2 36Z" fill={B.brassDark} transform="translate(1 1.4)" opacity={0.55} />
        <path d="M2 4Q2 1 5 1H24Q33 1 33 20Q33 39 24 39H5Q2 39 2 36Z" fill={`url(#${gid})`} stroke={B.brassDark} strokeWidth={1.1} />
        <path d="M6 5H23Q29 5 29 20Q29 35 23 35H6Z" fill="none" stroke={B.brassLight} strokeWidth={0.8} opacity={0.75} />
        <circle cx={19} cy={20} r={5} fill={B.brassDark} />
        <circle cx={19} cy={20} r={3.6} fill={`url(#${gid})`} />
        <circle cx={17.8} cy={18.8} r={1.2} fill={B.brassLight} />
      </svg>
    </div>
  );
}

/** the ribbon of the bookmark: silk, hanging out of the book below the spine, cut in a swallow's tail; it sways a little */
export function Ribbon() {
  return (
    <div data-part="ribbon" aria-hidden="true">
      <div data-part="ribbon-silk" />
    </div>
  );
}

/** the small picture on a tab: the whole map (a folded map), the village (a house), the castle (towers), the mountain of the dragons (its peaks) */
export function TabIcon({ s }: { s: "world" | "village" | "castle" | "mountain" }) {
  const d =
    s === "mountain"
      ? "M2 19L8 7L11 12L14 4L20 19ZM12 9L14 11L16 9M8 7L9.5 11"
      : s === "world"
      ? "M2 5L8 3L14 5L20 3V17L14 19L8 17L2 19ZM8 3V17M14 5V19"
      : s === "village"
        ? "M3 11L11 4L19 11M5 9.5V19H17V9.5M9 19V14H13V19"
        : "M3 19V7H6V9H8V7H11V9H13V7H16V9H18V7H19V19ZM9.5 19V14.5Q11 12.5 12.5 14.5V19M3 7L4.5 4L6 7M16 7L17.5 4L19 7";
  return (
    <svg data-part="tab-icon" viewBox="0 0 22 22" aria-hidden="true">
      <path d={d} fill="none" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/**
 * the desk the book lies on: planks of wood, the light over it (by day a candle at the lower left, its warm light trembling; by night the moon through a window at the upper right, a
 * cool beam), the candle itself, and motes of dust floating in the light. the wood and the light move a little with the pointer (castle-atlas.tsx), so the book stands over the desk
 */
export const Desk = React.forwardRef<HTMLDivElement, { night: boolean; onClick: () => void }>(function Desk({ night, onClick }, ref) {
  const motes = React.useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => {
        const r = (n: number) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
        return { x: 6 + r(1) * 88, y: 8 + r(2) * 84, s: 1.5 + r(3) * 2.5, d: 9 + r(4) * 10, delay: -r(5) * 18, dx: (r(6) - 0.5) * 60, dy: -20 - r(7) * 50 };
      }),
    [],
  );
  return (
    <div data-part="desk" onClick={onClick}>
      <div ref={ref} data-part="desk-wood" />
      <div data-part="desk-shade" />
      {night ? <div data-part="desk-moon" /> : null}
      <div data-part="candle" data-dim={night ? "" : undefined} aria-hidden="true">
        <div data-part="candle-glow" />
        <svg viewBox="0 0 24 60" data-part="candle-body">
          <rect x="4" y="52" width="16" height="6" rx="1" data-p="dish" />
          <rect x="7" y="14" width="10" height="40" data-p="wax" />
          <rect x="7" y="14" width="3" height="40" data-p="wax-light" />
          <rect x="15" y="14" width="2" height="40" data-p="wax-shade" />
          <path d="M7 14H17V18H14V22H12V17H7Z" data-p="drip" />
          <rect x="11.4" y="9" width="1.2" height="5" data-p="wick" />
        </svg>
        <div data-part="flame">
          <div data-part="flame-outer" />
          <div data-part="flame-inner" />
        </div>
      </div>
      <div data-part="desk-light" aria-hidden="true" />
      <div data-part="motes" aria-hidden="true">
        {motes.map((m, i) => (
          <span
            key={i}
            style={
              {
                left: `${m.x}%`,
                top: `${m.y}%`,
                width: `${m.s}px`,
                height: `${m.s}px`,
                animationDuration: `${m.d}s`,
                animationDelay: `${m.delay}s`,
                "--mx": `${m.dx}px`,
                "--my": `${m.dy}px`,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
});

/** the compass rose of the whole map: an eight-pointed star in a ring with the north point coloured, drawn in the ink of the page; it stands over the fog in a corner */
export function Compass({ x, y, r, ink, north, paper }: { x: number; y: number; r: number; ink: string; north: string; paper: string }) {
  return (
    <g data-part="compass" transform={`translate(${f(x)} ${f(y)})`} aria-hidden="true">
      <circle r={r * 1.02} fill={paper} opacity={0.55} />
      <circle r={r} fill="none" stroke={ink} strokeWidth={1.4} />
      <circle r={r * 0.86} fill="none" stroke={ink} strokeWidth={0.6} strokeDasharray="1.5 2.5" />
      {Array.from({ length: 32 }, (_, i) => {
        const a = (i * Math.PI) / 16,
          q = i % 4 ? 0.93 : 0.88;
        return <path key={i} d={`M${f(Math.cos(a) * r * q)} ${f(Math.sin(a) * r * q)}L${f(Math.cos(a) * r)} ${f(Math.sin(a) * r)}`} stroke={ink} strokeWidth={i % 4 ? 0.6 : 1.2} />;
      })}
      <path d={starPath(0, 0, r * 0.62, r * 0.12, 4, Math.PI / 4)} fill={paper} stroke={ink} strokeWidth={0.8} />
      <path d={starPath(0, 0, r * 0.82, r * 0.16, 4)} fill={paper} stroke={ink} strokeWidth={1} />
      {/* the halves of each point, one dark, as an engraver shades them */}
      {[0, 1, 2, 3].map((i) => {
        const a = (i * Math.PI) / 2 - Math.PI / 2,
          b = a + Math.PI / 4;
        return (
          <path
            key={i}
            d={`M0 0L${f(Math.cos(a) * r * 0.82)} ${f(Math.sin(a) * r * 0.82)}L${f(Math.cos(b) * r * 0.16)} ${f(Math.sin(b) * r * 0.16)}Z`}
            fill={i === 0 ? north : ink}
          />
        );
      })}
      <circle r={r * 0.07} fill={paper} stroke={ink} strokeWidth={0.8} />
      <path d={`M0 ${f(-r * 1.32)}l${f(r * 0.1)} ${f(r * 0.2)}h${f(-r * 0.2)}Z`} fill={north} />
    </g>
  );
}

/**
 * the cartouche of the compass rose, as old maps frame theirs: a plate of paper with rolled ends and a double frame in ink, gilt corners, the rose standing in its middle. it lies under
 * the rose (Compass), `r` the rose's size
 */
export function Cartouche({ x, y, r, ink, paper, gilt }: { x: number; y: number; r: number; ink: string; paper: string; gilt: string }) {
  const w = r * 1.55,
    h = r * 1.5;
  const roll = (sx: number) =>
    `M${f(sx * w)} ${f(-h)}c${f(sx * r * 0.32)} 0 ${f(sx * r * 0.32)} ${f(r * 0.34)} 0 ${f(r * 0.34)}V${f(h - r * 0.34)}c${f(sx * r * 0.32)} 0 ${f(sx * r * 0.32)} ${f(r * 0.34)} 0 ${f(r * 0.34)}`;
  return (
    <g data-part="cartouche" transform={`translate(${f(x)} ${f(y)})`} aria-hidden="true">
      <rect x={-w + 3} y={-h + 3} width={w * 2} height={h * 2} rx={r * 0.12} fill={ink} opacity={0.25} />
      <rect x={-w} y={-h} width={w * 2} height={h * 2} rx={r * 0.12} fill={paper} stroke={ink} strokeWidth={1.4} />
      <rect x={-w + r * 0.12} y={-h + r * 0.12} width={(w - r * 0.12) * 2} height={(h - r * 0.12) * 2} rx={r * 0.06} fill="none" stroke={ink} strokeWidth={0.6} />
      <path d={roll(1)} fill={paper} stroke={ink} strokeWidth={1.1} />
      <path d={roll(-1)} fill={paper} stroke={ink} strokeWidth={1.1} />
      {[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sy], i) => (
        <path key={i} d={starPath(sx * (w - r * 0.2), sy * (h - r * 0.2), r * 0.13, r * 0.04, 4)} fill={gilt} stroke={ink} strokeWidth={0.5} />
      ))}
      {/* scrolls of ink at the top and the foot, as an engraver flourishes a frame */}
      <path
        d={`M${f(-r * 0.5)} ${f(-h + r * 0.06)}q${f(r * 0.25)} ${f(-r * 0.2)} ${f(r * 0.5)} 0t${f(r * 0.5)} 0M${f(-r * 0.5)} ${f(h - r * 0.06)}q${f(r * 0.25)} ${f(r * 0.2)} ${f(r * 0.5)} 0t${f(r * 0.5)} 0`}
        fill="none"
        stroke={ink}
        strokeWidth={0.9}
        strokeLinecap="round"
      />
    </g>
  );
}

/** the glints on the water, the sparks rising over the beacons, the smoke of the chimneys, the flags of the castle: small things that move on the compositor, laid over the page in its own proportions */
export function Fx({ glints, sparks, smoke = [], flags = [], W, H }: { glints: [number, number][]; sparks: [number, number][]; smoke?: readonly (readonly [number, number])[]; flags?: readonly (readonly [number, number])[]; W: number; H: number }) {
  const pc = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;
  return (
    <div data-part="fx" aria-hidden="true">
      {smoke.flatMap(([x, y], i) =>
        [0, 1, 2].map((k) => <span key={`m${i}-${k}`} data-fx="smoke" style={{ left: pc(x, W), top: pc(y, H), animationDelay: `${(k * 1.1 + i * 0.53).toFixed(2)}s` }} />),
      )}
      {flags.map(([x, y], i) => (
        <span key={`f${i}`} data-fx="flag" style={{ left: pc(x, W), top: pc(y, H), animationDelay: `${((i * 0.41) % 1.6).toFixed(2)}s` }} />
      ))}
      {glints.map(([x, y], i) => (
        <span key={`g${i}`} data-fx="glint" style={{ left: pc(x, W), top: pc(y, H), animationDelay: `${((i * 0.73) % 3.4).toFixed(2)}s` }} />
      ))}
      {sparks.flatMap(([x, y], i) =>
        [0, 1, 2].map((k) => (
          <span key={`s${i}-${k}`} data-fx="spark" style={{ left: pc(x + (k - 1) * 6, W), top: pc(y - 8, H), animationDelay: `${(k * 0.7 + i * 0.37).toFixed(2)}s` }} />
        )),
      )}
    </div>
  );
}
