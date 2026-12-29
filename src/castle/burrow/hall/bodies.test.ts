import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { boxBody, recordRoom, solidsShown } from "../../kit/builder";
import { LAYERS, type Body } from "../../types";
import { asRoom } from "../types";
import { RAIL_PAIRS, fresh, lay, layRamp, railsOf, setRail, take, type Bridge } from "./bridge";
import { chestBodies, rampPoleBodies } from "./things";
import { move, plankBodies, stage } from "./bridgeStage";
import { railBodies } from "./railing";
import { EDGE, HALL, RIVER, groundAt } from "./data";
import { place } from "./index";
import { RIBS } from "./ribs";
import { ROOTS_STOOD } from "./tubes";

/**
 * the hall of the burrow is held to two rules by what it really draws (.local/tasks/hall-truth.md): every triangle of its picture is taken here from the very shapes the game shows (the
 * boxes of the kit, and the shapes its two living things make with three.js), not from a list kept beside them.
 *
 * rule 1, a body is the picture: no body stands where nothing is drawn (its sides and its top lie within `BODY_OFF` of a drawn face), and nothing drawn that the hero can come against
 * (from `LOW` to `HEAD` over the ground) stands further than `THIN` out of a body.
 *
 * rule 3, a thing does not go into a thing, and no two faces lie in one plane. no edge of a drawn face goes through another drawn face (two things that stand in one another cross so);
 * and two drawn faces that look the same way and lie over one another are `NEAR` apart or more, else they flicker (the water is a face; a sheet of light that writes no depth is a face
 * against a solid one, and is none against another sheet of light). a face drawn with `polygonOffset` (a number cut into wood) is kept apart by the card itself.
 */

type V = readonly [number, number, number];
type Tri = { p: readonly [V, V, V]; n: V; of: string; writes: boolean; both: boolean; offset: boolean; thing: boolean };

const BODY_OFF = 0.1;
const THIN = 0.3;
const [LOW, HEAD] = [0.3, 2.2];
const NEAR = 0.03;
const HAIR = 1e-4;
/** how deep one thing must be in another to be told: less is two things that touch */
const DEEP = 0.01;

const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const along = (a: V, b: V, k: number): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

function tri(a: V, b: V, c: V, o: Omit<Tri, "p" | "n">): Tri | null {
  const n = cross(sub(b, a), sub(c, a));
  const long = Math.hypot(...n);
  return long < 1e-9 ? null : { p: [a, b, c], n: [n[0] / long, n[1] / long, n[2] / long], ...o };
}

/** the six faces of a box that stands straight, each turned outward */
function boxTris(min: V, max: V, o: Omit<Tri, "p" | "n">): Tri[] {
  const p = (x: number, y: number, z: number): V => [x ? max[0] : min[0], y ? max[1] : min[1], z ? max[2] : min[2]];
  const quads: readonly (readonly [V, V, V, V])[] = [
    [p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)],
    [p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)],
    [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)],
    [p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)],
    [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)],
    [p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)],
  ];
  return quads.flatMap(([a, b, c, d]) => [tri(a, b, c, o), tri(a, c, d, o)]).filter((t): t is Tri => t !== null);
}

