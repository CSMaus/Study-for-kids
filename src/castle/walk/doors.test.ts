import { describe, expect, it } from "vitest";
import type { Picture } from "@/world/vocabulary";
import { reportOf } from "@/test/walkCheck";
import { ANNEX_IDS, ROOM_IDS, STAGE_IDS } from "../ids";
import { STATES } from "../kit/check";
import { loadRoom } from "../rooms/registry";
import { stateAt } from "./access";
import { HIGH } from "../kit/reach";
import { canStand, cellOf, cellOfNode, centreX, centreZ, nodeOf, reach, surfaceFrom, surfaceOfNode } from "./grid";
import { roomPlace, type Place } from "./place";
import { BODY_HEIGHT, RADIUS, STOP_HEIGHT } from "./tuning";
import { worldPlace } from "./world";

/**
 * the body of the hero against every door and every way of the castle, by the data (the class: the body that is stopped by things does not agree with the world). the body is a post
 * `2 * RADIUS` across and `BODY_HEIGHT` high. every doorway of every room is wider than it by `SIDE` at each side and higher by `OVER`; in the grid the hero stands in the doorway on its
 * middle line and `SIDE` to each side of it, reached from where one comes in, with nothing over its head; and a hero fatter by `SIDE` at each side still goes from every door to every
 * other door, seat and chest of the room, and outside from the village to the door of the castle, so no way between them is narrower than the body with that much to spare.
 */

const SIDE = 0.2;
const OVER = 0.3;
const NEAR = 1e-4;
const EMPTY: Picture = [{ word: "plot", at: [-8, 6], size: [11, 11], id: "a", state: "empty" }];
const ALL = stateAt(STAGE_IDS.length, [...ANNEX_IDS], true);

/** whether the hero stands at a point of a place, reached from `seen`, with room over its head */
function stands(place: Place, seen: ReadonlySet<number>, x: number, z: number, floor: number): string {
  const c = place.cells;
  const n = cellOf(c, x, z);
  if (n < 0 || !canStand(c, x, z, floor)) return "the cell is taken";
  const s = surfaceFrom(c, n, floor) as number;
  if (!seen.has(nodeOf(c, n, s))) return "not reached from where one comes in";
  const roof = place.heights?.roof[n] ?? Infinity;
  return roof >= s + BODY_HEIGHT + OVER ? "" : `a thing hangs at ${roof.toFixed(2)} over it`;
}

