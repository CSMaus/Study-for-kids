import * as THREE from "three";
import * as P from "../palette";
import type { Item } from "../types";
import { hs } from "./hash";
import { raw } from "./library";
import { M } from "./materials";

/**
 * leaves and flowers of the new look, laid of real folded faces with a colour at each corner. the greenhouse makes its plants of them (rooms/greenhouse/softPlants.ts), and in every room
 * the green boxes of a pot, a vase, a planter or a bundle of herbs are drawn as heads of leaves that fill the same boxes, with a flower in the place of each small block of a bloom.
 */

export type P3 = readonly [number, number, number];
export const TURN = Math.PI * 2;
/** the angle between two leaves that follow one another on a stem or a ball: they never lie in rows */
export const GOLDEN = Math.PI * (3 - Math.sqrt(5));

export const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: P3): P3 => {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};
/** a way out from the stem: round by `turn`, up by `up` (−1 down, 0 level, 1 straight up) */
export const way = (turn: number, up: number): P3 => {
  const flat = Math.sqrt(Math.max(0, 1 - up * up));
  return [Math.cos(turn) * flat, up, Math.sin(turn) * flat];
};

/** how a leaf is made: how wide against its length, how far its middle is folded up, how far its tip hangs */
export type Cut = { wide: number; fold: number; hang: number };
export const LEAF: Cut = { wide: 0.5, fold: 0.1, hang: 0.12 };
const PETAL: Cut = { wide: 0.75, fold: 0.06, hang: -0.1 };
export type Hues = { foot: number; tip: number };
export const DARK: Hues = { foot: P.LEAF_DEEP, tip: P.LEAF };
export const FRESH: Hues = { foot: P.LEAF, tip: P.LEAF_LIGHT };

export class Shape {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly colour: number[] = [];

  /** a triangle with the light it takes (`toward`) and a colour at each corner; it is laid so that its face looks the way of its light */
  face(a: P3, b: P3, c: P3, toward: P3, hues: readonly [number, number, number]): void {
    const n = cross(add(b, a, -1), add(c, a, -1));
    const turned = n[0] * toward[0] + n[1] * toward[1] + n[2] * toward[2] < 0;
    const corners = turned ? [a, c, b] : [a, b, c];
    const tones = turned ? [hues[0], hues[2], hues[1]] : hues;
    corners.forEach((p, i) => {
      this.position.push(...p);
      this.normal.push(...toward);
      const tone = raw(tones[i]);
      this.colour.push(tone.r, tone.g, tone.b);
    });
  }

  /** a leaf from its foot along `dir`: four faces, folded along the middle; `light` is the way the plant looks there, so leaves side by side are lit as one soft head */
  leaf(foot: P3, dir: P3, long: number, cut: Cut, hues: Hues, light: P3): void {
    const across = unit(cross(dir, Math.abs(dir[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]));
    const up = unit(cross(across, dir));
    const middle = add(add(foot, dir, long * 0.45), up, long * cut.fold);
    const tip = add(add(foot, dir, long), [0, -1, 0], long * cut.hang);
    for (const side of [-1, 1]) {
      const edge = add(add(foot, dir, long * 0.42), across, (side * long * cut.wide) / 2);
      const lit = unit(add(light, across, side * 0.35));
      this.face(foot, edge, middle, lit, [hues.foot, hues.tip, hues.foot]);
      this.face(middle, edge, tip, lit, [hues.foot, hues.tip, hues.tip]);
    }
  }

  /** a thin stem of three sides */
  stem(from: P3, to: P3, thick: number, hue: number): void {
    const dir = unit(add(to, from, -1));
    const side = unit(cross(dir, Math.abs(dir[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]));
    const other = cross(dir, side);
    const round = [0, 1, 2].map((k): P3 => add([side[0] * Math.cos((k * TURN) / 3), side[1] * Math.cos((k * TURN) / 3), side[2] * Math.cos((k * TURN) / 3)], other, Math.sin((k * TURN) / 3)));
    round.forEach((a, k) => {
      const b = round[(k + 1) % 3];
      const out = unit(add(a, b));
      const [a0, b0, a1, b1] = [add(from, a, thick), add(from, b, thick), add(to, a, thick), add(to, b, thick)];
      this.face(a0, b0, b1, out, [hue, hue, hue]);
      this.face(a0, b1, a1, out, [hue, hue, hue]);
    });
  }

  /** a ball of eight or more faces: the dark heart of a crown, a fruit, the middle of a flower */
  ball(at: P3, size: P3, hue: number, detail = 0): void {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const { position } = g.attributes;
    const corner = (i: number): P3 => [at[0] + position.getX(i) * size[0], at[1] + position.getY(i) * size[1], at[2] + position.getZ(i) * size[2]];
    for (let i = 0; i < position.count; i += 3) {
      const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)];
      const middle = add(add(a, b), c);
      this.face(a, b, c, unit([middle[0] / 3 - at[0], middle[1] / 3 - at[1], middle[2] / 3 - at[2]]), [hue, hue, hue]);
    }
    g.dispose();
  }

