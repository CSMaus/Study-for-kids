import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { FOLLOW_GAP, FOLLOW_TIME, HEART_AT, HEART_LIFE, HEART_RISE, HERO_ROOM, MEMORY, PET_REACH, PET_ROOM, STROKE_TIME, apart, heartsAt, nearestPet, poseOf, spawnPets, stepPet, stroke, type Free, type HeroAt, type Pet, type PetSpot } from "./pets";
import { createPets } from "./petsView";
import { makeRng } from "./rng";

const OPEN: Free = () => true;
const ZONE = { x0: -4, x1: 4, z0: -4, z1: 4 };
const SPOTS: readonly PetSpot[] = [
  { kind: "cat", coat: "ginger", zone: ZONE, floor: 0, reach: 5 },
  { kind: "bunny", coat: "white", zone: ZONE, floor: 0, reach: 5 },
];
const DT = 1 / 60;

const pet = (kind: Pet["kind"], x: number, z: number, more: Partial<Pet> = {}): Pet => ({ ...spawnPets([{ kind, coat: kind === "cat" ? "grey" : "white", zone: { x0: x, x1: x, z0: z, z1: z }, floor: 0, reach: 5 }], makeRng(1), OPEN)[0], ...more });
const hero = (x: number, z: number, yaw = 0, floor = 0): HeroAt => ({ x, z, floor, ax: Math.sin(yaw), az: Math.cos(yaw) });
/** the animal after some seconds of frames, and all that was heard meanwhile */
function run(p: Pet, seconds: number, h: HeroAt | null, free: Free = OPEN, still = false): { pet: Pet; heard: string[] } {
  const rng = makeRng(7);
  const heard: string[] = [];
  let now = p;
  for (let t = 0; t < seconds; t += DT) {
    const next = stepPet(now, DT, h, rng, free, still);
    now = next.pet;
    heard.push(...next.heard);
  }
  return { pet: now, heard };
}

describe("The animal the key of action strokes", () => {
  it("is the nearest of those within 1.6 blocks that the hero looks towards", () => {
    expect(PET_REACH).toBe(1.6);
    const near = pet("cat", 0, 1, { id: 1 });
    const nearer = pet("bunny", 0.3, 0.6, { id: 2 });
    const far = pet("cat", 0, 1.7, { id: 3 });
    expect(nearestPet([far], hero(0, 0))).toBeNull();
    expect(nearestPet([far, near], hero(0, 0))?.id).toBe(1);
    expect(nearestPet([far, near, nearer], hero(0, 0))?.id).toBe(2);
  });

  it("is none when the hero looks away from it, stands on another height, or the animal has no home", () => {
    const one = pet("cat", 0, 1);
    expect(nearestPet([one], hero(0, 0, Math.PI))).toBeNull();
    expect(nearestPet([one], hero(0, 0, Math.PI / 2))).toBeNull();
    expect(nearestPet([one], hero(0, 0, 0, 2))).toBeNull();
    expect(nearestPet([{ ...one, placed: false }], hero(0, 0))).toBeNull();
    // the hero that stands over it strokes it whichever way it looks
    expect(nearestPet([pet("cat", 0, 0.2)], hero(0, 0, Math.PI))).not.toBeNull();
  });
});

