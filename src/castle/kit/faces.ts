import type { Body, FlatShape, Item, Layer, Solid } from "../types";
import { boxBody, solidsOf } from "./builder";

/**
 * the faces of what a room places, and the two checks of the flicker class (90-ACCEPTANCE.md, section 5): two faces that look the same way, lie in one
 * plane and share an area shimmer when the camera moves; two solids of different things that enter one another more than a little are one thing
 * pushed into another. the world's own helper lives inside its test and does not see what the castle has (round tops, rugs, pictures, fog, glass),
 * so the castle has this one. it reads the record of the builder, with no three.js, so a test runs it for every room in every state of its layers.
 */

export type Axis = "x" | "y" | "z";
/** a face: the plane `axis = at`, the way it looks, and the ranges it covers on the other two axes (for y: x and z; for x: y and z; for z: x and y) */
export type Face = {
  axis: Axis;
  dir: 1 | -1;
  at: number;
  a: readonly [number, number];
  b: readonly [number, number];
  part: string;
  layer: Layer;
  /** a flat face that has a name beyond the part (a rug, a picture): only for the words of a finding */
  what: string;
  /** a round face (a disc or a ring): the middle on the plane, the radius and the inner radius */
  round?: { ca: number; cb: number; radius: number; inner: number };
  /**
   * the face is laid on what is behind it by addition and writes no depth (a patch of light): it is set by how the thing is placed, never by its name. two such
   * faces do not shimmer one against the other, whatever they share; against a face that writes depth they are checked as any other
   */
  adds?: true;
};

/** how near two planes are called one, and the least common area that makes them flicker: the numbers of the pack */
export const SAME_PLANE = 0.01;
export const SHARED_AREA = 0.05;
/** the noise of the sums of floats, below which two gaps are the same */
const FLOAT_NOISE = 1e-9;
/** how deep two solids of different things may enter one another */
export const ENTER_MOST = 0.02;
/** the number of strips a disc is cut into to find the area it shares with a rectangle */
const STRIPS = 48;

const SIDES: readonly (1 | -1)[] = [1, -1];

function boxFaces(min: readonly number[], max: readonly number[], part: string, layer: Layer, what: string): Face[] {
  const out: Face[] = [];
  const axes: readonly Axis[] = ["x", "y", "z"];
  const others: Record<Axis, readonly [number, number]> = { x: [1, 2], y: [0, 2], z: [0, 1] };
  axes.forEach((axis, k) => {
    const [i, j] = others[axis];
    for (const dir of SIDES) out.push({ axis, dir, at: dir === 1 ? max[k] : min[k], a: [min[i], max[i]], b: [min[j], max[j]], part, layer, what });
  });
  return out;
}

/** the face of a flat shape, as the faces it shows: one for each side that is seen */
export function flatFaces(shape: FlatShape, part: string, layer: Layer, what: string): Face[] {
  const adds = shape.adds ? { adds: true as const } : {};
  if (shape.shape === "rect") return shape.facing.map((dir) => ({ axis: shape.axis, dir, at: shape.at, a: shape.a, b: shape.b, part, layer, what, ...adds }));
  const [x, y, z] = shape.at;
  const r = shape.radius;
  return shape.facing.map((dir) => ({ axis: "y" as const, dir, at: y, a: [x - r, x + r] as const, b: [z - r, z + r] as const, part, layer, what, round: { ca: x, cb: z, radius: r, inner: shape.inner }, ...adds }));
}

/** a plane turned about the vertical by `turn` radians, as its middle, its width and its height give it: which axis it lies across and which way it looks */
function turnedPlane(at: readonly [number, number, number], turn: number, w: number, h: number, part: string, layer: Layer, what: string, both = false): Face[] {
  const nx = Math.sin(turn);
  const nz = Math.cos(turn);
  const alongX = Math.abs(nx) > Math.abs(nz);
  const dir: 1 | -1 = (alongX ? nx : nz) >= 0 ? 1 : -1;
  const [x, y, z] = at;
  const face: Face = alongX
    ? { axis: "x", dir, at: x, a: [y - h / 2, y + h / 2], b: [z - w / 2, z + w / 2], part, layer, what }
    : { axis: "z", dir, at: z, a: [x - w / 2, x + w / 2], b: [y - h / 2, y + h / 2], part, layer, what };
  return both ? [face, { ...face, dir: (dir === 1 ? -1 : 1) as 1 | -1 }] : [face];
}