  /** a flower of five petals that looks along `dir` */
  bloom(at: P3, dir: P3, size: number, petals: number, heart: number): void {
    const side = unit(cross(dir, Math.abs(dir[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]));
    const other = cross(dir, side);
    for (let k = 0; k < 5; k++) {
      const [c, s] = [Math.cos((k * TURN) / 5), Math.sin((k * TURN) / 5)];
      const out = unit(add([side[0] * c + other[0] * s, side[1] * c + other[1] * s, side[2] * c + other[2] * s], dir, 0.3));
      this.leaf(at, out, size, PETAL, { foot: petals, tip: petals }, dir);
    }
    this.ball(add(at, dir, size * 0.14), [size * 0.24, size * 0.24, size * 0.24], heart);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.colour, 3));
    return g;
  }
}

/** leaves laid over a ball as the scales of a cone lie: each goes down along the ball, to one side, and stands off it a little, so the leaves cover the heart from above too */
export function head(s: Shape, middle: P3, round: P3, many: number, long: number, seed: number): void {
  for (let n = 0; n < many; n++) {
    const up = 1 - (2 * (n + 1 / 2)) / many;
    const turn = n * GOLDEN;
    const out = way(turn, up);
    const at: P3 = [middle[0] + out[0] * round[0], middle[1] + out[1] * round[1], middle[2] + out[2] * round[2]];
    const down: P3 = [Math.cos(turn) * up, -Math.sqrt(1 - up * up), Math.sin(turn) * up];
    const aside: P3 = [-Math.sin(turn), 0, Math.cos(turn)];
    const dir = unit(add(add([out[0] * 0.6, out[1] * 0.6, out[2] * 0.6], down, 0.75), aside, hs(n, seed) * 1.4 - 0.7));
    s.leaf(at, dir, long * (0.85 + 0.35 * hs(n, seed + 1)), LEAF, hs(n, seed + 2) > 0.45 ? FRESH : DARK, out);
  }
}

/* ---------- the pots and vases of the rooms ---------- */

type Box = Extract<Item, { kind: "box" }>;
/** the things of a room whose green boxes are leaves, by the name the room gives them (`plant.2`, `vase.0`); a green toy or a green cushion is none of them */
const PLANTS = /^(sink-plants|herbs|carrots|bowl|basket|planter|vase|plant|flower)(\.|$)/;
/** a leaf against the least side of its box, and the shortest and longest leaf; how many leaves cover a ball of one block of surface when each is one long */
const HEAD = { share: 0.42, least: 0.05, most: 0.19, cover: 3.6, fewest: 12, many: 130 } as const;
/** a block of a flower is a small one with near equal sides; the size of its petals against it; a grain on top of it is its heart and is not drawn again */
const FLOWER = { most: 0.32, even: 0.6, petal: 0.62, grain: 0.09 } as const;

