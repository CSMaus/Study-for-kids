import type * as THREE from "three";
import { pageClock } from "../../kit/clock";
import { softSheets, type SoftKind, type SoftTune } from "../../kit/soft";
import { hallSheetSteps } from "@/look/hallSheets";
import { lookMode } from "@/look/mode";
import * as P from "./palette";

/**
 * the soft sheets of the hall (kit/soft.ts): the earth of the walls and of the vault, the trodden earth of the banks, the wet earth at the water, the moss, the bark of the roots and
 * the wood of the boards, each smooth (no pixel is seen), with its map of normals and its map of gloss. a sheet is counted once in a session and kept as bytes (counting one takes a
 * tenth of a second or two: `softWarm` counts them one at a step before the hall is shown); its textures are made once too and shared by all that draws the hall, and let go of when
 * the last who took them lets go.
 */

/** (a twin is the same earth out of another seed: softStuff.ts lays the two over one another, so the same stone is not met every two blocks of a wall) */
export type HallSoft = Extract<SoftKind, "earth-wall" | "earth-vault" | "bank" | "mud-wet" | "moss" | "bark" | "plank"> | "earth-wall-twin" | "bank-twin";
/** how strong the relief of every soft sheet of the hall is (the owner, 27.12.2026: 2.4 of the sample page) */
export const SOFT_RELIEF = 2.4;
/**
 * how many blocks a sheet covers: 2, so a block has 256 pixels of the earth and nothing of it is blurred from near; a twin a little more, so the two never repeat together; the
 * vault 4 (it is 13 blocks over the eye, and its clods are to be seen from there)
 */
const FRESH = lookMode() === "new";
/** (the sheets of the new look are laid of whole blocks, so a twin lies on the very same blocks) */
const TWIN = FRESH ? 2 : 2.6;
export const SOFT_BLOCKS: Readonly<Record<HallSoft, number>> = { "earth-wall": 2, "earth-wall-twin": TWIN, "earth-vault": 4, bank: 2, "bank-twin": TWIN, "mud-wet": 2, moss: 2, bark: 2, plank: 2 };

const [BIG, SMALL] = [512, 256];
/** the boards of a sheet of wood side by side (kit/soft.ts, `PL.planks`) */
export const PLANKS = 4;
/** a stone or wet earth shines this many times more than its smoothness alone says: the river is the light of the hall, and its glint on a stone is to be seen */
const GLOSS_GAIN = 1.2;
const BYTE = 255;
const MOST_ANISOTROPY = 4;
const QUARTER = Math.PI / 2;

const STONES = { stoneDark: P.STONE.dark, stone: P.STONE.body, stoneLight: P.STONE.light } as const;
const WALL = { ...P.EARTH, ...STONES, root: P.ROOTS.ridge } as const;
const BANK = { ...P.TRODDEN, ...STONES } as const;
/** the earth with nothing painted on it that has a form in the hall; and how many of the stones of its recipe the twin of a bank has */
const BARE: SoftTune = { stones: 0, calm: true };
/** (the trodden earth of the banks has no painted pebble: a pebble of a bank is a shape, pebbles.ts) */
const CLEAN: SoftTune = { stones: 0 };
/**
 * each sheet: which sheet of kit/soft.ts it is, its seed and its colours (all three those of the sample page the owner saw and said yes to: .local/textures/show.ts), its side in
 * pixels; `turned`: it is laid a quarter round, so its furrows run along the first way of a face
 */
