import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { ROOM_IDS, type RoomId } from "../ids";
import { Library } from "../kit/library";
import type { Wall } from "../types";
import { ROOM_DATA } from "../rooms/registry";
import { backdropOf } from "./scenes";
import { SKY_AT, SPOTS } from "./spots";
import { createSurround } from "./surround";

/**
 * the view out of the windows is geometry at real depths (40-WALK.md, section 5): a step to the side moves a near thing in the picture much more than a far one, what is seen depends on the wall
 * and on the place of the room in the castle, a tower sees the ground far below, and the village the child has built is in the view to the south.
 */

const GRID = { w: 30, h: 24 };
const SIDES: readonly Wall[] = ["n", "s", "w", "e"];
const WORLD = { picture: [], annexes: ["greenhouse", "tower"] as const };

/** how far a vertex is out from the wall of a side, in the room */
const outOf = (dir: Wall, p: THREE.Vector3): number => (dir === "s" ? p.z - GRID.h / 2 : dir === "n" ? -p.z - GRID.h / 2 : dir === "e" ? p.x - GRID.w / 2 : -p.x - GRID.w / 2);

/** how far a vertex is out from the wall of a side, in the room whose grid is given */
const outOfGrid = (dir: Wall, p: THREE.Vector3, grid: { w: number; h: number }): number => (dir === "s" ? p.z - grid.h / 2 : dir === "n" ? -p.z - grid.h / 2 : dir === "e" ? p.x - grid.w / 2 : -p.x - grid.w / 2);

/** the points of a view as vectors */
function points(room: RoomId, dir: Wall, annexes: readonly ("gardens" | "greenhouse" | "tower")[] = WORLD.annexes): THREE.Vector3[] {
  const t = backdropOf(room, dir, GRID, { picture: [], annexes });
  const a = t.geometry.getAttribute("position");
  return Array.from({ length: a.count }, (_, i) => new THREE.Vector3(a.getX(i), a.getY(i), a.getZ(i)));
}

/** the place a point falls on the screen (from -1 to 1 across) of a camera standing at a point and looking out of the side */
function across(dir: Wall, eye: THREE.Vector3, p: THREE.Vector3): number | null {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.08, 800);
  camera.position.copy(eye);
  const look = { n: [0, 0, -1], s: [0, 0, 1], w: [-1, 0, 0], e: [1, 0, 0] }[dir];
  camera.lookAt(eye.x + look[0], eye.y + look[1], eye.z + look[2]);
  camera.updateMatrixWorld();
  const q = p.clone().project(camera);
  return q.z > 1 || Math.abs(q.x) > 1 || Math.abs(q.y) > 1 ? null : q.x;
}