/** everything the hall draws, as triangles; every body of it; and the bodies its living things bring (those of the kit's boxes are the boxes themselves) */
function hall(bridge: Bridge, chest: boolean): { tris: Tri[]; bodies: Body[]; own: Body[]; release(): void } {
  // (the things are drawn from the riddle as the page has it: bridgeStage.ts)
  move(bridge, null);
  stage.chest = chest;
  const items = recordRoom(asRoom(place)).items;
  const tris: Tri[] = [];
  const own: Body[] = [];
  const released: (() => void)[] = [];
  for (const item of items) {
    if (item.kind === "box") {
      const b = boxBody(item);
      tris.push(...boxTris(b.min, b.max, { of: `box ${item.part}`, writes: true, both: false, offset: false, thing: true }));
    }
    if (item.kind !== "custom") continue;
    if (item.bodies !== "none") own.push(...item.bodies);
    const made = item.make(THREE);
    const object = made instanceof THREE.Object3D ? made : made.object;
    if (!(made instanceof THREE.Object3D) && made.release) released.push(made.release);
    object.updateMatrixWorld(true);
    object.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.visible) return;
      const geometry = o.geometry as THREE.BufferGeometry;
      const material = o.material as THREE.Material;
      const [position, index] = [geometry.getAttribute("position"), geometry.getIndex()];
      const v = new THREE.Vector3();
      const at = (k: number): V => {
        v.fromBufferAttribute(position, index ? index.getX(k) : k).applyMatrix4(o.matrixWorld);
        return [v.x, v.y, v.z];
      };
      const kind = { of: o.name, writes: material.depthWrite, both: material.side === THREE.DoubleSide, offset: material.polygonOffset, thing: !material.transparent };
      // (only what of the shape is drawn: a shape may be drawn in part, as the railing is while it is being set)
      const [first, all] = [geometry.drawRange.start, index ? index.count : position.count];
      for (let k = first; k < Math.min(all, first + geometry.drawRange.count); k += 3) {
        const t = tri(at(k), at(k + 1), at(k + 2), kind);
        if (t) tris.push(t);
      }
    });
  }
  // (the boards, the railing and the chest are no bodies of the builder: the walk makes them from where the riddle has them)
  const planks = [...plankBodies(bridge), ...railBodies(railsOf(bridge)), ...rampPoleBodies(), ...chestBodies(chest)];
  own.push(...planks);
  return { tris, bodies: [...solidsShown(items, LAYERS).map((s) => s.body), ...planks], own, release: () => released.forEach((r) => r()) };
}

type Box = { min: V; max: V };
/** the box a body fills (a round one: the box round it) */
const boxOf = (b: Body): Box => (b.shape === "box" ? b : { min: [b.at[0] - b.radius, b.at[1], b.at[2] - b.radius], max: [b.at[0] + b.radius, b.at[1] + b.height, b.at[2] + b.radius] });
const within = (p: V, b: Box, grow: number): boolean => [0, 1, 2].every((k) => p[k] > b.min[k] - grow && p[k] < b.max[k] + grow);
const apart = (a: Box, b: Box, grow: number): boolean => [0, 1, 2].some((k) => a.min[k] > b.max[k] + grow || b.min[k] > a.max[k] + grow);
const gapToBox = (p: V, b: Box): number => Math.hypot(...[0, 1, 2].map((k) => Math.max(b.min[k] - p[k], 0, p[k] - b.max[k])));
/** in the air of the hall: between its walls, over the bed of its river and under its vault */
const inHall = (p: V): boolean => p[0] > EDGE.west && p[0] < EDGE.east && p[2] > EDGE.north && p[2] < EDGE.south && p[1] > RIVER.bed && p[1] < HALL.vault;

