import { hash, mountainFields, noise, sunPass, type Field, type Skin } from "./farRock";
import { lookMode } from "../look/mode";
import * as P from "./palette";
import { SKY_BODY_TURN } from "./sky";
import { GROUND_TOP } from "./vocabulary";

/**
 * the mountains round the world as a painted backdrop (the owner, 28.12.2026: mountains of the level of a drawn pixel landscape, not columns): four bands stand round the middle of
 * the world past its edge, one behind another, each with its own picture drawn here point by point (no smoothing: the picture is shown with its points whole) and clear over its
 * outline. from the farthest: the far ranges in the haze, the great mountains (the dragons' mountain of the west with its two shoulders, the ridge of three peaks in the north behind
 * the castle, the soft hills of the south), the wooded foothills, and two rows of firs. a farther band is paler and bluer, a nearer one darker and fuller; they stand at different
 * distances, so they slide past one another as one walks. the east is the sea: every band goes down to nothing there. the sun and the moon stand low in the north-north-west, and
 * every band is low on the way to them (`sunPass`, farRock.ts), so they set in a pass between the dragons' mountain and the north ridge.
 *
 * a band's picture is `wide` points along (a point is `point` radians of the round, the same for every band) and its `rows` high, the rows from the foot up; the bands lie one over
 * another in one picture. a point is its colour by day and a mark: 0 is the air, `RIM` a point of the outline's edge on the side of the light (by night the moon lights it), `BODY`
 * the rest. the picture of the far land (farView.ts) shows the bands as flat pieces of its one geometry, so they cost no call to the screen.
 */

const RAD = Math.PI / 180;
const CHANNELS = 4;
export const BODY = 255;
export const RIM = 128;

/**
 * the round: it is told from `from` to `to` radians (0 is the north, more is toward the west, so the west is a quarter turn and the south a half), its ends go down to nothing over
 * `fade`; a band's foot is `sink` blocks under the ground; what flies within `thick` blocks of a band flies over its outline; a band is `segments` flat pieces; a band is `margin`
 * blocks lower than the pass of the sun asks
 */
export const BACK = { centre: [0, 0] as const, point: 0.004, from: -1.3, to: Math.PI + 0.95, fade: 0.4, sink: 2, thick: 6, segments: 128, margin: 1.5 } as const;
const WIDE = Math.round((BACK.to - BACK.from) / BACK.point);

/**
 * the west of the round stands farther, for the mountain the dragons live in lies before it (castle/outer/dragons/mountain.ts): there everything of the backdrop is `times` as far
 * from the middle and as many times larger, so from the middle of the world it is the same picture, whole, only farther. it goes over from one to the other between the turns `rise`
 * (past the pass of the sun, before the north shoulder's foot) and `fall` (the low place between the west and the hills of the south), in degrees
 */