/** every face the record has: those of every box, of the rugs, pictures, fog, glass and patches of light, and of the flat shapes a thing of its own names */
export function facesOf(items: readonly Item[]): Face[] {
  const out: Face[] = [];
  for (const it of items) {
    if (it.kind === "box") {
      const b = boxBody(it);
      // the box says where it stands and how large it is, so a finding can be traced to the line that placed it
      const at = [0, 1, 2].map((k) => ((b.min[k] + b.max[k]) / 2).toFixed(2)).join(",");
      const size = [0, 1, 2].map((k) => (b.max[k] - b.min[k]).toFixed(2)).join("x");
      out.push(...boxFaces(b.min, b.max, it.part, it.layer, `box@${at} ${size}`));
    } else if (it.kind === "chest") {
      for (const s of solidsOf([it])) if (s.body.shape === "box") out.push(...boxFaces(s.body.min, s.body.max, it.part, it.layer, "chest"));
    } else if (it.kind === "carpet") {
      const [x, y, z] = it.at;
      out.push({ axis: "y", dir: 1, at: y, a: [x - it.size[0] / 2, x + it.size[0] / 2], b: [z - it.size[1] / 2, z + it.size[1] / 2], part: it.part, layer: it.layer, what: "carpet" });
    } else if (it.kind === "picture") out.push(...turnedPlane(it.at, it.turn, it.size[0], it.size[1], it.part, it.layer, "picture"));
    else if (it.kind === "cloth") out.push(...turnedPlane(it.at, it.turn, it.size[0], it.size[1], it.part, it.layer, "cloth", true));
    else if (it.kind === "fog") {
      const [x, y, z] = it.at;
      // the back plane and the two planes in front of it, as fogDoor lays them
      for (const o of [0, 0.28, 0.56]) out.push(...turnedPlane([x + Math.sin(it.turn) * o, y, z + Math.cos(it.turn) * o], it.turn, it.size[0], it.size[1], it.part, it.layer, "fog"));
    } else if (it.kind === "window") {
      const [w, h] = it.size;
      const along = it.centre;
      // the glass stands 0.04 in front of the wall, and the patch of daylight lies on the floor in front of it
      if (it.axis === "z") out.push({ axis: "z", dir: it.dir, at: it.pos + it.dir * GLASS_OFFSET, a: [along - w / 2, along + w / 2], b: [it.sill, it.sill + h], part: it.part, layer: it.layer, what: "glass" });
      else out.push({ axis: "x", dir: it.dir, at: it.pos + it.dir * GLASS_OFFSET, a: [it.sill, it.sill + h], b: [along - w / 2, along + w / 2], part: it.part, layer: it.layer, what: "glass" });
      if (it.sill < PATCH_SILL) {
        const ahead = it.pos + it.dir * PATCH_REACH;
        out.push(
          it.axis === "z"
            ? { axis: "y", dir: 1, at: PATCH_HEIGHT, a: [along - w / 2, along + w / 2], b: [ahead - PATCH_DEPTH / 2, ahead + PATCH_DEPTH / 2], part: it.part, layer: it.layer, what: "daylight", adds: true }
            : { axis: "y", dir: 1, at: PATCH_HEIGHT, a: [ahead - PATCH_DEPTH / 2, ahead + PATCH_DEPTH / 2], b: [along - w / 2, along + w / 2], part: it.part, layer: it.layer, what: "daylight", adds: true },
        );
      }
    } else if (it.kind === "custom") for (const f of it.flats) out.push(...flatFaces(f, it.part, it.layer, "flat"));
  }
  return out;
}

