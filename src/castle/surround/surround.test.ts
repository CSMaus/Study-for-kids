import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { ROOM_IDS, type RoomId } from "../ids";
import type { Picture } from "@/world/vocabulary";
import { Library } from "../kit/library";
import { OUTSIDE_VIEW, RELEASE } from "../kit/outlook";
import type { Wall } from "../types";
import { ROOM_DATA } from "../rooms/registry";
import { Mesher, NIGHT_COLOUR, tintAt } from "./mesher";
import { backdropOf } from "./scenes";
import { SKY_AT, SPOTS } from "./spots";
import { SPARE_VIEWS, createSurround } from "./surround";

/**
 * the view out of the windows is geometry at real depths (40-WALK.md, section 5): a step to the side moves a near thing in the picture much more than a far one, what is seen depends on the wall
 * and on the place of the room in the castle, a tower sees the ground far below, and the village the child has built is in the view to the south.
 */

const GRID = { w: 30, h: 24 };
const SIDES: readonly Wall[] = ["n", "s", "w", "e"];
const WORLD = { picture: [], annexes: ["greenhouse", "tower"] as const };
/** the view of the vestibule's south side, in triangles: it was some 48 000 with every face of every block */
const MOST_VIEW_TRIANGLES = 36000;
/** the most triangles of the view of one side of any room, the faces between blocks left out (a side was up to 35 000 before) */
const MOST_SIDE_TRIANGLES = 9000;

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

  it("is one thing to draw for each side, coloured by day and by night in its shader (nothing is coloured again on the page), and is made again only for a new world", () => {
    const lib = new Library();
    const picture: Picture = [];
    const surround = createSurround(lib, { picture, annexes: [] });
    const window = { axis: "z" as const, pos: -11.5, dir: 1 as const, centre: 0, sill: 1, size: [2, 4] as const, shift: 0, faces: "n" as const, room: "throne" as const, grid: GRID };
    const outline = [[-1, 0], [1, 0], [1, 3], [0, 4], [-1, 3]] as const;
    surround.outlook.view(window, outline);
    surround.outlook.view({ ...window, centre: 4 }, outline);
    expect(surround.views()).toHaveLength(1);
    const [view] = surround.views();
    const day = Array.from(view.geometry.getAttribute("color").array);
    const dark = Array.from(view.geometry.getAttribute(NIGHT_COLOUR).array);
    expect(dark).not.toEqual(day);
    // the shader mixes the two by the night the outlook is told
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: "#include <color_vertex>", fragmentShader: "" };
    view.material.onBeforeCompile(shader as never, null as never);
    expect(shader.vertexShader).toContain(`mix( color.rgb, ${NIGHT_COLOUR}, night )`);
    surround.outlook.update({ time: 0, dt: 0.016, still: false, night: 1 }, new THREE.PerspectiveCamera(), 1);
    expect(shader.uniforms.night.value).toBe(1);
    expect(Array.from(view.geometry.getAttribute("color").array)).toEqual(day);
    const mixed = tintAt(view.geometry, 1);
    expect(Math.max(...dark.map((v, i) => Math.abs(v - mixed[i])))).toBeLessThan(1e-6);
    // one material seen from both sides is drawn in one pass
    expect((view.material as THREE.MeshBasicMaterial).forceSinglePass).toBe(true);
    // the same world again makes nothing; a new one makes the view again
    surround.setWorld({ picture, annexes: [] });
    expect(surround.views()[0].geometry).toBe(view.geometry);
    surround.setWorld({ picture: [], annexes: ["tower"] });
    expect(surround.views()).toHaveLength(1);
    expect(surround.views()[0].geometry).not.toBe(view.geometry);
    surround.dispose();
    lib.dispose();
  });

  it("draws the view of a side once in a drawing, whatever the number of its windows, and not at all when no window of the side is seen from the room", () => {
    const lib = new Library();
    const surround = createSurround(lib, WORLD);
    const grid = ROOM_DATA.vestibule?.grid as { w: number; h: number };
    const scene = new THREE.Scene();
    // the six windows of the vestibule and its entrance: all in the south wall
    for (const centre of [-12, -5.5, -2.4, 0, 2.4, 5.5, 12]) {
      const window = { axis: "z" as const, pos: grid.h / 2, dir: -1 as const, centre, sill: 1, size: [2, 9.5] as const, shift: 0, faces: "s" as const, room: "vestibule" as const, grid };
      scene.add(surround.outlook.view(window, [[-1, 0], [-1, 9], [1, 9], [1, 0]]));
    }
    scene.updateMatrixWorld(true);
    const meshes: THREE.Mesh[] = [];
    scene.traverse((o) => void ((o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh)));
    const views = meshes.filter((m) => m.userData[OUTSIDE_VIEW] === true);
    const marks = meshes.filter((m) => (m.material as THREE.Material).stencilFunc === THREE.AlwaysStencilFunc);
    expect(views).toHaveLength(7);
    expect(marks).toHaveLength(7);
    // the windows of the side share one number of the stencil
    expect(new Set(marks.map((m) => (m.material as THREE.Material).stencilRef)).size).toBe(1);
    let frame = 0;
    /** one drawing as three.js makes it: the masks three.js finds in the camera's sight, then the views; how many views draw */
    const draw = (eye: readonly [number, number, number], look: readonly [number, number, number]): number => {
      const camera = new THREE.PerspectiveCamera(60, 1.5, 0.1, 700);
      camera.position.set(...eye);
      camera.lookAt(...look);
      camera.updateMatrixWorld();
      const sight = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const renderer = { info: { render: { frame: ++frame } } } as unknown as THREE.WebGLRenderer;
      for (const m of marks) if (sight.intersectsObject(m)) m.onBeforeRender(renderer, scene, camera, m.geometry, m.material as THREE.Material, null as never);
      let drawn = 0;
      for (const v of views) {
        v.onBeforeRender(renderer, scene, camera, v.geometry, v.material as THREE.Material, null as never);
        if (v.geometry.drawRange.count > 0) drawn++;
        v.onAfterRender(renderer, scene, camera, v.geometry, v.material as THREE.Material, null as never);
      }
      return drawn;
    };
    expect(draw([0, 1.6, 0], [0, 1.6, 10]), "facing the south wall").toBe(1);
    expect(draw([0, 1.6, 0], [0, 1.6, -10]), "facing the north wall").toBe(0);
    expect(draw([0, 1.6, grid.h], [0, 1.6, 0]), "from outside, behind the windows").toBe(0);
    surround.dispose();
    lib.dispose();
  });

  it("makes a view ahead a part at a time, and a window then finds it made; a side no window shows any more is kept for the room that comes back", () => {
    const lib = new Library();
    const surround = createSurround(lib, WORLD);
    const grid = ROOM_DATA.vestibule?.grid as { w: number; h: number };
    const warm = surround.outlook.warm?.("vestibule", "s", grid);
    let parts = 0;
    while (warm && !warm.next().done) parts++;
    expect(parts).toBeGreaterThan(4);
    expect(surround.spares()).toEqual([{ room: "vestibule", dir: "s" }]);
    const window = { axis: "z" as const, pos: grid.h / 2, dir: -1 as const, centre: 2.4, sill: 1, size: [1.5, 9.5] as const, shift: 0, faces: "s" as const, room: "vestibule" as const, grid };
    const first = surround.outlook.view(window, [[-1, 0], [1, 0], [0, 3]]);
    expect(surround.spares()).toHaveLength(0);
    const made = surround.views()[0].geometry;
    (first.userData[RELEASE] as () => void)();
    expect(surround.views()).toHaveLength(0);
    expect(surround.spares()).toHaveLength(1);
    surround.outlook.view(window, [[-1, 0], [1, 0], [0, 3]]);
    expect(surround.views()[0].geometry).toBe(made);
    // no more are kept than the number says
    for (const room of ROOM_IDS) for (const dir of SIDES) {
      const w = surround.outlook.warm?.(room, dir, GRID);
      while (w && !w.next().done);
    }
    expect(surround.spares().length).toBeLessThanOrEqual(SPARE_VIEWS);
    surround.dispose();
    lib.dispose();
  });

  it("leaves out the faces no one in the room sees: the bottom of a block on the floor and the face turned away from the room beyond the wall", () => {
    const m = new Mesher({ axis: 2, sign: 1, beyond: 13.5 });
    m.box(0, 0, 40, 2, 2, 2, 0, 0);
    expect(m.count, "on the floor, far beyond the south wall").toBe(4);
    m.box(0, 3, 40, 2, 2, 2, 0, 0);
    expect(m.count - 4, "above the floor: its bottom is seen").toBe(5);
    const all = new Mesher();
    all.box(0, 0, 40, 2, 2, 2, 0, 0);
    expect(all.count, "with no side given, only the bottom on the floor").toBe(5);
    // the view of the vestibule's south side is lighter for it
    const grid = ROOM_DATA.vestibule?.grid as { w: number; h: number };
    const triangles = (backdropOf("vestibule", "s", grid, WORLD).geometry.index?.count ?? 0) / 3;
    expect(triangles).toBeLessThan(MOST_VIEW_TRIANGLES);
  });

  it("leaves out the face of a cube that lies against a cube of its size (the ground, a tree, a house are blocks side by side), and no view of any room is heavy", () => {
    const m = new Mesher();
    m.box(0, 2, 40, 2, 2, 2, 0, 0);
    m.box(2, 2, 40, 2, 2, 2, 0, 0);
    m.box(0, 4, 40, 2, 2, 2, 0, 0);
    // three cubes in an L: 3 x 6 faces less the two sides met, each made of two faces, and nothing on the floor
    expect(m.count).toBe(3 * 6 - 2 * 2);
    // a cube of another size beside it hides nothing
    const mixed = new Mesher();
    mixed.box(0, 2, 40, 2, 2, 2, 0, 0);
    mixed.box(1.5, 2, 40, 1, 1, 1, 0, 0);
    expect(mixed.count).toBe(12);
    for (const [room, data] of Object.entries(ROOM_DATA)) {
      if (!data?.grid) continue;
      for (const dir of SIDES) {
        const t = (backdropOf(room as RoomId, dir, data.grid, WORLD).geometry.index?.count ?? 0) / 3;
        expect(t, `${room} ${dir}`).toBeLessThan(MOST_SIDE_TRIANGLES);
      }
    }
  });
});
