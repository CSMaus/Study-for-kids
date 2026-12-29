import { describe, expect, it, vi } from "vitest";
import { cellOfNode, centreX, centreZ, reachSteps, surfaceOfNode } from "../../walk/grid";
import { drain } from "../../kit/reach";
import { worldPlace } from "../../walk/world";
import { stateAt } from "../../walk/access";
import { PADS, mountainHigh, walkedHigh } from "./mountain";
import { CAVES, FRONT, NESTS } from "./plan";

vi.mock("@/look/mode", async (real) => ({ ...(await real<typeof import("@/look/mode")>()), lookMode: () => "new" }));

describe("the walk in the mountain of the dragons", () => {
  const place = worldPlace({ picture: [], state: stateAt(0, [], false) });
  const { cells, spawns } = place;
  /** the places the hero comes to on its feet from the village: u, z and the floor */
  const come = [...drain(reachSteps(cells, spawns.village))].map((node) => ({ u: FRONT - centreX(cells, cellOfNode(node)), z: centreZ(cells, cellOfNode(node)), floor: surfaceOfNode(cells, node) }));
  const inside = come.filter((c) => c.u > 0);

  it("one comes from the village to every flat place", () => {
    for (const p of PADS) {
      const [u, z] = "round" in p ? [p.u, p.z] : [(p.u0 + p.u1) / 2, (p.z0 + p.z1) / 2];
      // (the pool lies in the middle of the springs, a block down: one jumps into it and out)
      if (p.name === "pool" || p.name.startsWith("springs.")) continue;
      expect(inside.some((c) => Math.abs(c.floor - p.high) < 0.6 && Math.hypot(c.u - u, c.z - z) < (p.name === "springs" ? 5.5 : 3.5)), p.name).toBe(true);
    }
  });

  it("one comes up to every nest and to the mouth of every cave", () => {
    for (const n of NESTS) expect(inside.some((c) => Math.abs(c.floor - mountainHigh(n.u, n.z)) < 0.6 && Math.hypot(c.u - n.u, c.z - n.z) < 1.75 * n.size + 1), `nest ${n.u} ${n.z}`).toBe(true);
    for (const c of CAVES) {
      const [u, z] = [c.u - Math.sin(c.turn) * 2, c.z + Math.cos(c.turn) * 2];
      expect(inside.some((at) => Math.hypot(at.u - u, at.z - z) < 1.2), `cave ${c.u} ${c.z}`).toBe(true);
    }
  });

  it("one stands nowhere on the rock", () => {
    expect(inside.filter((c) => walkedHigh(c.u, c.z) === null).map((c) => `${c.u} ${c.z} ${c.floor}`).slice(0, 5)).toEqual([]);
  });
});