/** how far the glass of a window stands in front of its wall, how high the patch of light lies, how far in front of the wall, how deep it is, and the sill under which a window has one */
export const GLASS_OFFSET = 0.04;
export const PATCH_HEIGHT = 0.012;
export const PATCH_REACH = 1.75;
export const PATCH_DEPTH = 3.4;
export const PATCH_SILL = 2;

/** the area two faces of one plane share; a round face against a rectangle is counted by strips */
export function sharedArea(f: Face, g: Face): number {
  const w = Math.min(f.a[1], g.a[1]) - Math.max(f.a[0], g.a[0]);
  const h = Math.min(f.b[1], g.b[1]) - Math.max(f.b[0], g.b[0]);
  if (w <= 0 || h <= 0) return 0;
  if (!f.round && !g.round) return w * h;
  // a round face is a disc less its inner circle; both are cut into strips along the first axis and the length each strip shares is added up
  const x0 = Math.max(f.a[0], g.a[0]);
  const step = w / STRIPS;
  const clip: readonly [number, number] = [Math.max(f.b[0], g.b[0]), Math.min(f.b[1], g.b[1])];
  let area = 0;
  for (let i = 0; i < STRIPS; i++) area += step * lengthAt(f, g, x0 + (i + 0.5) * step, clip);
  return area;
}

/** the length along the second axis that two faces both cover at x, inside the range both have */
function lengthAt(f: Face, g: Face, x: number, clip: readonly [number, number]): number {
  const spans = (face: Face): [number, number][] => {
    if (!face.round) return [[Math.max(face.b[0], clip[0]), Math.min(face.b[1], clip[1])]];
    const dx = x - face.round.ca;
    const out2 = face.round.radius * face.round.radius - dx * dx;
    if (out2 <= 0) return [];
    const half = Math.sqrt(out2);
    const inner2 = face.round.inner * face.round.inner - dx * dx;
    const ring: [number, number][] =
      face.round.inner > 0 && inner2 > 0
        ? [
            [face.round.cb - half, face.round.cb - Math.sqrt(inner2)],
            [face.round.cb + Math.sqrt(inner2), face.round.cb + half],
          ]
        : [[face.round.cb - half, face.round.cb + half]];
    return ring.map(([lo, hi]): [number, number] => [Math.max(lo, clip[0]), Math.min(hi, clip[1])]);
  };
  let total = 0;
  for (const p of spans(f)) for (const q of spans(g)) total += Math.max(0, Math.min(p[1], q[1]) - Math.max(p[0], q[0]));
  return total;
}

export type Flicker = { first: string; second: string; at: number; axis: Axis; dir: 1 | -1; area: number; layer: Layer; where: readonly [number, number] };

/** how near in front of a face another that looks back at it must lie to hide it: a face against a wall or a floor is not seen, though it may lie a hair off it */
export const HIDDEN_BY = 0.05;
/** the samples across each side of the area two faces share, to find how much of it is seen */
const SAMPLES = 8;

/** whether a point of the plane of a face lies on the face (a rectangle, or a disc less its inner circle) */
function covers(h: Face, a: number, b: number): boolean {
  if (a < h.a[0] || a > h.a[1] || b < h.b[0] || b > h.b[1]) return false;
  if (!h.round) return true;
  const d = Math.hypot(a - h.round.ca, b - h.round.cb);
  return d <= h.round.radius && d >= h.round.inner;
}

/**
 * the pairs of faces that look one way, lie within 0.01 of one plane and share more than 0.05 of area that is seen. a place is not seen when another face
 * that looks back at it lies in front of it within 0.05: the underside of a thing that stands on the floor, a face that is pressed to a wall. `least` is the common area that counts: the
 * pack's 0.05 for the whole room, a smaller one for the thin parts of a place that is looked at from very near (the rail of the gallery, 0.1 thick).
 */
