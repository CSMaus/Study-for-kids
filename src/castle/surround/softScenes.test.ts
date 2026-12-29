import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { ROOM_IDS, type RoomId } from "../ids";
import { ROOM_DATA } from "../rooms/registry";
import type { Wall } from "../types";
import { NIGHT_COLOUR } from "./mesher";
import { backdropOf, backdropSteps } from "./scenes";
import { SPOTS } from "./spots";

vi.mock("@/look/mode", async (real) => ({ ...(await real<typeof import("@/look/mode")>()), lookMode: () => "new" }));

const SIDES: readonly Wall[] = ["n", "s", "w", "e"];
const WORLD = { picture: [], annexes: ["greenhouse", "tower"] as const };
const OPEN: Partial<Record<RoomId, readonly Wall[]>> = { greenhouse: ["n", "s", "w"], vestibule: ["s"], nest: SIDES };
const NEST ={ w: 56, h: 56 };
/** the most triangles of one side of a room: it is drawn once in a frame, with no light counted */
const MOST = 30_000;

const pointsOf = (room: RoomId, dir: Wall, grid: { w: number; h: number }): THREE.Vector3[] => {
  const { geometry } = backdropOf(room, dir, grid, WORLD);
  const a = geometry.getAttribute("position");
  return Array.from({ length: a.count }, (_, i) => new THREE.Vector3(a.getX(i), a.getY(i), a.getZ(i)));
};

describe("The view out of the windows in the new look", () => {
  it("is light, whole and coloured by day and by night, for every side of every room", () => {
    for (const room of ROOM_IDS) {
      const grid = ROOM_DATA[room]?.grid;
      if (!grid) continue;
      // (a side with no window is never made; the glass walls and the open nest are not among the windows of the data)
      const looks = new Set<Wall>([...(ROOM_DATA[room]?.windows ?? []).map((w) => w.faces), ...(OPEN[room] ?? [])]);
      for (const dir of looks) {
        const { geometry } = backdropOf(room, dir, grid, WORLD);
        const label = `${room} ${dir}`;
        const triangles = (geometry.index?.count ?? 0) / 3;
        expect(triangles, label).toBeGreaterThan(1000);
        expect(triangles, label).toBeLessThan(MOST);
        for (const name of ["position", "color", NIGHT_COLOUR]) expect(geometry.getAttribute(name).array.every(Number.isFinite), `${label} ${name}`).toBe(true);
        const [day, night] = ["color", NIGHT_COLOUR].map((name) => (geometry.getAttribute(name).array as Float32Array).reduce((sum, v) => sum + v, 0));
        expect(night, `${label}: the night is darker`).toBeLessThan(day * 0.6);
        geometry.dispose();
      }
    }
  });

  it("meets at the corners of the nest: a point of the meadow seen from two sides has one colour", () => {
    const seen = new Map<string, number[]>();
    let shared = 0;
    for (const dir of SIDES) {
      const { geometry } = backdropOf("nest", dir, NEST, { picture: [], annexes: [] });
      const [at, colour] = [geometry.getAttribute("position"), geometry.getAttribute("color")];
      const ground = -60;
      const here = new Map<string, number[]>();
      for (let i = 0; i < at.count; i++) if (Math.abs(at.getY(i) - ground) < 1e-6 && Math.abs(at.getX(i)) >= 130 && Math.abs(at.getZ(i)) >= 130) here.set(`${at.getX(i)}|${at.getZ(i)}`, [colour.getX(i), colour.getY(i), colour.getZ(i)]);
      for (const [key, c] of here) {
        const other = seen.get(key);
        if (other) {
          shared++;
          c.forEach((v, k) => expect(v, key).toBeCloseTo(other[k], 5));
        } else seen.set(key, c);
      }
    }
    expect(shared).toBeGreaterThan(20);
  });

  it("has no hole by a window of a side hall, and no end of the mountains aside: the meadow goes on under the floor, and what is high and far stands nearly along the wall on the west", () => {
    const { grid } = ROOM_DATA.throne as { grid: { w: number; h: number } };
    const south = pointsOf("throne", "s", grid);
    const ground = -SPOTS.throne.floor;
    expect(south.some((p) => Math.abs(p.y - ground) < 1e-6 && Math.abs(p.z) < 1e-6)).toBe(true);
    expect(south.some((p) => p.x < -100 && p.y > 20 && p.y < 200 && p.z > 0 && p.z < -p.x * 0.2)).toBe(true);
  });

  it("does not put the wall a room is built against before its window", () => {
    const grid = ROOM_DATA.kitchen?.grid as { w: number; h: number };
    // the window of the north looks over the back wall: nothing stands across it, above its sill, within five blocks
    const across = pointsOf("kitchen", "n", grid).filter((p) => -p.z - grid.h / 2 < 5 && p.y > 2 && p.y < 7 && Math.abs(p.x - 5) < 1.5);
    expect(across).toEqual([]);
  });

  it("is made in many small parts, so a view made ahead stops no frame", () => {
    const steps = backdropSteps("nest", "s", NEST, WORLD);
    let parts = 0;
    while (!steps.next().done) parts++;
    expect(parts).toBeGreaterThan(8);
  });
});