describe("What a stroke does", () => {
  it("is the first joy, then the second, then the animal follows the hero for 15 seconds a block and a half behind, and goes back to its day", () => {
    const h = hero(0, 0);
    const first = stroke(pet("cat", 0, 1));
    expect([first.mood, first.stage]).toEqual(["petted", 1]);
    const after = run(first, STROKE_TIME + 0.1, h).pet;
    expect([after.mood, after.stage]).toEqual(["roam", 1]);
    const second = stroke(after);
    expect([second.mood, second.stage]).toEqual(["petted", 2]);
    const follows = run(second, STROKE_TIME + 0.1, h).pet;
    expect(follows.mood).toBe("follow");
    expect([FOLLOW_TIME, FOLLOW_GAP]).toEqual([15, 1.5]);
    // the hero walks away: the animal comes after it and stops a block and a half behind
    const away = hero(6, 0);
    const came = run(follows, 5, away).pet;
    expect(came.mood).toBe("follow");
    expect(Math.hypot(came.x - away.x, came.z - away.z)).toBeGreaterThan(FOLLOW_GAP - 0.01);
    expect(Math.hypot(came.x - away.x, came.z - away.z)).toBeLessThan(FOLLOW_GAP + 0.3);
    const done = run(came, FOLLOW_TIME, away).pet;
    expect([done.mood, done.stage]).toEqual(["roam", 0]);
  });

  it("is the first again when the first was long ago", () => {
    const after = run(stroke(pet("bunny", 0, 1)), STROKE_TIME + MEMORY + 1, hero(0, 0)).pet;
    expect(after.stage).toBe(0);
    expect(stroke(after).stage).toBe(1);
  });

  it("makes the animal stand and turn to the hero while it lasts", () => {
    const start = stroke(pet("cat", 0, 1, { heading: 0 }));
    const mid = run(start, 1, hero(0, 0)).pet;
    expect([mid.x, mid.z, mid.moving]).toEqual([0, 1, false]);
    expect(Math.cos(mid.heading - Math.PI)).toBeCloseTo(1, 3);
  });

  it("lifts three hearts, the first 0.15 seconds after the press, each for 1.2 seconds and 1.2 blocks up, and says each of them; one with less motion", () => {
    expect([HEART_AT.length, HEART_AT[0], HEART_LIFE, HEART_RISE]).toEqual([3, 0.15, 1.2, 1.2]);
    const all = run(stroke(pet("cat", 0, 1)), STROKE_TIME + 0.1, hero(0, 0));
    expect(all.heard).toEqual(["heart", "heart", "heart"]);
    const still = run(stroke(pet("cat", 0, 1)), STROKE_TIME + 0.1, hero(0, 0), OPEN, true);
    expect(still.heard).toEqual(["heart"]);
    expect(still.pet.mood).toBe("roam");
    const mid = { ...stroke(pet("cat", 0, 1)), t: HEART_AT[0] + HEART_LIFE / 2 };
    const seen = heartsAt(mid, false);
    expect(seen.length).toBeGreaterThanOrEqual(2);
    expect(seen[0].rise).toBeCloseTo(HEART_RISE / 2, 5);
    expect(heartsAt(mid, true)).toHaveLength(1);
    expect(heartsAt({ ...mid, t: HEART_AT[0] + HEART_LIFE }, true)[0].size).toBeCloseTo(0, 5);
  });

  it("arches the back of a cat in a quarter of a second with a little overshoot, and rolls it over at the second stroke", () => {
    const cat = stroke(pet("cat", 0, 1));
    const arches = [0.05, 0.15, 0.2, 0.25, 0.6].map((t) => poseOf({ ...cat, t }, t, false).arch);
    expect(arches[0]).toBeLessThan(arches[1]);
    expect(Math.max(...arches)).toBeGreaterThan(1);
    expect(arches[4]).toBeCloseTo(1, 5);
    const pose = poseOf({ ...cat, t: 1 }, 1, false);
    expect([pose.eyesShut, pose.tail]).toEqual([true, 1]);
    const rolled = poseOf({ ...stroke(cat), t: 1 }, 1, false);
    expect(rolled.roll).toBeCloseTo(1, 5);
  });

  it("lays the ears of a rabbit back, thumps its foot, squats and then hops; the second stroke stands it up tall", () => {
    const bunny = stroke(pet("bunny", 0, 1));
    const at = (t: number) => poseOf({ ...bunny, t }, t, false);
    expect(at(0.6).ears).toBeCloseTo(1, 5);
    expect(Math.max(...[0.5, 0.55, 0.6, 0.65, 0.7].map((t) => at(t).thump))).toBeGreaterThan(0.04);
    expect(at(1.4).squash).toBeLessThan(0.8);
    expect(at(1.4).lift).toBe(0);
    expect(at(1.66).lift).toBeGreaterThan(0.6);
    expect(at(2.15).lift).toBe(0);
    expect(poseOf({ ...stroke(bunny), t: 1 }, 1, false).pitch).toBeLessThan(-0.9);
  });

  it("with less motion moves nothing: no hop, no arch, no roll", () => {
    for (const kind of ["cat", "bunny"] as const) {
      for (const t of [0.2, 0.6, 1.3, 1.66]) {
        const pose = poseOf({ ...stroke(stroke(pet(kind, 0, 1))), t }, t, true);
        expect([pose.lift, pose.arch, pose.roll, pose.pitch, pose.squash, pose.thump, pose.swing]).toEqual([0, 0, 0, 0, 1, 0, 0]);
      }
    }
    const stood = run(pet("bunny", 0, 1, { tx: 3, tz: 3 }), 2, null, OPEN, true).pet;
    expect([stood.x, stood.z]).toEqual([0, 1]);
  });
});

