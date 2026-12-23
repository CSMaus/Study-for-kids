import { describe, expect, it } from "vitest";
import { CAMERA_NAMES, cameraFor, type CameraName } from "./cameras";
import { ACTION_ZONE, BUSH_APART, PLATFORM, PLATFORM_HALF, TREE_APART, TREE_CLEARANCE, TREE_REACH, corridor, distanceOutside, hullOf, inZone, plants } from "./layout";
import { makeRng } from "./rng";
import { blockedBy, lift, spawnAnimals, stepAnimal, type Blocked } from "./wander";

const SEEDS = 1000;
/** the width over the height of the pictures the cameras are looked through: a phone with its panel, a tall phone, a wide screen */
const ASPECTS = [390 / 420, 390 / 844, 1200 / 800];
/** the fewest trees the platform is set with, whatever the seed */
const TREES_LEAST = 8;

type Place = { x: [number, number]; z: [number, number]; y: [number, number] };

/** the place of the lesson that each camera is for, as the boxes that must stay in sight */
const PLACES: Record<CameraName, readonly Place[]> = {
  lesson: [{ x: [-5.5, 5.5], z: [-0.5, 4.5], y: [0.5, 2] }],
  house: [
    { x: [-2.5, 1.5], z: [-2.5, 1.5], y: [0.5, 5.5] },
    { x: [-7, 6], z: [2.5, 6.5], y: [0.5, 2] },
  ],
  village: [{ x: [ACTION_ZONE.x0, ACTION_ZONE.x1], z: [ACTION_ZONE.z0, ACTION_ZONE.z1], y: [0.5, 3] }],
  sandbox: [{ x: [-6, 6], z: [-2, 2], y: [0.5, 8] }],
  example: [{ x: [-4, 4], z: [-2, 2], y: [0.5, 3] }],
};

type Vec = readonly [number, number, number];

/** whether the straight way from a camera to a point passes through a box: the box is then in front of the point */
function hides(camera: Vec, point: Vec, box: Place): boolean {
  const lo = [box.x[0], box.y[0], box.z[0]];
  const hi = [box.x[1], box.y[1], box.z[1]];
  let enter = 0;
  let leave = 1;
  for (let a = 0; a < 3; a++) {
    const d = point[a] - camera[a];
    if (d === 0) {
      if (camera[a] < lo[a] || camera[a] > hi[a]) return false;
      continue;
    }
    const t1 = (lo[a] - camera[a]) / d;
    const t2 = (hi[a] - camera[a]) / d;
    enter = Math.max(enter, Math.min(t1, t2));
    leave = Math.min(leave, Math.max(t1, t2));
  }
  return enter < leave;
}

describe("The platform and the plain", () => {
  it("is at least 36 by 36 blocks", () => {
    expect(PLATFORM).toBeGreaterThanOrEqual(36);
  });

  it("keeps the whole of the lesson's place inside the platform", () => {
    expect(ACTION_ZONE.x0).toBeGreaterThan(-PLATFORM_HALF);
    expect(ACTION_ZONE.x1).toBeLessThan(PLATFORM_HALF);
    expect(ACTION_ZONE.z0).toBeGreaterThan(-PLATFORM_HALF);
    expect(ACTION_ZONE.z1).toBeLessThan(PLATFORM_HALF);
  });
});

describe("The hull of the ground between the cameras and the lesson", () => {
  it("is the convex hull of the points, and measures how far outside it a point is", () => {
    const square = hullOf([
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
      [2, 2],
    ]);
    expect(square).toHaveLength(4);
    expect(distanceOutside([2, 2], square)).toBe(0);
    expect(distanceOutside([7, 2], square)).toBeCloseTo(3, 5);
    expect(distanceOutside([7, 8], square)).toBeCloseTo(5, 5);
  });

  it("holds the lesson and every camera's place", () => {
    const hull = corridor();
    expect(distanceOutside([0, 2], hull)).toBe(0);
    for (const name of CAMERA_NAMES) {
      const pose = cameraFor(name, 1);
      expect(distanceOutside([pose.position[0], pose.position[2]], hull), name).toBeLessThan(1e-6);
    }
  });
});

