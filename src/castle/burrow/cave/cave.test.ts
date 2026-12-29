import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { burrowPlace } from "../../walk/burrow";
import { canStand, cellOfNode, centreX, centreZ, reach } from "../../walk/grid";
import { doorsBetween } from "../../walk/memory";
import { inZone } from "../../walk/place";
import { CAVE_WAY } from "../ids";
import { CAVE, ENDS, FRAMES, POST, middleAt, wallAt } from "./data";
import { place as cave } from "./index";
import { CAVE_ROOF, caveLife } from "./life";

/** the cave behind the mine of the dragons as a place of the walk: a narrow tunnel with one way in and out, walked from end to end, whose drawn rock is where the hero is stopped */
const place = burrowPlace(cave);
const c = place.cells;
const spawn = place.spawns[CAVE_WAY];

describe("The cave behind the mine", () => {
  it("is one way from the world, and its door leads back there by the key, with a line of its own", () => {
    expect(doorsBetween("world", "cave")).toBe(1);
    expect(place.doors.map((d) => [d.id, d.to, d.key, d.say])).toEqual([[CAVE_WAY, "world", true, "walk.cave.out"]]);
    for (const lang of ["ru", "en", "fr", "ko"] as const)
      for (const id of ["walk.cave.in", "walk.cave.out", "walk.ground.cave"]) expect(textsOf("castle/walk", lang)?.lines[id]?.trim(), `${lang} ${id}`).toBeTruthy();
  });

  it("takes the hero in on the path, clear of the way out, and lets it walk from the daylight to the fallen rock", () => {
    expect(canStand(c, spawn.x, spawn.z, spawn.floor)).toBe(true);
    expect(inZone(place.doors[0].zone, spawn.x, spawn.z)).toBe(false);
    const been = reach(c, spawn);
    let [far, near, door] = [Infinity, -Infinity, 0];
    for (const node of been) {
      const n = cellOfNode(node);
      const [x, z] = [centreX(c, n), centreZ(c, n)];
      far = Math.min(far, z);
      near = Math.max(near, z);
      if (inZone(place.doors[0].zone, x, z)) door++;
      expect(Math.abs(x - middleAt(z).x), `${x}; ${z}`).toBeLessThan(wallAt(z) + 0.1);
    }
    expect(door).toBeGreaterThan(8);
    expect(near).toBeGreaterThan(ENDS.south - 1.2);
    expect(far).toBeLessThan(ENDS.north + 3);
  });

  it("stays inside its grid, and its timbers leave the path free", () => {
    for (let z: number = ENDS.north; z <= ENDS.south; z += 0.25) expect(Math.abs(middleAt(z).x) + wallAt(z), `${z}`).toBeLessThan(CAVE.w / 2);
    for (const z of FRAMES) expect(wallAt(z) - POST.in - POST.thick / 2).toBeGreaterThan(1);
    expect(CAVE_ROOF).toBeGreaterThan(3);
  });

  it("is drawn whole: every face of the rock looks into the tunnel, none stands before the line the hero is stopped at, and no number is broken", () => {
    const life = caveLife();
    const rock = life.object.getObjectByName("cave.rock") as THREE.Mesh;
    const at = rock.geometry.getAttribute("position");
    const face = rock.geometry.getAttribute("normal");
    for (let k = 0; k < at.count * 3; k++) if (!Number.isFinite(at.array[k]) || !Number.isFinite(face.array[k])) throw new Error(`broken at ${k}`);
    // rays from the middle of the way to both sides and up meet a face that looks back at them, not nearer than the wall is
    rock.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    for (let z = ENDS.north + 4; z < ENDS.south - 1; z += 1.3) {
      if (FRAMES.some((f) => Math.abs(f - z) < 0.8)) continue;
      const { x } = middleAt(z);
      for (const side of [-1, 1]) {
        ray.set(new THREE.Vector3(x, 1.5, z), new THREE.Vector3(side, 0, 0));
        const [hit] = ray.intersectObject(rock);
        expect(hit, `${side} at ${z}`).toBeDefined();
        expect(hit.distance, `${side} at ${z}`).toBeGreaterThan(wallAt(z) - 0.35);
      }
      ray.set(new THREE.Vector3(x, 1.5, z), new THREE.Vector3(0, 1, 0));
      expect(ray.intersectObject(rock)[0]?.distance, `roof at ${z}`).toBeGreaterThan(1.3);
      ray.set(new THREE.Vector3(x, 1.5, z), new THREE.Vector3(0, -1, 0));
      expect(ray.intersectObject(rock)[0]?.distance, `floor at ${z}`).toBeGreaterThan(1.3);
    }
    life.release?.();
  });
});
