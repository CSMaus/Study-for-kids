import { TILE } from "@/world/materials";
import { channels } from "@/world/palette";
import { makeRng } from "@/world/rng";
import { STUMP } from "./data";
import * as P from "./palette";

/**
 * the painted bark of the old stump: one sheet of `BARK_BLOCKS` by `BARK_BLOCKS` blocks, a tile of the world (16 pixels) to a block, laid over the trunk and the roots by where they
 * stand (stumpView.ts). it is drawn the way the log of the wood's trees is (world/materials.ts, `logSide`): a speckled body, dark furrows down it and light marks of ridges beside
 * them, a dark ring round each block; and besides, what an old stump has: its furrows break and step aside, a grey bloom lies on it in patches, and moss climbs it from the ground.
 * the same seed always gives the same pixels. row 0 is the top of the sheet; its last rows are at the ground.
 */

export const BARK_BLOCKS = 4;
export const BARK_SIDE = BARK_BLOCKS * TILE;
/** how dark the ring round each block is (the log's is 0.5: an old trunk is less of a stack of blocks) */
const RING = 0.3;

export function barkPixels(seed: number = STUMP.seed): Uint8Array {
  const rng = makeRng(seed + 7);
  const px = new Uint8Array(BARK_SIDE * BARK_SIDE * 4);
  const [bark, furrow, ridge, bloom, moss, mossLight] = [P.STUMP.bark, P.STUMP.furrow, P.STUMP.ridge, P.STUMP.bloom, P.STUMP.moss, P.STUMP.mossLight].map((c) => channels(c));
  const wrap = (v: number): number => ((v % BARK_SIDE) + BARK_SIDE) % BARK_SIDE;
  const put = (x: number, y: number, colour: readonly number[], alpha: number): void => {
    const i = (wrap(y) * BARK_SIDE + wrap(x)) * 4;
    for (let c = 0; c < 3; c++) px[i + c] = Math.round(px[i + c] * (1 - alpha) + colour[c] * alpha);
    px[i + 3] = 255;
  };
  // the body: the bark's colour, a little lighter or darker from pixel to pixel
  for (let y = 0; y < BARK_SIDE; y++) {
    for (let x = 0; x < BARK_SIDE; x++) {
      const d = (rng() - 0.5) * 16;
      put(x, y, [bark[0] + d, bark[1] + d, bark[2] + d].map((v) => Math.max(0, Math.min(255, v))), 1);
    }
  }
  // the grey bloom: soft patches, each a blot of a few pixels
  for (let n = 0; n < 9; n++) {
    const [cx, cy, rx, ry] = [Math.floor(rng() * BARK_SIDE), Math.floor(rng() * BARK_SIDE), 2 + Math.floor(rng() * 3), 3 + Math.floor(rng() * 5)];
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) if ((x * x) / (rx * rx) + (y * y) / (ry * ry) <= 1 && rng() < 0.8) put(cx + x, cy + y, bloom, 0.42);
  }
  // the furrows: three down each block, as the log has; each is broken now and then and steps a pixel aside, and a light mark of a ridge lies beside it here and there
  for (let column = 0; column < BARK_BLOCKS * 3; column++) {
    let x = Math.floor(column / 3) * TILE + 3 + (column % 3) * 4 + (rng() < 0.3 ? 1 : 0);
    for (let y = 0; y < BARK_SIDE; ) {
      const run = 4 + Math.floor(rng() * 9);
      for (let k = 0; k < run && y < BARK_SIDE; k++, y++) put(x, y, furrow, 0.78);
      if (rng() < 0.45) {
        const from = y - Math.floor(run / 2);
        for (let k = 0; k < 2 + Math.floor(rng() * 4); k++) put(x + 1, from + k, ridge, 0.75);
      }
      // the break of the furrow, and the step aside
      y += rng() < 0.5 ? 1 + Math.floor(rng() * 2) : 0;
      x += rng() < 0.35 ? (rng() < 0.5 ? -1 : 1) : 0;
    }
  }
  // the moss: thick at the ground and thinner upward, to two thirds of a block; and a patch or two higher
  for (let x = 0; x < BARK_SIDE; x++) {
    const high = 3 + Math.floor(rng() * 4) + (Math.floor(x / 9) % 2 === 0 ? 3 : 0);
    for (let k = 0; k < high; k++) if (rng() < 0.85 - k * 0.07) put(x, BARK_SIDE - 1 - k, rng() < 0.4 ? mossLight : moss, 0.88);
  }
  for (let n = 0; n < 4; n++) {
    const [cx, cy] = [Math.floor(rng() * BARK_SIDE), BARK_SIDE - 14 - Math.floor(rng() * 22)];
    // (a blot wider than high with a ragged lower edge, as moss hangs: never a figure with corners)
    const [rx, ry] = [3 + Math.floor(rng() * 3), 1 + Math.floor(rng() * 2)];
    for (let x = -rx; x <= rx; x++) {
      const drop = Math.floor(rng() * 3);
      for (let y = -ry; y <= ry + drop; y++) if ((x * x) / (rx * rx) + (Math.min(y, ry) * Math.min(y, ry)) / ((ry + 0.5) * (ry + 0.5)) <= 1) put(cx + x, cy + y, y < 0 ? mossLight : moss, 0.82);
    }
  }
  // the ring round each block
  const dark = channels(P.STUMP.furrow);
  for (let y = 0; y < BARK_SIDE; y++) for (let x = 0; x < BARK_SIDE; x++) if (x % TILE === 0 || x % TILE === TILE - 1 || y % TILE === 0 || y % TILE === TILE - 1) put(x, y, dark, RING);
  return px;
}
