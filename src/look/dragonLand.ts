import * as THREE from "three";
import { Faces } from "./masonry";
import { block, drawnOver, tone } from "./ridge";

/**
 * the ground of the settlement of the dragons in the new look: terraces of big soft-edged blocks, warm and cool stone by turns, lighter tops, snow with hanging tongues on the ridge, and a
 * paving of honey stones in the court and on the road (the sample: the settlement on the page of prototypes). only what can be seen is laid.
 */

// (a tone lighter than on the page: the front of the settlement looks east and lies in the shade for the most of the day)
const WARM = { side: [tone(0xf0d8bb), tone(0xdcc2a4)], top: tone(0xf8ecd9) };
const COOL = { side: [tone(0xc4cee4), tone(0xabb6d0)], top: tone(0xe0e7f4) };
const PAVING = [tone(0xe9b070), tone(0xf3c486), tone(0xdfa364)];
const SNOW = tone(0xffffff);

const CAP = 0.2;
const PAVED = { sunk: 0.1, over: 0.05, share: 0.72 } as const;
const HANG = { out: 0.05, wide: 0.3, deep: [0.15, 0.5] } as const;

const hash = (a: number, b: number, c = 0): number => {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

/** how deep behind the faces of the blocks the dark heart lies, and how far it goes into a block beside */
const HEART = { deep: 0.085, into: 0.12 } as const;
const DARK = { warm: tone(0x9c8468), cool: tone(0x747f9a) };
/**
 * the heart of a block: plain faces a little behind its own, drawn into the blocks beside, so nothing is seen through the seams between two blocks. where a side is open the heart ends
 * before it and never comes out of the stone
 */
function heart(f: Faces, x: number, z: number, y0: number, y1: number, colour: THREE.Color, open: readonly boolean[], capped: boolean): void {
  const { deep, into } = HEART;
  const [a, b, c, d] = [open[0] ? x + deep : x - into, open[1] ? x + 1 - deep : x + 1 + into, open[2] ? z + deep : z - into, open[3] ? z + 1 - deep : z + 1 + into];
  const top = capped ? y1 - deep : y1;
  if (capped) f.quad([a, top, d], [b, top, d], [b, top, c], [a, top, c], colour);
  if (open[0]) f.quad([a, y0, c], [a, y0, d], [a, top, d], [a, top, c], colour);
  if (open[1]) f.quad([b, y0, d], [b, y0, c], [b, top, c], [b, top, d], colour);
  if (open[2]) f.quad([b, y0, c], [a, y0, c], [a, top, c], [b, top, c], colour);
  if (open[3]) f.quad([a, y0, d], [b, y0, d], [b, top, d], [a, top, d], colour);
}

export type Land = {
  /** the ground in whole blocks: from x0 to x1 and from z0 to z1 */
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  high: (x: number, z: number) => number;
  /** whether a block of the plain ground may be paved */
  paved: (x: number, z: number) => boolean;
  snowFrom: number;
};

export function dragonLandGeometry(land: Land, ground: number): THREE.BufferGeometry {
  const f = new Faces();
  for (let x = land.x0; x < land.x1; x++) {
    for (let z = land.z0; z < land.z1; z++) {
      const at = (dx: number, dz: number): number => land.high(x + 0.5 + dx, z + 0.5 + dz);
      const high = at(0, 0);
      if (high <= 0) {
        if (land.paved(x + 0.5, z + 0.5) && hash(x, z, 4) < PAVED.share) block(f, x, x + 1, ground - PAVED.sunk, ground + PAVED.over, z, z + 1, PAVING[Math.floor(hash(x, z, 5) * PAVING.length)], 0.05);
        continue;
      }
      const around = [at(-1, 0), at(1, 0), at(0, -1), at(0, 1)] as const;
      const low = Math.max(0, Math.min(high, ...around));
      const sunny = (((z + Math.floor(x / 3)) % 5) + 5) % 5 < 3;
      const stone = sunny ? WARM : COOL;
      // the courses are whole blocks counted from the ground; the top one has a lighter cap
      for (let y = Math.min(Math.floor(low), Math.ceil(high) - 1); y < high; y++) {
        const top = Math.min(high, y + 1);
        const last = top === high;
        const open = around.map((h) => h < top) as [boolean, boolean, boolean, boolean];
        const to = last ? top - CAP : top;
        // (it begins under the course, so the seam at the foot of a wall on a terrace is closed too)
        heart(f, x, z, ground + y - HEART.into, ground + top, sunny ? DARK.warm : DARK.cool, open, last);
        if (open.some(Boolean)) block(f, x, x + 1, ground + y - (y === 0 ? 0.1 : 0), ground + to, z, z + 1, stone.side[y % 2], 0.07, open);
        if (!last) continue;
        const snowy = high >= land.snowFrom;
        block(f, x, x + 1, ground + to, ground + top, z, z + 1, snowy ? SNOW : stone.top, 0.06, open);
        if (!snowy) continue;
        open.forEach((free, side) => {
          if (!free) return;
          for (let k = 0; k < 3; k++) {
            const [mid, half] = [(k + 0.5) / 3, HANG.wide / 2];
            const foot = ground + to - (HANG.deep[0] + (HANG.deep[1] - HANG.deep[0]) * hash(x * 3 + k, z, side));
            if (side < 2) {
              const face = side === 0 ? x - HANG.out : x + 1;
              block(f, face, face + HANG.out, foot, ground + to, z + mid - half, z + mid + half, SNOW, 0.02);
            } else {
              const face = side === 2 ? z - HANG.out : z + 1;
              block(f, x + mid - half, x + mid + half, foot, ground + to, face, face + HANG.out, SNOW, 0.02);
            }
          }
        });
      }
    }
  }
  return drawnOver(f.geometry());
}