describe("The animals that roam", () => {
  it("never stand on ground that is not free, roaming or following", () => {
    const free: Free = (x, z) => Math.abs(x) < 3 && Math.abs(z) < 3;
    let p = pet("bunny", 0, 0);
    const rng = makeRng(3);
    for (let n = 0; n < 60 * 120; n++) {
      p = stepPet(p, DT, null, rng, free).pet;
      expect(free(p.x, p.z, 0)).toBe(true);
    }
    // it follows the hero to the edge of its ground and waits there
    const follows = run({ ...stroke(stroke(pet("cat", 0, 0))), t: STROKE_TIME }, 4, hero(8, 0), free).pet;
    expect(follows.x).toBeLessThan(3);
    expect(follows.x).toBeGreaterThan(2.5);
  });

  it("find a home each in the zone, and one that finds none is not there until its ground is free", () => {
    const made = spawnPets(SPOTS, makeRng(2), OPEN);
    expect(made.every((p) => p.placed && Math.abs(p.x) <= 4 && Math.abs(p.z) <= 4)).toBe(true);
    const none = spawnPets(SPOTS, makeRng(2), () => false);
    expect(none.some((p) => p.placed)).toBe(false);
    expect(stepPet(none[0], DT, null, makeRng(1), OPEN).pet).toBe(none[0]);
  });
});

describe("The body of an animal", () => {
  const settled = (pets: Pet[], h: HeroAt | null, free: Free = OPEN): Pet[] => {
    let now = pets;
    for (let n = 0; n < 60; n++) now = apart(now, h, DT, free);
    return now;
  };
  const far = (a: { x: number; z: number }, b: { x: number; z: number }): number => Math.hypot(a.x - b.x, a.z - b.z);

  it("is never in the hero nor in another animal: it steps aside", () => {
    const h = hero(0, 0);
    const [cat, bunny] = settled([pet("cat", 0.2, 0.1, { id: 1 }), pet("bunny", 0.3, 0.2, { id: 2 })], h);
    expect(far(cat, h)).toBeGreaterThanOrEqual(HERO_ROOM - 0.01);
    expect(far(bunny, h)).toBeGreaterThanOrEqual(HERO_ROOM - 0.01);
    expect(far(cat, bunny)).toBeGreaterThanOrEqual(PET_ROOM - 0.01);
  });

  it("steps along a wall and never into it, and the hero on another height does not move it", () => {
    const free: Free = (_, z) => z < 0.5;
    const p = settled([pet("cat", 0.1, 0.4)], hero(0, 0), free)[0];
    expect(free(p.x, p.z, 0)).toBe(true);
    expect(far(p, { x: 0, z: 0 })).toBeGreaterThanOrEqual(HERO_ROOM - 0.01);
    expect(settled([pet("cat", 0.1, 0.4)], hero(0, 0, 0, 3))[0].x).toBe(0.1);
  });
});

describe("The picture of the animals", () => {
  it("is two calls to the screen whatever their number: the boxes of all of them, and the hearts", () => {
    const guest = createPets(5, SPOTS, OPEN);
    const meshes: THREE.Mesh[] = [];
    guest.object.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
    });
    expect(meshes).toHaveLength(2);
    expect(meshes.every((m) => (m as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(m.material))).toBe(true);
    // a stroke is heard, and its hearts are drawn while they rise
    guest.lead(hero(guest.pets()[0].x, guest.pets()[0].z - 1));
    expect(guest.near()?.id).toBe(0);
    expect(guest.stroke(0)).toBe("cat");
    for (let n = 0; n < 40; n++) guest.advance({ time: n * DT, dt: DT, still: false, night: 0 });
    expect(guest.heard()).toEqual(["cat", "heart", "heart"]);
    expect((meshes[1] as THREE.InstancedMesh).count).toBeGreaterThan(0);
    guest.dispose();
  });
});