/** how far a point is from a triangle (Ericson, the nearest point of a triangle) */
function gapToTri(p: V, t: Tri): number {
  const [a, b, c] = t.p;
  const [ab, ac, ap] = [sub(b, a), sub(c, a), sub(p, a)];
  const [d1, d2] = [dot(ab, ap), dot(ac, ap)];
  const far = (q: V): number => Math.hypot(...sub(p, q));
  if (d1 <= 0 && d2 <= 0) return far(a);
  const bp = sub(p, b);
  const [d3, d4] = [dot(ab, bp), dot(ac, bp)];
  if (d3 >= 0 && d4 <= d3) return far(b);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return far(along(a, ab, d1 / (d1 - d3)));
  const cp = sub(p, c);
  const [d5, d6] = [dot(ab, cp), dot(ac, cp)];
  if (d6 >= 0 && d5 <= d6) return far(c);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return far(along(a, ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return far(along(b, sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
  return Math.abs(dot(ap, t.n));
}

const boundsOf = (t: Tri): Box => ({
  min: [Math.min(t.p[0][0], t.p[1][0], t.p[2][0]), Math.min(t.p[0][1], t.p[1][1], t.p[2][1]), Math.min(t.p[0][2], t.p[1][2], t.p[2][2])],
  max: [Math.max(t.p[0][0], t.p[1][0], t.p[2][0]), Math.max(t.p[0][1], t.p[1][1], t.p[2][1]), Math.max(t.p[0][2], t.p[1][2], t.p[2][2])],
});
const say = (p: V): string => p.map((k) => k.toFixed(2)).join(" ");

/** the point where an edge of a triangle goes through another triangle, well inside both (two that only touch do not cross), or null */
function pierces(a: Tri, b: Tri): V | null {
  for (let k = 0; k < 3; k++) {
    const [from, to] = [a.p[k], a.p[(k + 1) % 3]];
    const way = sub(to, from);
    const long = Math.hypot(...way);
    const [h0, h1] = [dot(sub(from, b.p[0]), b.n), dot(sub(to, b.p[0]), b.n)];
    if (h0 * h1 >= 0 || Math.abs(h0 - h1) < 1e-9) continue;
    const t = h0 / (h0 - h1);
    // (the edge goes on past the face by `DEEP` at least on both of its sides, and meets it `DEEP` inside its rim)
    if (Math.min(Math.abs(h0), Math.abs(h1)) < DEEP || t * long < DEEP || (1 - t) * long < DEEP) continue;
    const p = along(from, way, t);
    const inside = [0, 1, 2].every((e) => {
      const [e0, e1] = [b.p[e], b.p[(e + 1) % 3]];
      const side = sub(e1, e0);
      return dot(cross(side, sub(p, e0)), b.n) / Math.hypot(...side) > DEEP;
    });
    if (inside) return p;
  }
  return null;
}

/** the bridge built of the 3 and the 4, with its railing whole */
const RAILED = Array.from({ length: RAIL_PAIRS }).reduce<Bridge>((b) => setRail(b) as Bridge, [1, 2].reduce<Bridge>((b, board) => (lay(take(b, board) as Bridge) as { next: Bridge }).next, fresh()));

/** and the ramp to the ledge whole, of the boards that bridge left over: the 1, the first 2 and the second 2 */
const RAMPED = [0, 3, 4].reduce<Bridge>((b, board) => (layRamp(take(b, board) as Bridge) as { next: Bridge }).next, RAILED);

describe.each([
  ["as one finds it", fresh(), false],
  ["with the bridge built and its railing whole", RAILED, false],
  ["with the ramp to the ledge whole too, and the chest on it open", RAMPED, true],
] as const)("the hall of the burrow %s: a body is the picture, a thing is in no other thing, and no two faces lie in one plane", (_, bridge, chest) => {
  const { tris, bodies, own, release } = hall(bridge, chest);
  const things = tris.filter((t) => t.thing);
  const thingBounds = things.map(boundsOf);

  it("no body stands where nothing is drawn: the sides and the top of each lie on a drawn face", () => {
    const bare: string[] = [];
    own.forEach((body, k) => {
      const b = boxOf(body);
      const others = bodies.filter((o) => o !== body).map(boxOf);
      const points: V[] = [];
      const steps = (from: number, to: number): number[] => {
        const n = Math.max(1, Math.ceil((to - from) / 0.2));
        return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
      };
      for (const y of steps(b.min[1], b.max[1])) {
        for (const x of steps(b.min[0], b.max[0])) points.push([x, y, b.min[2]], [x, y, b.max[2]]);
        for (const z of steps(b.min[2], b.max[2])) points.push([b.min[0], y, z], [b.max[0], y, z]);
      }
      for (const x of steps(b.min[0], b.max[0])) for (const z of steps(b.min[2], b.max[2])) points.push([x, b.max[1], z]);
      let worst = 0;
      let where: V | null = null;
      for (const p of points) {
        // (a point of it that is in a wall, in the ground, over the head of the hero, or in or against another body is come to by no one)
        const ground = groundAt(p[0], p[2]);
        if (!inHall(p) || p[1] < ground - HAIR || p[1] > Math.max(ground, 0) + HEAD || others.some((o) => within(p, o, HAIR))) continue;
        let gap = Infinity;
        things.forEach((t, n) => {
          if (gap > 0 && within(p, thingBounds[n], Math.min(gap, 1))) gap = Math.min(gap, gapToTri(p, t));
        });
        if (gap > worst) [worst, where] = [gap, p];
      }
      if (worst > BODY_OFF + HAIR && where) bare.push(`body ${k} (${say(b.min)} .. ${say(b.max)}) is ${worst.toFixed(2)} from the picture at ${say(where)}`);
    });
    expect(bare).toEqual([]);
  });

  it("nothing drawn that the hero comes against stands out of every body", () => {
    const boxes = bodies.map(boxOf);
    const free = new Map<string, string>();
    for (const t of things) {
      const [a, b, c] = t.p;
      const mid = (p: V, q: V): V => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
      for (const p of [a, b, c, mid(a, b), mid(b, c), mid(c, a), mid(a, mid(b, c))]) {
        const ground = groundAt(Math.max(EDGE.west, Math.min(EDGE.east, p[0])), Math.max(EDGE.north, Math.min(EDGE.south, p[2])));
        if (p[1] < ground + LOW - HAIR || p[1] > ground + HEAD) continue;
        const gap = Math.min(...boxes.map((box) => gapToBox(p, box)));
        if (gap > THIN + HAIR && !free.has(t.of)) free.set(t.of, `${t.of} is ${gap.toFixed(2)} out of every body at ${say(p)}`);
      }
    }
    expect([...free.values()]).toEqual([]);
  });

  it("no drawn thing goes into another", () => {
    const solid = things;
    const bounds = solid.map(boundsOf);
    const found = new Map<string, { n: number; at: V }>();
    for (let i = 0; i < solid.length; i++) {
      for (let j = i + 1; j < solid.length; j++) {
        if (apart(bounds[i], bounds[j], -DEEP)) continue;
        const p = pierces(solid[i], solid[j]) ?? pierces(solid[j], solid[i]);
        if (!p) continue;
        const key = [solid[i].of, solid[j].of].sort().join(" | ");
        const was = found.get(key);
        found.set(key, { n: (was?.n ?? 0) + 1, at: was?.at ?? p });
      }
    }
    expect([...found.entries()].map(([key, f]) => `${key} | ${f.n} crossings, first at ${say(f.at)}`)).toEqual([]);
  });

  it("no two drawn faces lie in one plane over one another", () => {
    const boxes = bodies.map(boxOf);
    // the faces by the way they look (two that look opposite ways are one line of planes), each with how far along that way it lies
    const lines = new Map<string, { t: Tri; turn: 1 | -1; d: number }[]>();
    for (const t of tris) {
      const lead = [0, 1, 2].find((k) => Math.abs(t.n[k]) > 1e-3) ?? 0;
      const turn = t.n[lead] > 0 ? 1 : -1;
      const key = t.n.map((k) => (k * turn + 0).toFixed(3)).join(",");
      const line = lines.get(key) ?? [];
      line.push({ t, turn, d: dot(t.n, t.p[0]) * turn });
      lines.set(key, line);
    }
    const found = new Map<string, { n: number; at: V }>();
    for (const line of lines.values()) {
      line.sort((a, b) => a.d - b.d);
      for (let i = 0; i < line.length; i++) {
        for (let j = i + 1; j < line.length && line[j].d - line[i].d < NEAR - HAIR; j++) {
          const [a, b] = [line[i], line[j]];
          if ((!a.t.writes && !b.t.writes) || a.t.offset || b.t.offset) continue;
          if (!a.t.both && !b.t.both && a.turn !== b.turn) continue;
          const over = overlap(a.t, b.t);
          if (!over) continue;
          // the way the pair is looked at from: the way its solid face looks; the point a hair before the nearer of the two must be in the air of the hall
          const seen = a.t.both ? b : a;
          const n = seen.t.n;
          const front = Math.max(dot(n, a.t.p[0]), dot(n, b.t.p[0]));
          const p = along(over, n, front - dot(n, over) + 0.02);
          if (!inHall(p) || p[1] < groundAt(p[0], p[2]) || boxes.some((box) => within(p, box, -0.005))) continue;
          const key = `${a.t.of} | ${b.t.of} | looks ${say(n)} | ${(line[j].d - line[i].d).toFixed(3)} apart`;
          const was = found.get(key);
          found.set(key, { n: (was?.n ?? 0) + 1, at: was?.at ?? p });
        }
      }
    }
    expect([...found.entries()].map(([key, f]) => `${key} | ${f.n} pairs, first at ${say(f.at)}`)).toEqual([]);
  });

  it("keeps the roots of the vault and of the walls to their price: one shape, no more than 6000 triangles over what the ribs were as bars", () => {
    // (a length of a rib was a bar of 10 triangles, and where a rib met a wall two boxes came down it, 24 triangles)
    const were = RIBS.reduce((sum, rib) => sum + (rib.points.length - 1) * 10 + (rib.hit ? 24 : 0), 0);
    const now = tris.filter((t) => t.of === "hall-ribs").length;
    expect(now, `the ribs were ${were} triangles, the roots are ${now}`).toBeLessThanOrEqual(were + 6000);  });

  it("brings two roots at the least down every wall to the floor, the south wall too, where a board lies against it", () => {
    for (const wall of ["n", "s", "w", "e"] as const) expect(ROOTS_STOOD[wall], `the ${wall} wall`).toBeGreaterThanOrEqual(2);
  });

  it("lets go of what it made", () => {
    release();
    expect(tris.length).toBeGreaterThan(0);
  });
});

/** the middle of where two triangles of (nearly) one plane lie over one another, or null when they do not, or only by a sliver */
function overlap(a: Tri, b: Tri): V | null {
  if (apart(boundsOf(a), boundsOf(b), HAIR)) return null;
  // the two on the plane of the first
  const e = sub(a.p[1], a.p[0]);
  const long = Math.hypot(...e);
  const u: V = [e[0] / long, e[1] / long, e[2] / long];
  const w = cross(a.n, u);
  const flat = (p: V): [number, number] => [dot(sub(p, a.p[0]), u), dot(sub(p, a.p[0]), w)];
  const area2 = (q: readonly (readonly [number, number])[]): number => q.reduce((sum, p, k) => sum + p[0] * q[(k + 1) % q.length][1] - q[(k + 1) % q.length][0] * p[1], 0);
  let poly = b.p.map(flat);
  // (the first is taken round the way that keeps its inside on the left)
  const clip = a.p.map(flat);
  if (area2(clip) < 0) clip.reverse();
  for (let k = 0; k < 3 && poly.length; k++) {
    const [p0, p1] = [clip[k], clip[(k + 1) % 3]];
    const side = (p: readonly [number, number]): number => (p1[0] - p0[0]) * (p[1] - p0[1]) - (p1[1] - p0[1]) * (p[0] - p0[0]);
    const next: [number, number][] = [];
    poly.forEach((p, n) => {
      const q = poly[(n + 1) % poly.length];
      const [sp, sq] = [side(p), side(q)];
      if (sp >= 0) next.push(p);
      if (sp >= 0 !== sq >= 0) next.push([p[0] + ((q[0] - p[0]) * sp) / (sp - sq), p[1] + ((q[1] - p[1]) * sp) / (sp - sq)]);
    });
    poly = next;
  }
  // (a sliver: less than a strip 0.02 wide and 0.1 long)
  if (poly.length < 3 || Math.abs(area2(poly)) / 2 < 0.002) return null;
  const [mu, mw] = [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];
  return along(along(a.p[0], u, mu), w, mw);
}