const even = (size: P3): boolean => Math.max(...size) <= FLOWER.most && Math.min(...size) >= FLOWER.even * Math.max(...size);
const within = (a: Box, b: Box): boolean => Math.abs(a.at[0] - b.at[0]) < 0.05 && Math.abs(a.at[2] - b.at[2]) < 0.05 && Math.abs(a.at[1] - b.at[1] - b.size[1]) < 0.05;

/** the boxes of a room that are leaves and flowers in the new look, told by the thing they stand in */
export function plantBoxes(items: readonly Item[]): { leaves: Box[]; blooms: Box[]; grains: Box[] } {
  const boxes = items.filter((it): it is Box => it.kind === "box" && PLANTS.test(it.part));
  const leaves = boxes.filter((b) => b.mat.id === M.leaf.id);
  const green = new Set(leaves.map((b) => b.part));
  const blooms = boxes.filter((b) => green.has(b.part) && /pink|white/i.test(b.mat.id) && even(b.size));
  const grains = boxes.filter((b) => Math.max(...b.size) <= FLOWER.grain && blooms.some((f) => f.part === b.part && within(b, f)));
  return { leaves, blooms, grains };
}

/** the leaves and the flowers of boxes as one shape; every leaf stays in the box it is made for, but for a tip */
export function foliage(leaves: readonly Box[], blooms: readonly Box[]): THREE.BufferGeometry {
  const s = new Shape();
  const longOf = (b: Box): number => Math.min(HEAD.most, Math.max(HEAD.least, Math.min(...b.size) * HEAD.share));
  const halfOf = (b: Box): P3 => {
    const [x, y, z] = b.size.map((v) => Math.max(v * 0.2, v / 2 - longOf(b) * 0.45));
    return [x, y, z];
  };
  const middleOf = (b: Box): P3 => [b.at[0], b.at[1] + b.size[1] / 2, b.at[2]];
  leaves.forEach((b, i) => {
    const [long, half, middle] = [longOf(b), halfOf(b), middleOf(b)];
    const [x, y, z] = half;
    const skin = (4 * Math.PI * (x * y + x * z + y * z)) / 3;
    const many = Math.round(Math.min(HEAD.many, Math.max(HEAD.fewest, (HEAD.cover * skin) / (long * long))));
    s.ball(middle, [x * 0.88, y * 0.88, z * 0.88], P.LEAF_DEEP, 1);
    head(s, middle, half, many, long, i * 7 + 5);
  });
  // each flower sits on the leaves nearest to it, where its block stood over them, and is turned a little to the middle of the room, where it is looked at from
  const seat = new Map<Box, Box[]>();
  const apart = (a: Box, b: Box): number => Math.hypot(...add(middleOf(a), middleOf(b), -1));
  for (const b of blooms) {
    const own = leaves.filter((l) => l.part === b.part).reduce((best, l) => (apart(l, b) < apart(best, b) ? l : best));
    seat.set(own, [...(seat.get(own) ?? []), b]);
  }
  for (const [own, list] of seat) {
    const [half, middle] = [halfOf(own), middleOf(own)];
    const room = unit([-middle[0], 0, -middle[2]]);
    for (const b of list) {
      const from = unit(add(middleOf(b), middle, -1));
      // (a head that has one flower is given two more beside it: one alone is lost among the leaves)
      const ways = list.length > 1 ? [from] : [0, 1, -1].map((k) => unit(add(way(Math.atan2(room[2], room[0]) + k * 1.1, 0.75 - 0.3 * Math.abs(k)), from, 0.25)));
      for (const w of ways) {
        const out = unit([w[0] / half[0], w[1] / half[1], w[2] / half[2]]);
        const reach = 1 / Math.hypot(w[0] / half[0], w[1] / half[1], w[2] / half[2]) + longOf(own) * 0.55;
        s.bloom(add(middle, w, reach), unit(add(out, room, 0.5)), Math.max(...b.size) * FLOWER.petal, /white/i.test(b.mat.id) ? P.WHITE : P.PINK, P.BLOOM_HEART);
      }
    }
  }
  return s.geometry();
}
