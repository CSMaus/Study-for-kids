import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { mountainHigh } from "./mountain";
import { FRONT, thingBodies, things, type DragonBody, type Thing } from "./plan";

vi.mock("@/look/mode", async (real) => ({ ...(await real<typeof import("@/look/mode")>()), lookMode: () => "new" }));

/** a thing stops the hero where it is drawn: at the height of the hero the sides of its bodies are the sides of its model, as it stands in the mountain */

/** a side of a body may be this far from the side that is drawn (less than the hero is wide) */
const OFF = 0.35;
/** the heights over its foot at which a thing is met by the hero */
const MET = { from: 0.3, to: 1.6 } as const;
const HEAD = { json: 20, chunk: 8, size: 12 } as const;

type Gltf = { accessors: { bufferView: number; count: number }[]; bufferViews: { byteOffset?: number }[]; meshes: { primitives: { attributes: { POSITION: number } }[] }[] };

/** the corners of the solid part of a model (its first mesh; the others are its fires and lights) */
function cornersOf(model: string): number[][] {
  const file = readFileSync(`src/assets/look/${model}.glb`);
  const long = file.readUInt32LE(HEAD.size);
  const gltf = JSON.parse(file.subarray(HEAD.json, HEAD.json + long).toString("utf8")) as Gltf;
  const { bufferView, count } = gltf.accessors[gltf.meshes[0].primitives[0].attributes.POSITION];
  const at = HEAD.json + long + HEAD.chunk + (gltf.bufferViews[bufferView].byteOffset ?? 0);
  return Array.from({ length: count }, (_, i) => [0, 1, 2].map((k) => file.readFloatLE(at + (i * 3 + k) * 4)));
}

type Sides = { x0: number; x1: number; z0: number; z1: number };
const round = (points: readonly (readonly [number, number])[]): Sides => ({ x0: Math.min(...points.map((p) => p[0])), x1: Math.max(...points.map((p) => p[0])), z0: Math.min(...points.map((p) => p[1])), z1: Math.max(...points.map((p) => p[1])) });

/** the corners of a thing where it stands, at the height of the hero, from above */
function drawn(t: Thing): [number, number][] {
  const [c, s] = [Math.cos(t.turn), Math.sin(t.turn)];
  return cornersOf(t.model)
    .filter(([, y]) => y * t.scale > MET.from && y * t.scale < MET.to)
    .map(([x, , z]) => [FRONT - t.u + (x * c + z * s) * t.scale, t.z + (z * c - x * s) * t.scale]);
}
const met = (b: DragonBody, foot: number): boolean => b.min[1] - foot < MET.to && b.max[1] - foot > MET.from;
const corners = (b: DragonBody): [number, number][] => [
  [b.min[0], b.min[2]],
  [b.max[0], b.max[2]],
];
const same = (a: Sides, b: Sides, name: string): void => {
  for (const k of ["x0", "x1", "z0", "z1"] as const) expect(Math.abs(a[k] - b[k]), `${name} ${k}: body ${a[k].toFixed(2)}, drawn ${b[k].toFixed(2)}`).toBeLessThan(OFF);
};

describe("the bodies of the things of the dragons", () => {
  const bodies = thingBodies();
  const all = things();

  it("lie where the things are drawn", () => {
    for (const [model, name] of [["dragon-nest", "nest"], ["dragon-bowl", "bowl"], ["dragon-perch", "perch"]] as const)
      all
        .filter((t) => t.model === model)
        .forEach((t, i) => {
          const own = bodies.filter((b) => b.name.split(".").slice(0, 2).join(".") === `${name}.${i}` && met(b, mountainHigh(t.u, t.z)));
          expect(own.length, `${name}.${i}`).toBeGreaterThan(0);
          same(round(own.flatMap(corners)), round(drawn(t)), `${name}.${i}`);
        });
  });

  it("leave the mouth of a cave and the gate as open as they are drawn", () => {
    const pairs = all.filter((t) => t.model === "dragon-cave").map((t, i) => [t, `cave.${i}`] as const);
    for (const [t, name] of [...pairs, [all.filter((o) => o.model === "dragon-gate")[0], "gate"] as const]) {
      const own = bodies.filter((b) => b.name === name && met(b, mountainHigh(t.u, t.z)));
      expect(own, name).toHaveLength(2);
      // (each of the two posts by itself: the way between them is as wide as it looks)
      const across = Math.abs(Math.sin(t.turn)) > 0.5 ? 1 : 0;
      const middle = [FRONT - t.u, t.z][across];
      for (const b of own) {
        const side = Math.sign((b.min[across ? 2 : 0] + b.max[across ? 2 : 0]) / 2 - middle);
        same(round(corners(b)), round(drawn(t).filter((p) => Math.sign(p[across] - middle) === side)), `${name} ${side}`);
      }
    }
  });
});
