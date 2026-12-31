/**
 * the sheets of the hall under the stump in the new look: warm earth in wavy layers, the trodden earth of the banks (no grid in either: laid as blocks with joints they were tiles of a bathroom, 29.12.2026), bark in clean furrows, honey boards, a moss of round
 * leaves (the sample: the burrow of the page of prototypes). each sheet is counted here as numbers: its colour, its height, how matt it is; the hall lays and lights them as it laid the
 * sheets of the old look (castle/burrow/hall/softHall.ts).
 */
export type HallSheetKind = "earth-wall" | "earth-wall-twin" | "earth-vault" | "bank" | "bank-twin" | "mud-wet" | "moss" | "bark" | "plank";
export type HallSheet = { size: number; color: Uint8Array; normal: Uint8Array; height: Float32Array; rough: Float32Array };

type Tone = readonly [number, number, number];
const tone = (hex: number): Tone => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const TAU = Math.PI * 2;
const hash = (a: number, b: number, c = 0): number => {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
};
const step = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const wrap = (n: number, m: number): number => ((n % m) + m) % m;
/** a noise that repeats after `every` cells */
function soft(x: number, y: number, every: number, seed: number): number {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [step(0, 1, x - i), step(0, 1, y - j)];
  const at = (a: number, b: number): number => hash(wrap(a, every), wrap(b, every), seed);
  return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fy) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fy;
}

/** a point of a sheet: its tone, how light it is, how high (0 to 1), how matt (0 a mirror) */
type Point = { tone: Tone; light: number; high: number; rough: number };
type Paint = (u: number, v: number) => Point;

const mix = (a: Tone, b: Tone, t: number): Tone => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * earth, with no grid and no joint in it, nor anything small and round (small clods lay over the walls like pimples): soft patches that run into one another and low swells. `layers`: so
 * many wavy layers of it lie one over another up the sheet, each standing out a little over the one below (a wall; 0 for ground that is walked on); `wet`: how much smoother its low places are
 */
const earth = (tones: readonly Tone[], seed: number, rough: number, o: { layers: number; wet?: number }): Paint => (u, v) => {
  const wide = soft(u * 3, v * 3, 3, seed);
  const mid = soft(u * 7 + wide, v * 7, 7, seed + 1);
  const fine = soft(u * 19, v * 19, 19, seed + 2);
  const grain = soft(u * 90, v * 90, 90, seed + 3) - 0.5;
  let place = step(0.25, 0.75, wide * 0.6 + mid * 0.4) * (tones.length - 1);
  let ledge = 0.5;
  if (o.layers > 0) {
    // (a layer runs into the next over a third of its height, and its edge goes up and down)
    const y = v * o.layers + 0.35 * Math.sin(u * TAU + seed) + 0.5 * (mid - 0.5);
    const j = Math.floor(y);
    const of = (n: number): number => hash(wrap(n, o.layers), 5, seed) * (tones.length - 1);
    place = (of(j) + (of(j + 1) - of(j)) * step(0.62, 1, y - j)) * 0.7 + place * 0.3;
    // (it swells toward its top and goes in softly under the next)
    ledge = step(0, 0.55, y - j) * (1 - step(0.45, 1, y - j));
  }
  const n = Math.min(tones.length - 2, Math.floor(place));
  const high = 0.3 * wide + 0.28 * mid + 0.12 * fine + 0.3 * ledge;
  return { tone: mix(tones[n], tones[n + 1], place - n), light: 0.82 + 0.28 * high + 0.07 * (fine - 0.5) + 0.07 * grain, high, rough: rough - (o.wet ?? 0) * (1 - step(0.2, 0.5, high)) };
};

const bark: Paint = (u, v) => {
  // (the furrows go up the sheet: six ridges, each wavering by itself)
  const RIDGES = 6;
  const bend = 0.16 * Math.sin(v * TAU + 1) + 0.05 * Math.sin(v * TAU * 3 + u * TAU);
  const x = u * RIDGES + bend;
  const [i, f] = [wrap(Math.floor(x), RIDGES), x - Math.floor(x)];
  const ridge = Math.sin(f * Math.PI) ** 0.7;
  const thin = 0.5 + 0.5 * Math.sin((f * 3 + 0.15 * Math.sin(v * TAU * 2 + i)) * TAU);
  const lit = step(0.55, 0.8, f) * (1 - step(0.8, 0.95, f));
  return { tone: tone(i % 2 ? 0x80431f : 0x8f4d26), light: 0.5 + 0.55 * step(0.1, 0.75, ridge) + 0.16 * lit - 0.06 * thin, high: ridge * 0.9 + thin * 0.1, rough: 0.9 };
};

const BOARDS = 4;
const plank: Paint = (u, v) => {
  const x = u * BOARDS;
  const [i, f] = [Math.floor(x), x - Math.floor(x)];
  const joint = hash(i, 3, 5);
  const along = Math.abs(wrap(v - joint + 0.5, 1) - 0.5) * BOARDS;
  const inn = Math.min(f, 1 - f, along);
  const body = step(0.02, 0.1, inn);
  const grain = Math.sin((f * 5 + 0.35 * Math.sin(v * TAU + i * 1.7) + 0.12 * Math.sin(v * TAU * 3 + i)) * TAU);
  return { tone: tone([0xe2ac6e, 0xd59c5e, 0xe8b87a, 0xdaa364][i]), light: (0.42 + 0.58 * body) * (1 + 0.07 * step(0.2, 0.9, grain) - 0.12 * step(0.6, 1, -grain)), high: body * (0.94 + 0.06 * grain), rough: 0.75 };
};