export function flickering(faces: readonly Face[], least: number = SHARED_AREA): Flicker[] {
  const out: Flicker[] = [];
  const byPlane = new Map<string, number[]>();
  faces.forEach((f, i) => {
    const key = `${f.axis}${f.dir}`;
    byPlane.set(key, [...(byPlane.get(key) ?? []), i]);
  });
  const hidden = (f: Face, a: number, b: number): boolean =>
    // the camera never goes below the floor, so what looks down from the floor's height or lower is not seen
    (f.axis === "y" && f.dir === -1 && f.at <= HIDDEN_BY) ||
    (byPlane.get(`${f.axis}${-f.dir}`) ?? []).some((n) => {
      const h = faces[n];
      const ahead = (h.at - f.at) * f.dir;
      return ahead >= -SAME_PLANE && ahead <= HIDDEN_BY && covers(h, a, b);
    });
  for (const list of byPlane.values()) {
    list.sort((p, q) => faces[p].at - faces[q].at);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const f = faces[list[i]];
        const g = faces[list[j]];
        // 0.01 apart is not one plane: a gap of exactly 0.01 of the prototype may come out a hair under it in the sums of floats
        if (g.at - f.at >= SAME_PLANE - FLOAT_NOISE) break;
        // two planes that add and write no depth lie one over the other without a fight for the pixel: the sum is the same in either order
        if (f.adds && g.adds) continue;
        const area = sharedArea(f, g);
        if (area <= least) continue;
        // how much of the shared area is seen: sampled across it, a point counting when both faces are on it and nothing hides it
        const a0 = Math.max(f.a[0], g.a[0]);
        const a1 = Math.min(f.a[1], g.a[1]);
        const b0 = Math.max(f.b[0], g.b[0]);
        const b1 = Math.min(f.b[1], g.b[1]);
        let on = 0;
        let seen = 0;
        for (let p = 0; p < SAMPLES; p++) {
          for (let q = 0; q < SAMPLES; q++) {
            const a = a0 + ((p + 0.5) * (a1 - a0)) / SAMPLES;
            const b = b0 + ((q + 0.5) * (b1 - b0)) / SAMPLES;
            if (!covers(f, a, b) || !covers(g, a, b)) continue;
            on++;
            if (!hidden(f, a, b) && !hidden(g, a, b)) seen++;
          }
        }
        const visible = on > 0 ? (area * seen) / on : 0;
        if (visible > least) out.push({ first: `${f.part}/${f.what}`, second: `${g.part}/${g.what}`, at: f.at, axis: f.axis, dir: f.dir, area: visible, layer: f.layer, where: [(a0 + a1) / 2, (b0 + b1) / 2] });
      }
    }
  }
  return out;
}

export type Entering = { first: string; second: string; depth: number };

/** a solid as the box it fills; a round post is the box round it */
function boxOf(b: Body): { min: readonly number[]; max: readonly number[] } {
  if (b.shape === "box") return b;
  return { min: [b.at[0] - b.radius, b.at[1], b.at[2] - b.radius], max: [b.at[0] + b.radius, b.at[1] + b.height, b.at[2] + b.radius] };
}

/** the pairs of solids of different things that enter one another deeper than 0.02 on every axis, except the pairs the list names ("a|b" in any order) */
export function entering(solids: readonly Solid[], allowed: ReadonlySet<string> = new Set()): Entering[] {
  const out: Entering[] = [];
  const boxes = solids.map((s) => ({ s, box: boxOf(s.body) }));
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const p = boxes[i];
      const q = boxes[j];
      if (p.s.part === q.s.part) continue;
      const depth = Math.min(...[0, 1, 2].map((k) => Math.min(p.box.max[k], q.box.max[k]) - Math.max(p.box.min[k], q.box.min[k])));
      if (depth <= ENTER_MOST) continue;
      if (allowed.has(`${p.s.part}|${q.s.part}`) || allowed.has(`${q.s.part}|${p.s.part}`)) continue;
      out.push({ first: p.s.part, second: q.s.part, depth });
    }
  }
  return out;
}