describe("The trees and bushes", () => {
  it("stand at the edges, out of the way between each camera and the lesson, apart from each other, for every seed (W5)", () => {
    const hull = corridor();
    const problems: string[] = [];
    for (let seed = 0; seed < SEEDS; seed++) {
      const { trees, bushes } = plants(seed);
      if (trees.length < TREES_LEAST) problems.push(`${seed}: only ${trees.length} trees`);
      trees.forEach((t, i) => {
        if (distanceOutside(t.at, hull) < TREE_CLEARANCE) problems.push(`${seed}: a tree in the corridor`);
        if (inZone(t.at[0], t.at[1], TREE_REACH)) problems.push(`${seed}: a tree in the lesson`);
        if (Math.abs(t.at[0]) > PLATFORM_HALF || Math.abs(t.at[1]) > PLATFORM_HALF) problems.push(`${seed}: a tree off the platform`);
        for (const u of trees.slice(i + 1)) if (Math.hypot(t.at[0] - u.at[0], t.at[1] - u.at[1]) < TREE_APART) problems.push(`${seed}: two trees too close`);
      });
      bushes.forEach((b, i) => {
        if (inZone(b.at[0], b.at[1], 1)) problems.push(`${seed}: a bush in the lesson`);
        for (const u of bushes.slice(i + 1)) if (Math.hypot(b.at[0] - u.at[0], b.at[1] - u.at[1]) < BUSH_APART) problems.push(`${seed}: two bushes too close`);
      });
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it("hide nothing of the place of the lesson from any of the four cameras, on a phone or a wide screen (W5)", () => {
    const problems: string[] = [];
    for (let seed = 0; seed < SEEDS; seed += 10) {
      const { trees, bushes } = plants(seed);
      const solids: Place[] = [
        ...trees.map((t): Place => ({ x: [t.at[0] - 1.5, t.at[0] + 1.5], z: [t.at[1] - 1.5, t.at[1] + 1.5], y: [0.5, t.height + 3.5] })),
        ...bushes.map((b): Place => ({ x: [b.at[0] - 0.5, b.at[0] + 0.5], z: [b.at[1] - 0.5, b.at[1] + 0.5], y: [0.5, b.tall ? 2.5 : 1.5] })),
      ];
      for (const name of CAMERA_NAMES) {
        for (const aspect of ASPECTS) {
          const camera = cameraFor(name, aspect).position;
          for (const place of PLACES[name]) {
            for (let x = place.x[0]; x <= place.x[1]; x += 1) {
              for (let z = place.z[0]; z <= place.z[1]; z += 1) {
                for (const y of place.y) if (solids.some((s) => hides(camera, [x, y, z], s))) problems.push(`${seed} ${name} ${aspect.toFixed(2)} ${x},${y},${z}`);
              }
            }
          }
        }
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it("are reproducible: one seed, one set of trees", () => {
    expect(plants(5)).toEqual(plants(5));
    expect(plants(5)).not.toEqual(plants(6));
  });
});

describe("The animals", () => {
  const STEPS = 400;
  const DT = 0.05;

  it("never walk into the lesson's place, onto a tree or a bush, or off the platform, whatever the seed (W5)", () => {
    const problems: string[] = [];
    for (let seed = 0; seed < SEEDS; seed++) {
      const set = plants(seed);
      const blocked = blockedBy(set);
      const rng = makeRng(seed);
      let animals = spawnAnimals(seed, blocked);
      if (animals.length !== 5) problems.push(`${seed}: ${animals.length} animals`);
      for (let step = 0; step < STEPS; step++) {
        animals = animals.map((a) => stepAnimal(a, DT, rng, blocked));
        for (const a of animals) {
          if (inZone(a.x, a.z)) problems.push(`${seed} ${step}: in the lesson`);
          if (Math.abs(a.x) >= PLATFORM_HALF || Math.abs(a.z) >= PLATFORM_HALF) problems.push(`${seed} ${step}: off the platform`);
          if (set.trees.some((t) => Math.hypot(t.at[0] - a.x, t.at[1] - a.z) <= TREE_REACH)) problems.push(`${seed} ${step}: in a tree`);
          if (set.bushes.some((b) => Math.hypot(b.at[0] - a.x, b.at[1] - a.z) <= 0.5)) problems.push(`${seed} ${step}: in a bush`);
        }
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it("do not pass through a building: no animal stands on a place the building holds", () => {
    const wall: Blocked = (x, z) => Math.abs(x - 12) < 3 && z > -6 && z < 6;
    const problems: string[] = [];
    for (let seed = 0; seed < SEEDS; seed++) {
      const blocked = blockedBy(plants(seed), wall);
      const rng = makeRng(seed);
      let animals = spawnAnimals(seed, blocked);
      for (let step = 0; step < STEPS; step++) {
        animals = animals.map((a) => stepAnimal(a, DT, rng, blocked));
        if (animals.some((a) => wall(a.x, a.z))) problems.push(`${seed} ${step}`);
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it("do move, and hop while they do: the rabbits higher than the cats", () => {
    const blocked = blockedBy(plants(3));
    const rng = makeRng(3);
    let animals = spawnAnimals(3, blocked);
    const start = animals.map((a) => `${a.x},${a.z}`);
    let highest = { bunny: 0, cat: 0 };
    for (let step = 0; step < 2000; step++) {
      animals = animals.map((a) => stepAnimal(a, DT, rng, blocked));
      for (const a of animals) highest = { ...highest, [a.kind]: Math.max(highest[a.kind], lift(a)) };
    }
    expect(animals.map((a) => `${a.x},${a.z}`)).not.toEqual(start);
    expect(highest.bunny).toBeGreaterThan(highest.cat);
    expect(highest.cat).toBeGreaterThan(0);
  });

  it("are three white and pink rabbits and two cats", () => {
    const kinds = spawnAnimals(1, blockedBy(plants(1))).map((a) => a.kind);
    expect(kinds.filter((k) => k === "bunny")).toHaveLength(3);
    expect(kinds.filter((k) => k === "cat")).toHaveLength(2);
  });
});