const PLANS: Readonly<Record<HallSoft, { of: SoftKind; seed: number; size: number; colors: Readonly<Record<string, number>>; turned?: true; tune?: SoftTune }>> = {
  // (the earth of the walls and of the vault is calm: its grain, its clods and thin cracks. it has no painted stone and no painted root: the stones of a wall are shapes
  // (stones.ts), as its roots are (tubes.ts). the vault is the same earth in its own darker tones)
  "earth-wall": { of: "earth-wall", seed: 11, size: BIG, colors: WALL, tune: BARE },
  "earth-wall-twin": { of: "earth-wall", seed: 137, size: BIG, colors: WALL, tune: BARE },
  "earth-vault": { of: "earth-wall", seed: 23, size: BIG, colors: { ...P.VAULT, ...STONES, root: P.ROOTS.ridge }, tune: BARE },
  bank: { of: "bank", seed: 31, size: BIG, colors: BANK, tune: CLEAN },
  "bank-twin": { of: "bank", seed: 211, size: BIG, colors: BANK, tune: CLEAN },
  "mud-wet": { of: "mud-wet", seed: 47, size: SMALL, colors: { ...P.WET, ...STONES, water: P.WATER.edge } },
  moss: { of: "moss", seed: 53, size: SMALL, colors: { ...P.MOSS } },
  bark: { of: "bark", seed: 61, size: BIG, colors: { ...P.BARK }, turned: true },
  plank: { of: "plank", seed: 73, size: SMALL, colors: { ...P.BOARD } },
};
export const HALL_SOFT = Object.keys(PLANS) as HallSoft[];

/**
 * a counted sheet: its colour and its normals (four bytes to a pixel, row 0 is v = 0), its gloss (one byte), and for the wood where along each board its joint is (0 to 1). the
 * fourth byte of the colour is how matt the place is (0 a mirror, 255 matt) and the fourth of the normals how high it is: softStuff.ts reads both, and a stuff that does not is
 * not see-through, so the byte is nothing to it
 */
type Counted = { size: number; color: Uint8Array; normal: Uint8Array; gloss: Uint8Array; joints: readonly number[] };
const COUNTED = new Map<HallSoft, Counted>();
const ALPHA = 3;
const BYTES = 4;