const WEST = { times: 2.2, rise: [27, 40], fall: [138, 152] } as const;
/** how many times farther (and larger) the backdrop is at a turn of the round */
export function spreadAt(turn: number): number {
  const round = Math.PI * 2;
  const at = (((turn % round) + round) % round) / RAD;
  const ease = ([from, to]: readonly [number, number]): number => {
    const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  return 1 + (WEST.times - 1) * ease(WEST.rise) * (1 - ease(WEST.fall));
}

/** a band: how far it stands, the rows of its picture, how much of the air is in its colours, and the mist of its foot (to which row, and how thick at the very foot) */
type Band = { radius: number; rows: number; air: number; mist: number; thick: number };
const BANDS = {
  ranges: { radius: 300, rows: 80, air: 0.62, mist: 34, thick: 0.95 },
  peaks: { radius: 245, rows: 158, air: 0.26, mist: 56, thick: 0.9 },
  hills: { radius: 200, rows: 78, air: 0.1, mist: 20, thick: 0.6 },
  firs: { radius: 160, rows: 46, air: 0, mist: 5, thick: 0.35 },
} as const satisfies Record<string, Band>;

/** a peak of a relief: where it stands on the round (degrees), how deep in the band (points from its front), how high and how far its foot reaches (points) */
type Peak = readonly [turn: number, deep: number, high: number, reach: number];
/** the great mountains: the dragons' mountain (the highest, its north and its south shoulder, a spur), the north ridge of three peaks with its east end, the hills of the south */
const GREAT: readonly Peak[] = [
  [86, 60, 147, 190],
  [58, 46, 92, 100],
  [113, 50, 104, 115],
  [133, 36, 54, 75],
  [-14, 56, 108, 110],
  [-38, 46, 84, 95],
  [3, 44, 78, 72],
  [-58, 36, 50, 80],
  [154, 40, 48, 100],
  [177, 48, 68, 125],
  [203, 40, 52, 100],
  [222, 30, 30, 70],
];
/** the foothills: one every `step` degrees from `from` to `to`, by its luck `high` points tall (and `south` more past `southFrom`), `deep` in the band, with a foot of `reach` */
const FOOT = { from: -72, to: 234, step: 15, high: [26, 48] as const, south: 16, southFrom: 135, deep: [26, 36] as const, reach: [75, 115] as const } as const;

/**
 * how a relief is made and lit. a peak falls to nothing at its reach, steeper toward the top (`power`), further along its spurs and nearer in the gullies between (`spurs`: how
 * many, `deep`, how they `wander` over `grain`); a fine unevenness (`rough` points over `roughGrain`, whole from `roughFull` up). the light comes from the side of the sun, from above
 * and a little from the front (`light`); the depth of the band is `squash` times its points. the tones by how much light a point takes (`bands` for the rock and the wood, `snowBands`
 * for the snow), in blots of no even form (`blot` points across, `blotMuch`); a gully is darker by `cleft`. the snow lies over its line (uneven by `snowRough` over `snowGrain`, lower
 * in a gully by `tongue`) where the side is no steeper than `cliff`; the wood stands under its line (uneven by `woodRough` over `woodGrain`), every `speck`th point of it darker
 */
const RELIEF = {
  power: 1.22,
  spurs: [5, 9] as const,
  deep: 0.36,
  wander: 1.5,
  grain: [46, 15] as const,
  rough: 5,
  roughGrain: [9, 3] as const,
  roughFull: 24,
  light: [0.75, 0.6, 0.28] as const,
  squash: 3,
  bands: [0.88, 0.74, 0.6, 0.45, 0.3, 0.14] as const,
  snowBands: [0.78, 0.58, 0.34] as const,
  blot: [11, 6] as const,
  blotMuch: 0.2,
  cleft: 0.3,
  snowRough: 20,
  snowGrain: [26, 12] as const,
  tongue: 30,
  cliff: 1.55,
  cliffLuck: 0.5,
  woodRough: 16,
  woodGrain: [21, 9] as const,
  speck: 0.28,
} as const;
/** the looks of the two reliefs: how deep the band is, the line of the snow and the line of the wood (rows) */
const LOOKS = { peaks: { deep: 112, snow: 66, wood: 36 }, hills: { deep: 58, snow: 400, wood: 50 } } as const;

/** the far ranges: the outline is `low` and two ridged waves and a fine one (each: points tall, points long); a side is in two tones, its bounds leaning by `lean`; the snow from `snow` (uneven by `snowRough`) */
const RANGE = { low: 16, waves: [[36, 115], [17, 38]] as readonly (readonly [number, number])[], fine: [5, 9] as const, lean: 0.7, snow: 42, snowRough: 10, snowGrain: 30 } as const;

/** a row of firs: its ground (`low` and two waves: points tall, points long), a fir every `step` points, `tall` points high by its luck, half as wide as `wide` of its height, in tiers of `tier` rows (a tier narrows by `cut`); the side of the light is past `lit` of the half width */
type Row = { low: number; waves: readonly (readonly [number, number])[]; step: number; tall: readonly [number, number]; wide: number; tier: number };
const FIR = { cut: 0.45, lit: 0.3 } as const;
const ROWS = {
  crest: { low: -3, waves: [], step: 5, tall: [5, 9], wide: 0.36, tier: 3 },
  back: { low: 9, waves: [[9, 60], [4, 17]], step: 7, tall: [9, 14], wide: 0.34, tier: 4 },
  front: { low: 3, waves: [[6, 45], [3, 13]], step: 9, tall: [11, 17], wide: 0.34, tier: 4 },
} as const satisfies Record<string, Row>;
const KEY = { ranges: 101, peaks: 211, hills: 307, crest: 401, back: 503, front: 601, blot: 7, snow: 8, wood: 9, fine: 10 } as const;
/** the mist of a foot thins upward by this power, point by point in this pattern (a point is mist where the pattern's number is under the mist's thickness there) */
const MIST_POWER = 1.6;
const PATTERN = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const;
const PATTERN_SIDE = 4;
/** how much of the mist's thickness is laid in the new look */
const SOFT_MIST = 0.75;

type Rgb = readonly [number, number, number];
const bytesOf = (hex: number, air: number): Rgb => {
  const to = P.BACK_AIR;
  const part = (shift: number): number => Math.round(((hex >> shift) & BODY) * (1 - air) + ((to >> shift) & BODY) * air);
  return [part(16), part(8), part(0)];
};
type Sheet = { rows: number; px: Uint8Array };
const put = (s: Sheet, c: number, r: number, colour: Rgb): void => {
  if (c < 0 || c >= WIDE || r < 0 || r >= s.rows) return;
  s.px.set(colour, (r * WIDE + c) * CHANNELS);
  s.px[(r * WIDE + c) * CHANNELS + CHANNELS - 1] = BODY;
};
const has = (s: Sheet, c: number, r: number): boolean => c >= 0 && c < WIDE && r >= 0 && r < s.rows && s.px[(r * WIDE + c) * CHANNELS + CHANNELS - 1] !== 0;

const turnOf = (c: number): number => BACK.from + (c + 1 / 2) * BACK.point;
/** the light comes from where the sun stands: from further along the round for a point before it, from back along the round for one past it */
const sideOf = (c: number): number => (turnOf(c) < SKY_BODY_TURN ? 1 : -1);
const fadeOf = (c: number): number => {
  const t = Math.max(0, Math.min(1, (turnOf(c) - BACK.from) / BACK.fade, (BACK.to - turnOf(c)) / BACK.fade));
  return t * t * (3 - 2 * t);
};
const ridged = (x: number, key: number): number => 1 - Math.abs(2 * noise(x, 0, key) - 1);
/** a band's point in blocks, and the height of its foot */
const pointOf = (b: Band): number => b.radius * BACK.point;
const FOOT_Y = GROUND_TOP - BACK.sink;

/** the tones of a band, with its air in them */
function tones(air: number) {
  const of = (list: readonly number[]): Rgb[] => list.map((hex) => bytesOf(hex, air));
  return { lit: of(P.BACK_ROCK_LIT), shade: of(P.BACK_ROCK_SHADE), snow: of(P.BACK_SNOW), wood: of(P.BACK_WOOD), fir: of(P.BACK_FIR), mist: bytesOf(P.BACK_MIST, 0) };
}

/** a relief: peaks with spurs and gullies, seen from the front, each point lit by the way its ground looks */
function relief(s: Sheet, band: Band, peaks: readonly Peak[], look: { deep: number; snow: number; wood: number }, key: number): Float32Array {
  const R = RELIEF;
  const T = tones(band.air);
  const deepRows = look.deep + 2;
  const ground = new Float32Array(WIDE * deepRows);
  const gully = new Float32Array(WIDE * deepRows);
  peaks.forEach(([turn, deep, high, reach], n) => {
    const at = (turn * RAD - BACK.from) / BACK.point;
    const spurs = R.spurs[0] + Math.floor(hash(n, 1, key) * (R.spurs[1] - R.spurs[0] + 1));
    const phase = hash(n, 2, key) * Math.PI * 2;
    for (let c = Math.max(0, Math.floor(at - reach)); c <= Math.min(WIDE - 1, Math.ceil(at + reach)); c++) {
      for (let v = 0; v < deepRows; v++) {
        const [du, dv] = [c - at, ((v - 1 - deep) * reach) / deep];
        const wander = (noise(c / R.grain[0], v / R.grain[1], key + n) - 1 / 2) * R.wander;
        const star = Math.cos(spurs * (Math.atan2(dv, du) + wander) + phase);
        const inn = 1 - Math.hypot(du, dv) / ((reach * (1 + R.deep * star)) / (1 + R.deep));
        if (inn <= 0) continue;
        const tall = high * Math.pow(inn, R.power);
        if (tall <= ground[v * WIDE + c]) continue;
        ground[v * WIDE + c] = tall;
        gully[v * WIDE + c] = (1 - star) / 2;
      }
    }
  });
  for (let v = 0; v < deepRows; v++) {
    for (let c = 0; c < WIDE; c++) {
      const tall = ground[v * WIDE + c];
      if (tall <= 0) continue;
      const fine = (noise(c / R.roughGrain[0], v / R.roughGrain[1], key + KEY.fine) - 1 / 2) * R.rough * Math.min(1, tall / R.roughFull);
      ground[v * WIDE + c] = Math.max(0, tall + fine) * fadeOf(c);
    }
  }
  for (let c = 0; c < WIDE; c++) {
    const side = sideOf(c);
    const [west, east] = [Math.max(0, c - 1), Math.min(WIDE - 1, c + 1)];
    const cliffAt = R.cliff + (hash(c, 0, key) - 1 / 2) * R.cliffLuck;
    let top = 0;
    for (let v = 1; v <= look.deep; v++) {
      const i = v * WIDE + c;
      const high = Math.min(s.rows - 2, Math.round(ground[i]));
      if (high <= top) continue;
      const along = (ground[v * WIDE + east] - ground[v * WIDE + west]) / (east - west);
      const back = (ground[i + WIDE] - ground[i - WIDE]) / 2 / R.squash;
      const light = (-along * side * R.light[0] + R.light[1] + back * R.light[2]) / Math.hypot(along, 1, back) - R.cleft * gully[i] * gully[i] * gully[i];
      const steep = Math.abs(along) > cliffAt;
      for (let row = top; row < high; row++) {
        const shade = light + (noise(c / R.blot[0], row / R.blot[1], key + KEY.blot) - 1 / 2) * R.blotMuch;
        const snowLine = look.snow + (noise(c / R.snowGrain[0], row / R.snowGrain[1], key + KEY.snow) - 1 / 2) * R.snowRough - R.tongue * gully[i] * gully[i];
        const woodLine = look.wood + (noise(c / R.woodGrain[0], row / R.woodGrain[1], key + KEY.wood) - 1 / 2) * R.woodRough;
        const tone = R.bands.findIndex((least) => shade > least);
        const dark = tone < 0 ? R.bands.length : tone;
        if (row > snowLine && !steep) {
          const white = R.snowBands.findIndex((least) => shade > least);
          put(s, c, row, T.snow[white < 0 ? R.snowBands.length : white]);
        } else if (row < woodLine) {
          const speck = hash(c, row, key + KEY.wood) < R.speck ? 1 : 0;
          put(s, c, row, T.wood[Math.min(T.wood.length - 1, Math.floor((dark * T.wood.length) / (R.bands.length + 1)) + speck)]);
        } else {
          put(s, c, row, dark < T.lit.length ? T.lit[dark] : T.shade[dark - T.lit.length]);
        }
      }
      top = high;
    }
  }
  return ground;
}

/** the far ranges: an outline of ridged waves, each side of a ridge in its own tone, the snow on the high parts */
function ranges(s: Sheet, band: Band, key: number): void {
  const G = RANGE;
  const T = tones(band.air);
  const line = Float32Array.from({ length: WIDE }, (_, c) => fadeOf(c) * (G.low + G.waves.reduce((sum, [tall, long], k) => sum + tall * ridged(c / long, key + k), 0) + G.fine[0] * noise(c / G.fine[1], 0, key)));
  const at = (c: number): number => line[Math.max(0, Math.min(WIDE - 1, Math.round(c)))];
  for (let c = 0; c < WIDE; c++) {
    const side = sideOf(c);
    const high = Math.min(s.rows - 2, Math.round(line[c]));
    for (let row = 0; row < high; row++) {
      const from = c + side * (high - row) * G.lean;
      const lit = (at(from - 2) - at(from + 2)) * side > 0;
      const snowy = row > G.snow + (noise(c / G.snowGrain, row / G.snowGrain, key + KEY.snow) - 1 / 2) * G.snowRough;
      put(s, c, row, snowy ? T.snow[lit ? 1 : 2] : lit ? T.lit[2] : T.shade[1]);
    }
  }
}

/** a row of firs on its ground: every fir a stepped cone, lighter on the side of the light. `ground` gives the row's ground at a column (rows), or the row has its own waves */
function firs(s: Sheet, row: Row, colours: readonly [Rgb, Rgb], key: number, ground?: (c: number) => number): void {
  const own = (c: number): number => fadeOf(c) * (row.low + row.waves.reduce((sum, [tall, long], k) => sum + tall * noise(c / long, 0, key + k), 0));
  const base = (c: number): number => Math.round(ground ? ground(Math.max(0, Math.min(WIDE - 1, Math.round(c)))) + row.low : own(c));
  for (let c = 0; c < WIDE; c++) {
    const fade = fadeOf(c);
    if (fade <= 0) continue;
    if (!ground) for (let r = 0; r < base(c); r++) put(s, c, r, colours[1]);
    for (let k = Math.floor(c / row.step) - 1; k <= Math.floor(c / row.step) + 1; k++) {
      const middle = (k + hash(k, 0, key)) * row.step;
      const from = base(middle);
      if (from <= 0) continue;
      const tall = (row.tall[0] + (row.tall[1] - row.tall[0]) * hash(k, 1, key)) * fade;
      const dx = c - middle;
      for (let y = 0; y < tall; y++) {
        const half = 1 / 2 + tall * row.wide * (1 - y / tall) * (1 - FIR.cut * ((y / row.tier) % 1));
        if (Math.abs(dx) <= half) put(s, c, from - 1 + y, dx * sideOf(c) > half * FIR.lit ? colours[0] : colours[1]);
      }
    }
  }
}

/** the outline of a sheet: the rows that are filled from the foot, column by column */
const outline = (s: Sheet): Float32Array =>
  Float32Array.from({ length: WIDE }, (_, c) => {
    for (let r = s.rows - 1; r >= 0; r--) if (has(s, c, r)) return r + 1;
    return 0;
  });

/** what every band has: it is cut down in the pass of the sun, its foot stands in mist, and the edge of its outline on the side of the light is marked for the moon */
function finish(s: Sheet, band: Band): Float32Array {
  const mist = tones(0).mist;
  const soft = lookMode() === "new";
  const [cx, cz] = BACK.centre;
  for (let c = 0; c < WIDE; c++) {
    const [dx, dz] = [-Math.sin(turnOf(c)), -Math.cos(turnOf(c))];
    const spread = spreadAt(turnOf(c));
    const pass = Math.min(...[-BACK.thick, 0, BACK.thick].map((off) => sunPass(cx + dx * (band.radius * spread + off), cz + dz * (band.radius * spread + off))));
    const most = Math.max(0, Math.floor((pass - BACK.margin - FOOT_Y) / (pointOf(band) * spread)));
    for (let r = most; r < s.rows; r++) s.px.fill(0, (r * WIDE + c) * CHANNELS, (r * WIDE + c + 1) * CHANNELS);
  }
  for (let c = 0; c < WIDE; c++) {
    for (let r = 0; r < s.rows; r++) {
      if (!has(s, c, r)) continue;
      const n = (r * WIDE + c) * CHANNELS;
      const thick = r < band.mist ? Math.pow(1 - r / band.mist, MIST_POWER) * band.thick : 0;
      // (in the new look the mist lies evenly over the colours; the old look has it point by point, which is white dots on a large screen)
      if (soft) for (let k = 0; k < mist.length; k++) s.px[n + k] = Math.round(s.px[n + k] + (mist[k] - s.px[n + k]) * thick * SOFT_MIST);
      else if (PATTERN[(r % PATTERN_SIDE) * PATTERN_SIDE + (c % PATTERN_SIDE)] < thick * PATTERN.length) s.px.set(mist, n);
      if (!has(s, c + sideOf(c), r) || (!has(s, c, r + 1) && !has(s, c + sideOf(c), r + 1))) s.px[n + CHANNELS - 1] = RIM;
    }
  }
  return outline(s);
}

/** a band as it stands: how far, how many rows of the picture and from which row of it, and its outline (the rows filled, column by column) */
export type BackBand = { radius: number; rows: number; row0: number; high: Float32Array };
/** the backdrop: the picture (`wide` by `tall` points, four bytes a point, the rows from the foot up) and its bands from the farthest to the nearest */
export type Backdrop = { wide: number; tall: number; data: Uint8Array; bands: BackBand[]; reliefs: Relief[] };
/** a relief as it was counted for its picture: which band it is drawn on, how many rows deep it is, and its ground (points high; a row of the depth is `wide` long, the rows from the front) */
type Relief = { band: number; deep: number; ground: Float32Array };

const MADE = new Map<number, Backdrop>();
/** the backdrop of the mountains; drawn once for a seed */
export function backdrop(seed: number): Backdrop {
  const known = MADE.get(seed);
  if (known) return known;
  const sheet = (band: Band): Sheet => ({ rows: band.rows, px: new Uint8Array(WIDE * band.rows * CHANNELS) });
  const B = BANDS;
  const far = sheet(B.ranges);
  ranges(far, B.ranges, seed + KEY.ranges);
  const peaks = sheet(B.peaks);
  const peaksGround = relief(peaks, B.peaks, GREAT, LOOKS.peaks, seed + KEY.peaks);
  const hills = sheet(B.hills);
  const F = FOOT;
  const feet = Array.from({ length: Math.floor((F.to - F.from) / F.step) + 1 }, (_, n): Peak => {
    const turn = F.from + n * F.step;
    const luck = (k: number): number => hash(n, k, seed + KEY.hills);
    return [turn + (luck(0) - 1 / 2) * F.step, F.deep[0] + (F.deep[1] - F.deep[0]) * luck(1), F.high[0] + (F.high[1] - F.high[0]) * luck(2) + (turn > F.southFrom ? F.south : 0), F.reach[0] + (F.reach[1] - F.reach[0]) * luck(3)];
  });
  const hillsGround = relief(hills, B.hills, feet, LOOKS.hills, seed + KEY.hills);
  const crest = outline(hills);
  const wood = tones(B.hills.air).wood;
  firs(hills, ROWS.crest, [wood[1], wood[wood.length - 1]], seed + KEY.crest, (c) => crest[c]);
  const near = sheet(B.firs);
  const fir = tones(B.firs.air).fir;
  firs(near, ROWS.back, [fir[0], fir[1]], seed + KEY.back);
  firs(near, ROWS.front, [fir[2], fir[3]], seed + KEY.front);
  const all: [Sheet, Band][] = [[far, B.ranges], [peaks, B.peaks], [hills, B.hills], [near, B.firs]];
  const tall = all.reduce((sum, [s]) => sum + s.rows, 0);
  const data = new Uint8Array(WIDE * tall * CHANNELS);
  const bands: BackBand[] = [];
  all.reduce((row0, [s, band]) => {
    const high = finish(s, band);
    data.set(s.px, row0 * WIDE * CHANNELS);
    bands.push({ radius: band.radius, rows: band.rows, row0, high });
    return row0 + s.rows;
  }, 0);
  const reliefs: Relief[] = [
    { band: 1, deep: LOOKS.peaks.deep, ground: peaksGround },
    { band: 2, deep: LOOKS.hills.deep, ground: hillsGround },
  ];
  const made = { wide: WIDE, tall, data, bands, reliefs };
  MADE.set(seed, made);
  return made;
}

/** the column of the picture a turn of the round is at (not whole; past `wide` there is no picture) */
export function columnAt(turn: number): number {
  const round = Math.PI * 2;
  return ((((turn - BACK.from) % round) + round) % round) / BACK.point;
}

/**
 * the mountains as a body (the owner, 28.12.2026: the mountains are of blocks and stand in the world, the drawn picture is their colour): each relief is a field of columns
 * (farRock.ts) round the middle of the world. a column is `cell` blocks square and as high as the relief's ground is under it (the highest of `samples` by `samples` places of it,
 * in whole blocks): the ground of the picture, which is counted by the turn and by the depth, laid on the land with its row `ridge` at the band's own distance and a row of the
 * depth `step` blocks. a column that holds the crest of its turn is `lift` points higher (the firs of the crest are drawn over it). one lower than `least` blocks is not there; no
 * column is higher than the pass of the sun lets it. a face is not coloured here: the picture of the band is laid on it by the turn and the height of its corners (farView.ts), so
 * from the middle of the world the body is the picture, point for point, and clear where the picture is.
 */
const SOLID = {
  looks: [
    { cell: 6, step: 0.75, ridge: 50, lift: 0 },
    { cell: 4, step: 0.8, ridge: 31, lift: 9 },
  ],
  samples: 3,
  least: 2,
  tops: 48,
} as const;
/**
 * the firs of the foothills as bodies: before the drawn rows of firs stand rows of firs of blocks, one row at each of `rows` blocks from the middle, a fir every `step` blocks of
 * the round (moved along by its luck), where the drawn rows stand whole. a fir is tiers of boxes from the foot up, each `tier` blocks high and of the `sides` (blocks square), in
 * the colours of the drawn firs (the lower tiers darker); by its luck one in `big` parts of them is a half larger. none stands in the pass of the sun
 */
const FIRS = { rows: [147, 154] as const, step: 11, tier: 3, sides: [7, 5, 3, 1] as const, big: 0.35, grow: 1.5, key: 701 } as const;
export type BackFir = { at: readonly [number, number, number]; size: readonly [number, number, number]; colour: number };
export function backFirs(seed: number): BackFir[] {
  const F = FIRS;
  const [cx, cz] = BACK.centre;
  const out: BackFir[] = [];
  F.rows.forEach((radius, row) => {
    const turns = F.step / radius;
    for (let k = Math.ceil((BACK.from + BACK.fade) / turns); (k + 1) * turns < BACK.to - BACK.fade; k++) {
      const turn = (k + hash(k, row, seed + F.key)) * turns;
      const spread = spreadAt(turn);
      const [x, z] = [Math.round(cx - Math.sin(turn) * radius * spread), Math.round(cz - Math.cos(turn) * radius * spread)];
      const scale = (hash(k, row + 2, seed + F.key) < F.big ? F.grow : 1) * spread;
      const tier = Math.round(F.tier * scale);
      if (FOOT_Y + F.sides.length * tier > sunPass(x, z) - BACK.margin) continue;
      F.sides.forEach((side, n) => {
        const wide = Math.max(1, Math.round((side * scale) / 2) * 2 - 1);
        out.push({ at: [x + 1 / 2, FOOT_Y + (n + 1 / 2) * tier, z + 1 / 2], size: [wide, tier, wide], colour: P.BACK_FIR[(n + k + row) % 2 === 0 ? 2 : 0] });
      });
    }
  });
  return out;
}

/** the fine picture of a face of the body is told under zero: the picture of the backdrop goes on it */
const BACK_SKIN: Skin = [-1, 1];
/** a body of the backdrop: the band whose picture lies on it, and its columns. each relief is two of them: the part that stands farther (`WEST`) has columns as many times larger, so they look the same */
export type BackField = { band: number; field: Field };
const FIELDS = new Map<number, BackField[]>();
export function backFields(seed: number): BackField[] {
  const known = FIELDS.get(seed);
  if (known) return known;
  const back = backdrop(seed);
  const [cx, cz] = BACK.centre;
  const made = back.reliefs.flatMap(({ band, deep, ground }, n) => [1, WEST.times].map((times): BackField => {
    const L = { ...SOLID.looks[n], cell: SOLID.looks[n].cell * times };
    // (a large column is wholly of the one part or of the other: the small ones on its place ask at its middle)
    const large = SOLID.looks[n].cell * WEST.times;
    const middle = (x: number): number => (Math.floor(x / large) + 1 / 2) * large;
    const here = (x: number, z: number): boolean => spreadAt(turnTo(middle(x), middle(z))[0]) > (1 + WEST.times) / 2 === times > 1;
    const b = back.bands[band];
    const point = b.radius * BACK.point;
    const crest = Float32Array.from({ length: WIDE }, (_, c) => {
      let most = 0;
      for (let v = 1; v <= deep; v++) most = Math.max(most, ground[v * WIDE + c]);
      return most;
    });
    // (a part of the small columns reaches as far as the backdrop does where it goes over to the large ones)
    // (a whole number of columns, whatever `times` is)
    const side = Math.ceil((Math.ceil(((b.radius + (deep - L.ridge) * L.step) * WEST.times + large) / large) * large) / L.cell) * 2;
    const [x0, z0] = [cx - (side * L.cell) / 2, cz - (side * L.cell) / 2];
    const high = new Float32Array(side * side).fill(FOOT_Y);
    for (let j = 0; j < side; j++) {
      for (let i = 0; i < side; i++) {
        if (!here(x0 + (i + 1 / 2) * L.cell, z0 + (j + 1 / 2) * L.cell)) continue;
        let [tall, lifted, spread] = [0, false, 1];
        for (let k = 0; k < SOLID.samples * SOLID.samples; k++) {
          const [x, z] = [x0 + (i + ((k % SOLID.samples) + 1 / 2) / SOLID.samples) * L.cell, z0 + (j + (Math.floor(k / SOLID.samples) + 1 / 2) / SOLID.samples) * L.cell];
          const [turn, away] = turnTo(x, z);
          const wider = spreadAt(turn);
          const [c, v] = [Math.floor(columnAt(turn)), Math.round(L.ridge + (away / wider - b.radius) / L.step)];
          if (c >= WIDE || v < 1 || v > deep) continue;
          const high = ground[v * WIDE + c];
          if (high * wider > tall * spread) [tall, lifted, spread] = [high, L.lift > 0 && high >= crest[c] - 1, wider];
        }
        const [xa, xb, za, zb] = [x0 + i * L.cell, x0 + (i + 1) * L.cell, z0 + j * L.cell, z0 + (j + 1) * L.cell];
        const pass = Math.min(sunPass(xa, za), sunPass(xb, za), sunPass(xa, zb), sunPass(xb, zb), sunPass((xa + xb) / 2, (za + zb) / 2)) - BACK.margin;
        const blocks = Math.min(Math.round(Math.min(tall + (lifted ? L.lift : 0), b.rows - 2) * point * spread), Math.floor(pass - FOOT_Y));
        if (blocks >= SOLID.least) high[j * side + i] = FOOT_Y + blocks;
      }
    }
    return { band, field: { x0, z0, cell: L.cell, w: side, h: side, high, floor: FOOT_Y, levels: () => [], paint: () => [P.BACK_AIR, BACK_SKIN], air: 0, tops: SOLID.tops } };
  }));
  FIELDS.set(seed, made);
  return made;
}

/** how high a band's outline stands over the ground at a turn of the round (the world's heights; the foot's own height where the band is not) */
export function bandTop(band: BackBand, turn: number): number {
  const round = Math.PI * 2;
  const c = Math.floor(((((turn - BACK.from) % round) + round) % round) / BACK.point);
  return FOOT_Y + (c < WIDE ? band.high[c] : 0) * band.radius * BACK.point * spreadAt(turn);
}

/** the turn of the round a point of the ground is seen at from the middle, and how far it is */
export function turnTo(x: number, z: number): readonly [turn: number, away: number] {
  const [dx, dz] = [x - BACK.centre[0], z - BACK.centre[1]];
  return [Math.atan2(-dx, -dz), Math.hypot(dx, dz)];
}

/**
 * how high the picture of the mountains stands over a point of the ground (the ground's own height where none is): what flies there flies over this. the islands of the sea are
 * columns (farRock.ts); a band of the backdrop is a wall of its outline's height, `thick` blocks either way
 */
export function peakTop(seed: number, x: number, z: number): number {
  const bodies = backFields(seed);
  const columns = [...mountainFields(seed), ...bodies.map((b) => b.field)].reduce((most, f) => {
    const [i, j] = [Math.floor((x - f.x0) / f.cell), Math.floor((z - f.z0) / f.cell)];
    return i < 0 || j < 0 || i >= f.w || j >= f.h ? most : Math.max(most, f.high[j * f.w + i]);
  }, GROUND_TOP);
  const [turn, away] = turnTo(x, z);
  // (a band that is a body is its columns; one that is still a flat picture is a wall of its outline's height)
  return backdrop(seed).bands.reduce((most, band, n) => (bodies.some((b) => b.band === n) || Math.abs(away - band.radius * spreadAt(turn)) > BACK.thick ? most : Math.max(most, bandTop(band, turn))), columns);
}