describe("The body of the hero and the doors", () => {
  it.each(ROOM_IDS.map((id) => [id]))("goes through every doorway of the room %s with room to spare, in every state of its layers", async (id) => {
    const module = await loadRoom(id);
    for (const d of module.data.doors) {
      expect(d.size[0] - 2 * RADIUS, `${id} ${d.id}: the width of the doorway`).toBeGreaterThanOrEqual(2 * SIDE);
      expect(d.size[1] - BODY_HEIGHT, `${id} ${d.id}: the height of the doorway`).toBeGreaterThanOrEqual(OVER);
    }
    for (const state of STATES) {
      const place = roomPlace(module, state.layers, ALL);
      for (const d of module.data.doors) {
        const zone = place.doors.find((x) => x.id === d.id)?.zone;
        const spawn = place.spawns[d.id];
        expect(zone && spawn, `${id} ${d.id}: a doorway and a place to come in`).toBeTruthy();
        if (!zone || !spawn) continue;
        const seen = reach(place.cells, spawn);
        const along = d.wall === "n" || d.wall === "s";
        // the line across the doorway where the hero is taken through it: the edge of the zone that is in the room, a step inside it
        const deep = d.wall === "n" ? zone.z1 - 0.2 : d.wall === "s" ? zone.z0 + 0.2 : d.wall === "w" ? zone.x1 - 0.2 : zone.x0 + 0.2;
        const at = (off: number): [number, number] => (along ? [d.at[0] + off, deep] : [deep, d.at[2] + off]);
        // what is free across the doorway, for the one who reads a failure
        const across = [-1.5, -1.25, -1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1, 1.25, 1.5].map((off) => (stands(place, seen, ...at(off), d.at[1]) === "" ? "." : "#")).join("");
        for (const off of [-SIDE, 0, SIDE]) {
          const [x, z] = at(off);
          expect(stands(place, seen, x, z, d.at[1]), `${id} ${d.id} (${state.name}): the hero stands in the doorway at ${x.toFixed(2)}, ${z.toFixed(2)}; across it from -1.5 to 1.5: ${across}`).toBe("");
        }
      }
      // a hero fatter by the spare at each side goes everywhere the room leads
      const fat = reportOf(roomPlace(module, state.layers, ALL, RADIUS + SIDE));
      expect(fat.unreachable, `${id} (${state.name}): ways too narrow for the body with ${SIDE} to spare at each side`).toEqual([]);
    }
  });

  it("goes from the village to the door of the castle with room to spare, and stands in that doorway", () => {
    expect(reportOf(worldPlace({ picture: EMPTY, state: ALL }, RADIUS + SIDE)).unreachable).toEqual([]);
    const place = worldPlace({ picture: EMPTY, state: ALL });
    const seen = reach(place.cells, place.spawns.village);
    for (const d of place.doors) {
      const x = (d.zone.x0 + d.zone.x1) / 2;
      const z = d.zone.z1 - 0.2;
      for (const off of [-SIDE, 0, SIDE]) expect(stands(place, seen, x + off, z, d.floor), `the world's door ${d.id} at ${(x + off).toFixed(2)}, ${z.toFixed(2)}`).toBe("");
    }
  });

  it("names every way that is lower than the hero is tall: where a thing hangs over ground the hero walks on, between the height that stops it and the top of its head", async () => {
    const found: string[] = [];
    for (const id of ROOM_IDS) {
      const place = roomPlace(await loadRoom(id), ["always", "set", "finds"], ALL);
      const c = place.cells;
      const low = new Map<string, { cells: number; at: number }>();
      for (const node of reach(c, Object.values(place.spawns)[0])) {
        const n = cellOfNode(node);
        const floor = surfaceOfNode(c, node);
        const roof = place.heights?.roof[n] ?? Infinity;
        if (roof >= floor + BODY_HEIGHT) continue;
        const x = centreX(c, n);
        const z = centreZ(c, n);
        // the thing that hangs there, by its name
        const over = place.solids.find((s) => {
          const b = s.body;
          const [lo, x0, x1, z0, z1] = b.shape === "box" ? [b.min[1], b.min[0], b.max[0], b.min[2], b.max[2]] : [b.at[1], b.at[0] - b.radius, b.at[0] + b.radius, b.at[2] - b.radius, b.at[2] + b.radius];
          return Math.abs(lo - roof) < NEAR && Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) < RADIUS;
        });
        const name = over?.part ?? "?";
        const was = low.get(name) ?? { cells: 0, at: roof - floor };
        low.set(name, { cells: was.cells + 1, at: Math.min(was.at, roof - floor) });
      }
      for (const [name, v] of low) found.push(`${id}: under "${name}" the way is ${v.at.toFixed(2)} high (${v.cells} cells)`);
    }
    console.info(found.length ? `ways lower than the hero (${BODY_HEIGHT}), which it goes through with its head in the thing:\n${found.join("\n")}` : `no way of a room is lower than the hero (${BODY_HEIGHT})`);
    // none of them stops the hero: the post that is stopped is no higher than the grid's own band
    expect(STOP_HEIGHT).toBeLessThanOrEqual(HIGH);
  });

  it("names the narrowest and the lowest doorway of the castle", async () => {
    let narrow = { size: Infinity, at: "" };
    let low = { size: Infinity, at: "" };
    for (const id of ROOM_IDS) {
      for (const d of (await loadRoom(id)).data.doors) {
        if (d.size[0] < narrow.size) narrow = { size: d.size[0], at: `${id} ${d.id}` };
        if (d.size[1] < low.size) low = { size: d.size[1], at: `${id} ${d.id}` };
      }
    }
    console.info(`the narrowest doorway: ${narrow.size} (${narrow.at}); the lowest: ${low.size} (${low.at}); the body: ${2 * RADIUS} across, ${BODY_HEIGHT} high`);
    expect(narrow.size - 2 * RADIUS).toBeGreaterThanOrEqual(2 * SIDE);
    expect(low.size - BODY_HEIGHT).toBeGreaterThanOrEqual(OVER);
  });
});
