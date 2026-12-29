import { describe, expect, it, vi } from "vitest";
import { mountainHigh, walkedHigh } from "./mountain";
import { BOWLS, CAVES, FRONT, GREENS, NESTS, SEATS, dragonBodies, thingBodies, type DragonBody } from "./plan";

vi.mock("@/look/mode", async (real) => ({ ...(await real<typeof import("@/look/mode")>()), lookMode: () => "new" }));

const AXES = [0, 1, 2] as const;
const EPS = 0.01;
const cut = (a: DragonBody, b: DragonBody): boolean => AXES.every((k) => Math.min(a.max[k], b.max[k]) - Math.max(a.min[k], b.min[k]) > EPS);
const told = (b: DragonBody): string => `${b.name} ${[FRONT - b.max[0], b.min[1], b.min[2]].map((n) => n.toFixed(1)).join(" ")}`;

describe("the things of the dwelling of the dragons", () => {
  const bodies = dragonBodies();
  const things = thingBodies();

  it("stand on what is walked", () => {
    for (const [u, z] of [...NESTS.map((n) => [n.u, n.z]), ...CAVES.map((c) => [c.u, c.z]), ...BOWLS, ...SEATS.map((s) => [s.u, s.z])]) expect(walkedHigh(u, z), `${u} ${z}`).not.toBeNull();
  });

  it("do not go into one another, nor into the rock and the terraces", () => {
    const ground = bodies.filter((b) => b.name === "ground" || b.name === "rock" || b.name === "roof");
    const seen = new Set<string>();
    // (a nest is a round of strips and a cave three boxes: the parts of one thing touch one another as they should)
    const whole = (b: DragonBody): string => b.name.split(".").slice(0, 2).join(".");
    const kin = (a: DragonBody, b: DragonBody): boolean => whole(a) === whole(b);
    things.forEach((a, i) => {
      for (const b of [...things.slice(i + 1).filter((o) => !kin(a, o)), ...ground]) if (cut(a, b)) seen.add(`${told(a)} in ${told(b)}`);
    });
    expect([...seen]).toEqual([]);
  });

  it("grass, flowers, bushes and stones grow in many places, each on what is walked", () => {
    const kinds = new Set(GREENS.map((g) => g.model));
    expect(kinds.size).toBe(9);
    expect(GREENS.length).toBeGreaterThan(90);
    for (const g of GREENS) expect(walkedHigh(g.u, g.z), `${g.model} ${g.u} ${g.z}`).toBe(g.high);
  });

  it("the ground is a body as high as it is drawn, every block once", () => {
    const ground = bodies.filter((b) => b.name === "ground" || b.name === "rock");
    const over = new Map<string, number>();
    for (const b of ground)
      for (let x = b.min[0]; x < b.max[0]; x++)
        for (let z = b.min[2]; z < b.max[2]; z++) {
          const key = `${x} ${z}`;
          expect(over.has(key), key).toBe(false);
          over.set(key, b.max[1]);
          if (b.max[1] !== mountainHigh(FRONT - x - 0.5, z + 0.5)) throw new Error(`${key} is not as high as it is drawn`);
        }
    expect(over.size).toBeGreaterThan(5000);
    expect(bodies.length).toBeLessThan(6000);
  });
});
