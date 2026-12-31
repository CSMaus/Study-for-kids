import * as THREE from "three";
import { STONES, type Faces } from "./masonry";

/**
 * the beds round a fountain of the castle: four arcs of dark earth in a border of single hewn stones, as the beds of the village have (beds.ts, where they are straight), with a way between
 * each two of them to the water. the bunches of flowers stand in them as models; the hero walks over them as over the beds of the village
 */

type V = [number, number, number];
export type RoundBed = { at: readonly [number, number, number]; from: number; to: number };

const QUARTER = Math.PI / 2;
/** a bed ends this far (in radians) from the way to the water */
const WAY = 0.15;
const EARTH = [new THREE.Color(0x6f4b34), new THREE.Color(0x7a543a)] as const;
const EARTH_HIGH = 0.1;
const STONE = { long: 0.36, wide: 0.2, highs: [0.17, 0.2, 0.23], gap: 0.025 } as const;
const CUTS = 12;

const hash = (n: number): number => {
  const s = Math.sin(n * 12.9898 + 4.1) * 43758.5453;
  return s - Math.floor(s);
};

export function layRoundBeds(faces: Faces, bed: RoundBed): void {
  const [cx, cy, cz] = bed.at;
  const on = (r: number, a: number, y: number): V => [cx + Math.cos(a) * r, cy + y, cz + Math.sin(a) * r];
  let n = 0;
  /** a stone of the border: its middle, the way it lies along (an angle on the ground), how long it is */
  const stone = (x: number, z: number, along: number, long: number): void => {
    const high = STONE.highs[Math.floor(hash(n) * STONE.highs.length)];
    const [ux, uz] = [Math.cos(along), Math.sin(along)];
    faces.box((u, v, w): V => [x + ux * u - uz * w, cy + v, z + uz * u + ux * w], 0, high / 2, 0, long - STONE.gap, high, STONE.wide, STONES[Math.floor(hash(n + 0.5) * STONES.length)]);
    n++;
  };
  for (let q = 0; q < 4; q++) {
    const [a0, a1] = [q * QUARTER + WAY, (q + 1) * QUARTER - WAY];
    for (let k = 0; k < CUTS; k++) {
      const [s, e] = [a0 + ((a1 - a0) * k) / CUTS, a0 + ((a1 - a0) * (k + 1)) / CUTS];
      faces.quad(on(bed.from, s, EARTH_HIGH), on(bed.from, e, EARTH_HIGH), on(bed.to, e, EARTH_HIGH), on(bed.to, s, EARTH_HIGH), EARTH[k % 2]);
    }
    for (const r of [bed.from, bed.to]) {
      const many = Math.round(((a1 - a0) * r) / STONE.long);
      for (let k = 0; k < many; k++) {
        const a = a0 + ((a1 - a0) * (k + 0.5)) / many;
        stone(cx + Math.cos(a) * r, cz + Math.sin(a) * r, a + QUARTER, ((a1 - a0) * r) / many);
      }
    }
    for (const a of [a0, a1]) {
      const many = Math.max(1, Math.round((bed.to - bed.from - STONE.wide) / STONE.long));
      const long = (bed.to - bed.from - STONE.wide) / many;
      for (let k = 0; k < many; k++) {
        const r = bed.from + STONE.wide / 2 + (k + 0.5) * long;
        stone(cx + Math.cos(a) * r, cz + Math.sin(a) * r, a, long);
      }
    }
  }
}