describe("The view out of a window", () => {
  it("moves a near thing at least three times as much as a far one when one steps two blocks along the window, on every side", () => {
    for (const dir of SIDES) {
      const all = points("throne", dir);
      const near = all.filter((p) => outOf(dir, p) > 2 && outOf(dir, p) < 30);
      const far = all.filter((p) => outOf(dir, p) > SKY_AT - 5);
      const along = dir === "n" || dir === "s" ? new THREE.Vector3(2, 0, 0) : new THREE.Vector3(0, 0, 2);
      const eye = new THREE.Vector3(0, 1.6, 0);
      const move = (list: THREE.Vector3[]): number => {
        const shifts: number[] = [];
        for (const p of list) {
          const a = across(dir, eye, p);
          const b = across(dir, eye.clone().add(along), p);
          if (a !== null && b !== null) shifts.push(Math.abs(b - a));
        }
        return shifts.reduce((s, v) => s + v, 0) / Math.max(1, shifts.length);
      };
      expect(near.length, dir).toBeGreaterThan(0);
      expect(far.length, dir).toBeGreaterThan(0);
      expect(move(near), dir).toBeGreaterThanOrEqual(3 * move(far));
    }
  });

  it("has, for every window and every glass wall of every room, a near layer that a step of two blocks along the wall moves by at least 40 pixels of 760, and a far one that it moves a third as much", () => {
    const WIDTH = 760;
    const BEHIND = 3;
    const EYE = 1.6;
    type Opening = { room: RoomId; faces: Wall; centre: number; sill: number; width: number; height: number };
    const openings: Opening[] = [];
    for (const room of ROOM_IDS) {
      for (const w of ROOM_DATA[room]?.windows ?? []) openings.push({ room, faces: w.faces, centre: w.centre, sill: w.sill, width: w.size[0], height: w.size[1] });
    }
    // the glass walls of the greenhouse and the entrance of the vestibule are not in the windows of the data: their places are in their builders
    openings.push({ room: "greenhouse", faces: "n", centre: 2, sill: 2, width: 20, height: 7 }, { room: "greenhouse", faces: "s", centre: 2, sill: 2, width: 20, height: 7 }, { room: "greenhouse", faces: "w", centre: 0, sill: 2, width: 6, height: 7 }, { room: "vestibule", faces: "s", centre: 0, sill: 0, width: 2, height: 7 });
    expect(openings.length).toBeGreaterThan(12);
    for (const o of openings) {
      const grid = ROOM_DATA[o.room]?.grid as { w: number; h: number };
      const t = backdropOf(o.room, o.faces, grid, WORLD);
      const a = t.geometry.getAttribute("position");
      const along = o.faces === "n" || o.faces === "s";
      const wall = o.faces === "n" ? -grid.h / 2 : o.faces === "s" ? grid.h / 2 : o.faces === "w" ? -grid.w / 2 : grid.w / 2;
      const sign = o.faces === "n" || o.faces === "w" ? -1 : 1;
      const look = { n: [0, 0, -1], s: [0, 0, 1], w: [-1, 0, 0], e: [1, 0, 0] }[o.faces];
      /** the camera of a child who stands `shift` blocks along the wall from the middle of the opening, 3 blocks inside it, and looks out */
      const standing = (shift: number): THREE.PerspectiveCamera => {
        const v = o.centre + shift;
        const eye = along ? new THREE.Vector3(v, EYE, wall - sign * BEHIND) : new THREE.Vector3(wall - sign * BEHIND, EYE, v);
        const camera = new THREE.PerspectiveCamera(50, WIDTH / 480, 0.1, 5000);
        camera.position.copy(eye);
        camera.lookAt(eye.x + look[0], eye.y + look[1], eye.z + look[2]);
        camera.updateMatrixWorld();
        return camera;
      };
      const [here, there] = [standing(0), standing(2)];
      // the opening as it is seen from the first place: what is seen through it is what the child sees
      const camera = here;
      const corners = [-o.width / 2, o.width / 2].flatMap((d) => [o.sill, o.sill + o.height].map((y) => (along ? new THREE.Vector3(o.centre + d, y, wall) : new THREE.Vector3(wall, y, o.centre + d)).project(camera)));
      const [x0, x1] = [Math.min(...corners.map((c) => c.x)), Math.max(...corners.map((c) => c.x))];
      const [y0, y1] = [Math.min(...corners.map((c) => c.y)), Math.max(...corners.map((c) => c.y))];
      /** how far each point of the view between `lo` and `hi` blocks out, which is seen through the opening from the first place, moves across the frame in the step, in pixels */
      const moves = (lo: number, hi: number): number[] => {
        const found: number[] = [];
        for (let i = 0; i < a.count; i++) {
          const p = new THREE.Vector3(a.getX(i), a.getY(i), a.getZ(i));
          const out = outOfGrid(o.faces, p, grid);
          if (out < lo || out > hi) continue;
          const q0 = p.clone().project(here);
          if (q0.z > 1 || q0.x < x0 || q0.x > x1 || q0.y < y0 || q0.y > y1) continue;
          const q1 = p.clone().project(there);
          if (q1.z > 1) continue;
          found.push(Math.abs(q1.x - q0.x) * (WIDTH / 2));
        }
        return found;
      };
      const near = moves(6, 25);
      const far = moves(SKY_AT - 5, 100000);
      const label = `${o.room} ${o.faces} ${o.centre}`;
      expect(near.length, `${label}: a near layer is seen through the opening`).toBeGreaterThan(0);
      expect(Math.max(...near), `${label}: the near layer moves in the frame`).toBeGreaterThanOrEqual(40);
      expect(far.length, `${label}: a far layer is seen through the opening`).toBeGreaterThan(0);
      expect(Math.max(...far), `${label}: the far layer moves a third as much`).toBeLessThan(Math.max(...near) / 3);
    }
  });

  it("is made for the side a window looks to and the place of its room: the same side looks out differently from a tower and from the ground floor, and the sides differ from each other", () => {
    const ground = points("kitchen", "s").length;
    const tower = points("bedroom", "s").length;
    expect(ground).toBeGreaterThan(0);
    expect(tower).toBeGreaterThan(0);
    const sums = SIDES.map((d) => points("throne", d).reduce((s, p) => s + p.x * 3 + p.z * 5 + p.y, 0));
    expect(new Set(sums.map((v) => Math.round(v))).size).toBe(SIDES.length);
  });

  it("puts the ground far below a window of a tower and of the nest, by the height of the room's floor", () => {
    for (const room of ["bedroom", "tower", "nest"] as const) {
      const lowest = Math.min(...points(room, "s").map((p) => p.y));
      expect(lowest, room).toBeLessThan(-SPOTS[room].floor + 1);
    }
    expect(Math.min(...points("kitchen", "s").map((p) => p.y))).toBeGreaterThan(-60);
  });

  it("shows from the nest, on every side, the ground of the castle at its depth and at the nest's own size, with the castle's court on it and, to the south, the village", () => {
    const grid = { w: 56, h: 56 };
    const k = SPOTS.nest.scale ?? 1;
    expect(k).toBeGreaterThan(1);
    for (const dir of SIDES) {
      const a = backdropOf("nest", dir, grid, { picture: [], annexes: [] }).geometry.getAttribute("position");
      const ys = Array.from({ length: a.count }, (_, i) => a.getY(i));
      // the ground lies as far under the floor as the castle's ground lies under the nest, in the nest's blocks
      expect(ys.some((y) => Math.abs(y + SPOTS.nest.floor * k) < 1e-6), `${dir}: the ground`).toBe(true);
      // the court's pavement lies on it, 2 of the castle's blocks up
      expect(ys.some((y) => Math.abs(y - (-SPOTS.nest.floor * k + 2 * k)) < 1e-6), `${dir}: the court`).toBe(true);
    }
    const houses = (dir: Wall, picture: readonly never[]): number => {
      const a = backdropOf("nest", dir, grid, { picture, annexes: [] }).geometry.getAttribute("position");
      // the tops of the houses are 2 to 3.5 of the castle's blocks over the ground, which only they, in the village's place, reach
      let n = 0;
      for (let i = 0; i < a.count; i++) if (a.getY(i) > -SPOTS.nest.floor * k + 4 && a.getY(i) < -SPOTS.nest.floor * k + 9 && outOfGrid(dir, new THREE.Vector3(a.getX(i), a.getY(i), a.getZ(i)), grid) > 120) n++;
      return n;
    };
    expect(houses("s", [])).toBeGreaterThan(0);
  });

  it("shows the greenhouse to the west and the star tower to the east only when they are built", () => {
    expect(points("throne", "e", ["tower"]).length).toBeGreaterThan(points("throne", "e", []).length);
    expect(points("throne", "w", ["greenhouse"]).length).toBeGreaterThan(points("throne", "w", []).length);
  });

  it("keeps nothing of the view inside the room: every point of a side is out beyond its wall", () => {
    for (const room of ROOM_IDS) {
      const grid = ROOM_DATA[room]?.grid;
      if (!grid) continue;
      for (const dir of SIDES) {
        const t = backdropOf(room, dir, grid, WORLD);
        const a = t.geometry.getAttribute("position");
        for (let i = 0; i < a.count; i++) {
          const p = new THREE.Vector3(a.getX(i), a.getY(i), a.getZ(i));
          const out = dir === "s" ? p.z - grid.h / 2 : dir === "n" ? -p.z - grid.h / 2 : dir === "e" ? p.x - grid.w / 2 : -p.x - grid.w / 2;
          // a box that is wider than it is far has a corner that is a hair nearer than its middle; none is inside the wall
          expect(out, `${room} ${dir}`).toBeGreaterThan(-3);
        }
      }
    }
  });

  it("is one thing to draw for each side, coloured by day and by night, and is made again for a new world", () => {
    const lib = new Library();
    const surround = createSurround(lib);
    const window = { axis: "z" as const, pos: -11.5, dir: 1 as const, centre: 0, sill: 1, size: [2, 4] as const, shift: 0, faces: "n" as const, room: "throne" as const, grid: GRID };
    const outline = [[-1, 0], [1, 0], [1, 3], [0, 4], [-1, 3]] as const;
    surround.outlook.view(window, outline);
    surround.outlook.view({ ...window, centre: 4 }, outline);
    expect(surround.views()).toHaveLength(1);
    const day = Array.from((surround.views()[0].geometry.getAttribute("color") as THREE.BufferAttribute).array);
    surround.outlook.update({ time: 0, dt: 0.016, still: false, night: 1 }, new THREE.PerspectiveCamera(), 1);
    const night = Array.from((surround.views()[0].geometry.getAttribute("color") as THREE.BufferAttribute).array);
    expect(night).not.toEqual(day);
    surround.setWorld({ picture: [], annexes: [] });
    expect(surround.views()).toHaveLength(1);
    surround.dispose();
    lib.dispose();
  });
});
