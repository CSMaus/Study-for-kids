import { channels } from "@/world/palette";
import { makeRng } from "@/world/rng";
import { FENCE } from "./data";
import * as P from "./palette";

/**
 * the painted sheets of the wattle fence (fence.ts), drawn the way the bark of the old stump is (stumpBark.ts): sixteen pixels to a block, the same seed the same pixels, row 0 the top.
 * `stakePixels`: the wood of a stake, `STAKE_WIDE` by `STAKE_HIGH`; its first `STAKE_CUT` rows are the light cut of its top, the rest its side (two blocks down, moss at the ground).
 * `sheetPixels`: `SHEET` by `SHEET`; its upper half is the wattle between the posts, two blocks high and four long (in each block: a painted stake in the middle, and the places of the
 * stakes that are bodies at its edges; six rows of hazel rods woven before one stake and behind the next; the rest is seen through), its lower half a hanging of ivy four blocks long.
 */

export const STAKE_WIDE = 16;
export const STAKE_CUT = 16;
export const STAKE_HIGH = 48;
export const SHEET = 64;
const BLOCK = 16;

type Rgb = readonly number[];
const sheet = (width: number, height: number) => {
  const px = new Uint8Array(width * height * 4);
  const put = (x: number, y: number, colour: Rgb, shade = 0): void => {
    if (y < 0 || y >= height) return;
    const i = (y * width + (((x % width) + width) % width)) * 4;
    for (let c = 0; c < 3; c++) px[i + c] = Math.max(0, Math.min(255, Math.round(colour[c] + shade)));
    px[i + 3] = 255;
  };
  return { px, put };
};

export function stakePixels(seed: number = FENCE.seed): Uint8Array {
  const rng = makeRng(seed + 3);
  const { px, put } = sheet(STAKE_WIDE, STAKE_HIGH);
  const [wood, dark, light, cut, ring, moss, mossLight] = [P.FENCE.stake, P.FENCE.stakeDark, P.FENCE.stakeLight, P.FENCE.cut, P.FENCE.cutRing, P.FENCE.moss, P.FENCE.mossLight].map((c) => channels(c));
  // the cut: light wood, a darker heart in each little square of it (a stake's top is one such square)
  for (let y = 0; y < STAKE_CUT; y++) for (let x = 0; x < STAKE_WIDE; x++) put(x, y, x % 4 === 1 && y % 4 === 1 ? ring : cut, (rng() - 0.5) * 14);
  // the side: the grain runs down it, a column darker or lighter than the next and broken now and then; a lighter weathered edge under the cut; moss at the ground
  for (let x = 0; x < STAKE_WIDE; x++) {
    let tone = rng() < 0.3 ? dark : rng() < 0.3 ? light : wood;
    for (let y = STAKE_CUT; y < STAKE_HIGH; y++) {
      if (rng() < 0.12) tone = rng() < 0.35 ? dark : rng() < 0.3 ? light : wood;
      put(x, y, tone, (rng() - 0.5) * 12 + (y < STAKE_CUT + 2 ? 22 : 0));
    }
    const high = 2 + Math.floor(rng() * 5);
    for (let k = 0; k < high; k++) if (rng() < 0.9 - k * 0.12) put(x, STAKE_HIGH - 1 - k, rng() < 0.4 ? mossLight : moss);
  }
  return px;
}

export function sheetPixels(seed: number = FENCE.seed): Uint8Array {
  const rng = makeRng(seed + 5);
  const { px, put } = sheet(SHEET, SHEET);
  const half = SHEET / 2;
  const [wood, dark, light, cut, moss, rod, rodLight, rodDark] = [P.FENCE.stake, P.FENCE.stakeDark, P.FENCE.stakeLight, P.FENCE.cut, P.FENCE.moss, P.FENCE.rod, P.FENCE.rodLight, P.FENCE.rodDark].map((c) => channels(c));
  /* ---------- the wattle ---------- */
  const rows = [4, 9, 14, 19, 24, 29];
  /**
   * a row of rods: three pixels thick (light above, dark below). it bows up between two stakes and down between the next two, the row under it the other way, so two rows meet and part
   * as woven rods do and the gaps between them are the shape of an eye. the odd rows pass behind the painted stake, the even ones before it
   */
  const rods = (r: number): void => {
    for (let x = 0; x < SHEET; x++) {
      const bow = Math.round(Math.sin((x / BLOCK) * Math.PI * 2 + r * Math.PI) * 1.4);
      const y = rows[r] + bow;
      const shade = (rng() - 0.5) * 12 - (r % 2 ? 10 : 0);
      put(x, y - 1, rodLight, shade);
      put(x, y, rod, shade);
      put(x, y + 1, rodDark, shade);
    }
  };
  rods(1);
  rods(3);
  rods(5);
  for (let b = 0; b < SHEET / BLOCK; b++) {
    const top = Math.floor(rng() * 3);
    for (let y = top; y < half; y++) {
      const shade = (rng() - 0.5) * 12;
      put(b * BLOCK + 7, y, y === top ? cut : light, shade);
      put(b * BLOCK + 8, y, y === top ? cut : wood, shade);
      put(b * BLOCK + 9, y, y <= top ? wood : dark, shade);
      if (y >= half - 3 && rng() < 0.7) put(b * BLOCK + 7 + Math.floor(rng() * 3), y, moss);
    }
  }
  rods(0);
  rods(2);
  rods(4);
  /* ---------- the ivy: leaves in clusters hanging from the top, thicker above; strands with a leaf to each side; a pale flower here and there ---------- */
  const leaves = [P.FENCE.ivy, P.FENCE.ivyLight, P.FENCE.ivyDark].map((c) => channels(c));
  const bloom = channels(P.FENCE.ivyBloom);
  const leaf = (x: number, y: number): void => {
    if (y >= 0 && y < half - 1) put(x, half + 1 + y, leaves[Math.floor(rng() * leaves.length)], (rng() - 0.5) * 10);
  };
  for (let n = 0; n < 34; n++) {
    const [cx, cy, rx, ry] = [3 + Math.floor(rng() * (SHEET - 6)), Math.floor(rng() * rng() * 22), 2 + Math.floor(rng() * 3), 2 + Math.floor(rng() * 3)];
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1 && rng() < 0.85) leaf(cx + x, cy + y);
  }
  for (let x = 0; x < SHEET; x++) if (rng() < 0.8) for (let y = 0; y < 2 + Math.floor(rng() * 3); y++) leaf(x, y);
  for (let n = 0; n < 9; n++) {
    let x = 2 + Math.floor(rng() * (SHEET - 4));
    const long = 12 + Math.floor(rng() * 17);
    for (let y = 0; y < long; y++) {
      leaf(x, y);
      if (y % 3 === 1) leaf(x + (y % 2 ? 1 : -1), y);
      if (y % 4 === 3) {
        leaf(x - 1, y);
        leaf(x + 1, y);
        leaf(x, y + 1);
      }
      if (rng() < 0.2) x += rng() < 0.5 ? -1 : 1;
    }
  }
  for (let n = 0; n < 7; n++) put(2 + Math.floor(rng() * (SHEET - 4)), half + 3 + Math.floor(rng() * 12), bloom);
  return px;
}