export function softCounted(kind: HallSoft): Counted {
  const steps = countSteps(kind);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

function* countSteps(kind: HallSoft): Generator<void, Counted, void> {
  const known = COUNTED.get(kind);
  if (known) return known;
  const plan = PLANS[kind];
  // (the new look has its own sheets, counted a few rows at a step: src/look/hallSheets.ts)
  const s = FRESH ? yield* hallSheetSteps(kind) : softSheets(plan.of, plan.colors, plan.seed, plan.size, plan.tune);
  // (it was asked for whole while its rows were counted)
  const meanwhile = COUNTED.get(kind);
  if (meanwhile) return meanwhile;
  const gloss = new Uint8Array(s.size * s.size);
  for (let i = 0; i < gloss.length; i++) {
    gloss[i] = Math.min(1, (1 - s.rough[i]) * GLOSS_GAIN) * BYTE;
    s.color[i * BYTES + ALPHA] = s.rough[i] * BYTE;
    s.normal[i * BYTES + ALPHA] = s.height[i] * BYTE;
  }
  // the joint of a board is the deepest place along its middle
  const joints = Array.from({ length: PLANKS }, (_, k) => {
    const x = Math.floor(((k + 0.5) * s.size) / PLANKS);
    let low = 0;
    for (let y = 1; y < s.size; y++) if (s.height[y * s.size + x] < s.height[low * s.size + x]) low = y;
    return low / s.size;
  });
  const counted: Counted = { size: s.size, color: new Uint8Array(s.color.buffer), normal: new Uint8Array(s.normal.buffer), gloss, joints };
  COUNTED.set(kind, counted);
  return counted;
}

/** the sheets counted ahead, one at a step or a few rows of one (kit/builder.ts, `warm`): what is counted already takes no step */
export function* softWarm(): Generator<void, void, void> {
  for (const kind of HALL_SOFT) {
    if (COUNTED.has(kind)) continue;
    yield* countSteps(kind);
    yield;
  }
}

/** counting ahead: how long after a step the next is begun, in milliseconds (so the page has its frames between two: a step of the old look is a whole sheet), and whether it was asked for */
const AHEAD = { every: FRESH ? 16 : 350, asked: false };
/**
 * the sheets are counted ahead, a step in a free moment of the page and a pause after each: the hall is made in one frame when it is gone down into (walk/WalkView.tsx), and seven
 * sheets in that frame would stop the picture for a second. asked for once in a session, when the hero comes near the old stump
 */
export function softAhead(): void {
  if (AHEAD.asked) return;
  AHEAD.asked = true;
  const steps = softWarm();
  const asks = globalThis as unknown as { requestIdleCallback?: (run: () => void, o?: { timeout: number }) => number };
  const turn = (): void => {
    if (!steps.next().done) pageClock().later(free, AHEAD.every);
  };
  const free = (): void => {
    if (typeof asks.requestIdleCallback === "function") asks.requestIdleCallback(turn, { timeout: AHEAD.every });
    else turn();
  };
  free();
}

export type SoftMaps ={ map: THREE.DataTexture; normalMap: THREE.DataTexture; specularMap: THREE.DataTexture };
type Three = typeof THREE;
type Keep = <T extends { dispose(): void }>(thing: T) => T;
const SHARED = new Map<HallSoft, { maps: SoftMaps; users: number }>();

/** a face of the hall is laid by its place in the hall, this many blocks to a whole of its own places on a sheet (as the old painted bark was: sheets.ts, `BARK_BLOCKS`) */
export const SOFT_UNIT = 4;

/** how a soft sheet lies: smooth near and far, repeated, a sheet to `blocks` blocks; `turned`: a quarter round */
function lay<T extends THREE.Texture>(three: Three, t: T, blocks: number, turned: boolean): T {
  t.wrapS = t.wrapT = three.RepeatWrapping;
  t.magFilter = three.LinearFilter;
  t.minFilter = three.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = MOST_ANISOTROPY;
  t.repeat.set(SOFT_UNIT / blocks, SOFT_UNIT / blocks);
  t.rotation = turned ? QUARTER : 0;
  t.needsUpdate = true;
  return t;
}

/**
 * the three textures of a soft sheet. they are shared: `keep` is given what lets go of them. (their colour is written as it is, as every colour of the castle is: kit/library.ts,
 * `raw`; the stage of the castle shows numbers as they are written, so a sheet marked sRGB would be shown far too dark)
 */
export function softMaps(three: Three, kind: HallSoft, keep: Keep): SoftMaps {
  let shared = SHARED.get(kind);
  if (!shared) {
    const c = softCounted(kind);
    const turned = PLANS[kind].turned === true;
    const made = (bytes: Uint8Array, format: THREE.PixelFormat): THREE.DataTexture => lay(three, new three.DataTexture(bytes, c.size, c.size, format), SOFT_BLOCKS[kind], turned);
    shared = { maps: { map: made(c.color, three.RGBAFormat), normalMap: made(c.normal, three.RGBAFormat), specularMap: made(c.gloss, three.RedFormat) }, users: 0 };
    SHARED.set(kind, shared);
  }
  const mine = shared;
  mine.users++;
  keep({
    dispose: () => {
      mine.users--;
      if (mine.users > 0) return;
      Object.values(mine.maps).forEach((t) => t.dispose());
      if (SHARED.get(kind) === mine) SHARED.delete(kind);
    },
  });
  return mine.maps;
}

/** the same sheet laid another way (a quarter round or not, so many blocks to a sheet): the same picture in the card, counted and sent once */
export function softLaid(three: Three, maps: SoftMaps, keep: Keep, blocks: number, turned: boolean): SoftMaps {
  const again = (t: THREE.DataTexture): THREE.DataTexture => keep(lay(three, t.clone(), blocks, turned));
  return { map: again(maps.map), normalMap: again(maps.normalMap), specularMap: again(maps.specularMap) };
}