/** round leaves that lie over one another like tiles */
const moss: Paint = (u, v) => {
  const ACROSS = 8;
  let best: Point = { tone: tone(0x3f8a44), light: 0.6, high: 0, rough: 0.95 };
  for (let r = 2; r >= 0; r--) {
    const row = Math.floor(v * ACROSS) + r - 1;
    const x = u * ACROSS + (wrap(row, 2) ? 0.5 : 0);
    const i = Math.floor(x);
    const [dx, dy] = [(x - i - 0.5) / 0.56, (v * ACROSS - row - 0.35) / 0.95];
    const inn = 1 - Math.hypot(dx, dy);
    if (inn <= 0) continue;
    const luck = hash(wrap(i, ACROSS), wrap(row, ACROSS), 4);
    best = { tone: tone(luck < 0.33 ? 0x5bb050 : luck < 0.7 ? 0x6cc257 : 0x86d162), light: 0.62 + 0.42 * step(0, 0.5, inn), high: 0.3 + 0.7 * step(0, 0.5, inn), rough: 0.95 };
  }
  return best;
};

const T = (...hex: number[]): Tone[] => hex.map(tone);
const WALL = { layers: 3 };
const GROUND = { layers: 0 };
const PAINTS: Record<HallSheetKind, { size: number; deep: number; paint: Paint }> = {
  "earth-wall": { size: 512, deep: 0.08, paint: earth(T(0x6b4238, 0x7f4f3b, 0x945c3c, 0xa56a43), 3, 0.9, WALL) },
  "earth-wall-twin": { size: 512, deep: 0.08, paint: earth(T(0x654039, 0x7c4d3c, 0x945c3a, 0xa76c44), 8, 0.9, WALL) },
  "earth-vault": { size: 512, deep: 0.1, paint: earth(T(0x4e3438, 0x583a3b, 0x67433a), 5, 0.92, GROUND) },
  bank: { size: 512, deep: 0.1, paint: earth(T(0x9c7249, 0xb0845a, 0xc09668), 11, 0.88, GROUND) },
  "bank-twin": { size: 512, deep: 0.1, paint: earth(T(0x9f764d, 0xad8257, 0xbd9264), 19, 0.88, GROUND) },
  "mud-wet": { size: 256, deep: 0.08, paint: earth(T(0x573b38, 0x624338, 0x6f4d3e), 23, 0.5, { layers: 0, wet: 0.2 }) },
  moss: { size: 256, deep: 0.05, paint: moss },
  bark: { size: 512, deep: 0.05, paint: bark },
  plank: { size: 256, deep: 0.04, paint: plank },
};
/** the hall lays the relief of its sheets this many times stronger than it is told (softHall.ts, `SOFT_RELIEF`) */
const TOLD = 2.4;
const BLOCKS = 2;

/** how many points of a sheet are counted between two pauses: two or three thousandths of a second, so the picture does not stop for a sheet counted ahead */
const POINTS_PER_STEP = 4096;

export function hallSheet(kind: HallSheetKind): HallSheet {
  const steps = hallSheetSteps(kind);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** the same, a pause after every few rows */
export function* hallSheetSteps(kind: HallSheetKind): Generator<void, HallSheet, void> {
  const { size, deep, paint } = PAINTS[kind];
  const rows = Math.max(1, Math.floor(POINTS_PER_STEP / size));
  const [color, normal] = [new Uint8Array(size * size * 4), new Uint8Array(size * size * 4)];
  const [height, rough] = [new Float32Array(size * size), new Float32Array(size * size)];
  for (let y = 0; y < size; y++) {
    if (y % rows === rows - 1) yield;
    for (let x = 0; x < size; x++) {
      const n = y * size + x;
      const p = paint((x + 0.5) / size, (y + 0.5) / size);
      for (let c = 0; c < 3; c++) color[n * 4 + c] = Math.min(255, p.tone[c] * p.light);
      color[n * 4 + 3] = p.rough * 255;
      height[n] = p.high;
      rough[n] = p.rough;
    }
  }
  const slope = (deep * size) / BLOCKS / 2 / TOLD;
  for (let y = 0; y < size; y++) {
    if (y % rows === rows - 1) yield;
    for (let x = 0; x < size; x++) {
      const at =(i: number, j: number): number => height[wrap(j, size) * size + wrap(i, size)];
      const [nx, ny] = [(at(x - 1, y) - at(x + 1, y)) * slope, (at(x, y - 1) - at(x, y + 1)) * slope];
      const long = Math.hypot(nx, ny, 1);
      const n = (y * size + x) * 4;
      normal[n] = (nx / long / 2 + 0.5) * 255;
      normal[n + 1] = (ny / long / 2 + 0.5) * 255;
      normal[n + 2] = (1 / long / 2 + 0.5) * 255;
      normal[n + 3] = height[n / 4] * 255;
    }
  }
  return { size, color, normal, height, rough };
}
