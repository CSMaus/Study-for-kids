import * as THREE from "three";
import { afterAll, describe, expect, it } from "vitest";
import { pointsOf, poseNow } from "../../dragon/check";
import { dragonCapsules } from "../../dragon/bodies";
import { NEXT, REST, type StateName } from "../../dragon/states";
import { recordRoom, solidsOf } from "../../kit/builder";
import { Library } from "../../kit/library";
import { skyOutlook } from "../../kit/outlook";
import { realizeRoom } from "../../kit/realize";
import { createRoomStage } from "../../kit/roomStage";
import type { Body, Item } from "../../types";
import { DRAGON_AT, DRAGON_TURN, DRAGON_SCALE, nestDragon, releaseNestDragon } from "./build-live";
import { RADIUS, RIM, data } from "./data";
import { room } from "./index";

/**
 * the nest and the dragon in it (docs/story-pack-k2-cas/30-DRAGON.md, 7 and 9): the things the pack names are there at once, no chest; in every state of rest no part
 * of the dragon's body enters the rim of logs, the trough, the braziers or the little tower; the nest with the dragon and the fire asks the screen for no more than 200
 * things; the dragon is brought to the time of each frame that is drawn, and sits on guard when the frames come with no time passed.
 */

const items = recordRoom(room).items;
const MOST_DRAWS = 200;
/** how far into a thing a point of the dragon may be before it is called in it */
const SHALLOW = 0.02;

const boxesOf = (list: readonly Item[]): { min: THREE.Vector3; max: THREE.Vector3; part: string }[] =>
  list
    .filter((i): i is Extract<Item, { kind: "box" }> => i.kind === "box")
    .map((i) => ({ min: new THREE.Vector3(i.at[0] - i.size[0] / 2, i.at[1], i.at[2] - i.size[2] / 2), max: new THREE.Vector3(i.at[0] + i.size[0] / 2, i.at[1] + i.size[1], i.at[2] + i.size[2] / 2), part: i.part }));

describe("The nest, as the pack says", () => {
  it("has no chest, no seat, no find and no set: everything is there at once, in one layer", () => {
    expect(data.chests).toHaveLength(0);
    expect(data.seats).toHaveLength(0);
    expect(data.finds).toHaveLength(0);
    expect(data.set).toBeNull();
    expect(new Set(items.map((i) => i.layer))).toEqual(new Set(["always"]));
  });

  it("has an open round floor of radius 26.6 on the top of the tower, a parapet of two blocks with a merlon at every other place, and a gap in the east", () => {
    expect(RADIUS).toBe(26.6);
    const parapet = boxesOf(items.filter((i) => i.part === "parapet"));
    const walls = parapet.filter((b) => b.max.y - b.min.y > 2);
    const merlons = parapet.filter((b) => b.min.y >= 1.99 && b.max.y - b.min.y < 1.01);
    expect(walls.length).toBeGreaterThan(100);
    expect(merlons.length).toBeGreaterThan(30);
    expect(merlons.length).toBeLessThan(walls.length);
    // the gap: low blocks only, on the east side, and none of them is a merlon or a high wall
    const low = parapet.filter((b) => b.max.y - b.min.y < 0.7);
    expect(low.length).toBeGreaterThan(5);
    for (const b of low) {
      expect(b.min.x).toBeGreaterThan(0);
      expect(Math.abs(b.min.z)).toBeLessThanOrEqual(5);
    }
    // nobody falls through it: a body lies along its line that is not seen
    const guard = items.find((i) => i.part === "gap-guard");
    expect(guard && guard.kind === "custom" && guard.bodies !== "none" && guard.bodies.length).toBe(1);
  });

  it("has the oval of logs in three layers, of half axes 20 and 17, and the straw in it", () => {
    const logs = boxesOf(items.filter((i) => i.part === "rim"));
    expect(logs.length).toBe(56 + 48 + 28);
    const centre = logs.map((b) => new THREE.Vector3().addVectors(b.min, b.max).multiplyScalar(0.5));
    for (const c of centre) expect(((c.x - RIM.x) / RIM.rx) ** 2 + (c.z / RIM.rz) ** 2).toBeLessThan(1.1);
    for (const c of centre) expect(((c.x - RIM.x) / RIM.rx) ** 2 + (c.z / RIM.rz) ** 2).toBeGreaterThan(0.6);
    expect(items.some((i) => i.part === "straw")).toBe(true);
  });

  it("has four braziers with a fire each, two banners at the gap, the crystal on its pedestal, the gleam, the trough with a bucket, crates, barrels, bales, a stock of logs, the little tower with its fogged doorway", () => {
    expect(new Set(items.filter((i) => i.part.startsWith("brazier-")).map((i) => i.part)).size).toBe(4);
    expect(new Set(items.filter((i) => i.part.startsWith("banner-")).map((i) => i.part)).size).toBe(2);
    for (const part of ["crystal", "gleam", "trough", "crates", "logstock", "tower", "marks", "dragon"]) expect(items.some((i) => i.part === part), part).toBe(true);
    expect(items.filter((i) => i.part.startsWith("barrel-")).length).toBe(2);
    expect(items.filter((i) => i.part.startsWith("bale-")).length).toBeGreaterThan(2);
    const fog = items.find((i) => i.kind === "fog");
    expect(fog && fog.part).toBe("open.gallery-nest");
    // a halo for each brazier fire (twice), the crystal (twice) and the gleam
    expect(items.filter((i) => i.kind === "halo").length).toBe(4 * 2 + 2 + 1);
    expect(items.filter((i) => i.kind === "light").length).toBe(3);
  });

  it("puts the trough before the place where the dragon lays its head, on the east side", () => {
    const trough = items.find((i) => i.part === "trough");
    expect(trough && trough.kind === "custom").toBe(true);
    const bowl = trough && trough.kind === "custom" && trough.bodies !== "none" ? (trough.bodies[0] as Extract<Body, { shape: "round" }>) : null;
    expect(bowl && bowl.at[0]).toBeGreaterThan(15);
    expect(bowl && bowl.radius).toBeGreaterThan(2);
  });

  it("makes its solids from the things that are bodies: the tower, the braziers, the banner poles, the crates, the barrels, the trough, the guard; not the logs of the rim", () => {
    const parts = new Set(solidsOf(items).map((s) => s.part));
    for (const p of ["tower", "crates", "trough", "gap-guard", "crystal"]) expect(parts.has(p), p).toBe(true);
    expect(parts.has("rim")).toBe(false);
  });
});

/* ---------- the dragon against the things of the nest ---------- */

let lib: Library | null = null;
afterAll(() => {
  releaseNestDragon();
  lib?.dispose();
});

function realized() {
  lib = new Library(1);
  const scene = realizeRoom(room, lib, skyOutlook(lib));
  return scene;
}

/** the bodies of the nest the dragon must not enter: the logs of the rim, the braziers, the tower, the banners' poles, the crates, the bales, the logs, as boxes; the trough as round bodies */
const obstacles = (): { boxes: { min: THREE.Vector3; max: THREE.Vector3; part: string }[]; rounds: Extract<Body, { shape: "round" }>[] } => {
  const wanted = (p: string) => p === "rim" || p === "tower" || p === "crates" || p === "logstock" || p === "crystal" || p.startsWith("brazier-") || p.startsWith("banner-") || p.startsWith("bale-");
  const boxes = boxesOf(items.filter((i) => wanted(i.part) && !(i.kind === "box" && i.mat.id === "nest.cloth")));
  const rounds: Extract<Body, { shape: "round" }>[] = [];
  for (const i of items) if (i.kind === "custom" && i.bodies !== "none") for (const b of i.bodies) if (b.shape === "round") rounds.push(b);
  return { boxes, rounds };
};

/** what the posed dragon enters of the nest: the rim, the trough, the braziers, the tower (deeper than SHALLOW), or what lies under the floor; `undefined` when nothing */
function entered(dragon: NonNullable<ReturnType<typeof nestDragon>>, found: ReturnType<typeof obstacles>): string | undefined {
  poseNow(dragon);
  const shallow = new THREE.Box3();
  const points = pointsOf(dragon.root);
  for (const b of found.boxes) {
    shallow.min.copy(b.min).addScalar(SHALLOW);
    shallow.max.copy(b.max).addScalar(-SHALLOW);
    const bad = points.find((p) => shallow.containsPoint(p));
    if (bad) return `${b.part} at ${bad.x.toFixed(2)}, ${bad.y.toFixed(2)}, ${bad.z.toFixed(2)}`;
  }
  for (const r of found.rounds) {
    const bad = points.find((p) => p.y < r.height - SHALLOW && p.y > 0.1 && Math.hypot(p.x - r.at[0], p.z - r.at[2]) < r.radius - SHALLOW);
    if (bad) return `round at ${r.at[0]},${r.at[2]}: ${bad.x.toFixed(2)}, ${bad.y.toFixed(2)}, ${bad.z.toFixed(2)}`;
  }
  return points.reduce((m, p) => Math.min(m, p.y), Infinity) > -0.4 ? undefined : "under the floor";
}

describe("The dragon in the nest, in every change from one state of rest to the next", () => {
  const found = obstacles();
  const changes: [StateName, StateName][] = REST.flatMap((a) => NEXT[a].filter((b) => (REST as readonly StateName[]).includes(b)).map((b): [StateName, StateName] => [a, b]));
  it.each(changes)("never enters the rim, the trough, the braziers or the tower by more than 0.02, stepped by time, from %s to %s", (from, to) => {
    const scene = realized();
    const dragon = nestDragon()!;
    dragon.play(to, 0, { from });
    // the dragon is hidden of its own fire and smoke; only its body is asked
    dragon.root.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh || (o as THREE.Sprite).isSprite) o.visible = false;
    });
    let time = 100;
    // the time goes by steps of a tenth of a second; the body is looked at every half second (the look at every body is slow)
    for (let n = 0; n < 6 * 10; n++) {
      time += 0.1;
      dragon.advance({ time, dt: 0.1, still: false, night: 0 });
      if (n % 5 === 4) expect(entered(dragon, found), `${from} to ${to} at ${(n * 0.1 + 0.1).toFixed(1)} s`).toBeUndefined();
    }
    scene.dispose();
  }, 120000);
});

describe("The dragon in the nest, in every state of rest", () => {
  const found = obstacles();
  it("has its place on the straw: the middle of the floor, the body's own size, the head to the east", () => {
    expect([DRAGON_AT.x, DRAGON_AT.z, DRAGON_SCALE, DRAGON_TURN]).toEqual([0, 0, 1, 0]);
  });

  it.each(REST)("keeps every part of its body out of the rim, the trough, the braziers, the little tower, in the state %s", (state: StateName) => {
    const scene = realized();
    const dragon = nestDragon()!;
    const moments = state === "stretch" ? [1, 3, 5] : state === "fire" || state === "fire2" ? [2] : [8];
    const shallow = new THREE.Box3();
    for (const tau of moments) {
      dragon.jump(state, tau);
      dragon.advance({ time: tau + 1, dt: 0, still: false, night: 0 });
      poseNow(dragon);
      const parts = new THREE.Group();
      dragon.root.traverse((o) => {
        if ((o as THREE.InstancedMesh).isInstancedMesh || (o as THREE.Sprite).isSprite) o.visible = false;
      });
      void parts;
      const points = pointsOf(dragon.root);
      expect(points.length).toBeGreaterThan(1000);
      for (const b of found.boxes) {
        shallow.min.copy(b.min).addScalar(SHALLOW);
        shallow.max.copy(b.max).addScalar(-SHALLOW);
        const bad = points.find((p) => shallow.containsPoint(p));
        expect(bad && `${state} at ${tau}: ${b.part} at ${bad.x.toFixed(2)}, ${bad.y.toFixed(2)}, ${bad.z.toFixed(2)}`, `${state} at ${tau}`).toBeUndefined();
      }
      for (const r of found.rounds) {
        const bad = points.find((p) => p.y < r.height - SHALLOW && p.y > 0.1 && Math.hypot(p.x - r.at[0], p.z - r.at[2]) < r.radius - SHALLOW);
        expect(bad && `${state} at ${tau}: round at ${r.at[0]},${r.at[2]}: ${bad.x.toFixed(2)}, ${bad.y.toFixed(2)}, ${bad.z.toFixed(2)}`, `${state} at ${tau}`).toBeUndefined();
      }
      // legs and tail lie on the straw inside the rim: the lowest points of the body are above it
      expect(points.reduce((m, p) => Math.min(m, p.y), Infinity), `${state} not under the floor`).toBeGreaterThan(-0.4);
      // and the bodies it gives a walker are on the straw, not in the parapet
      for (const c of dragonCapsules(dragon)) expect(Math.hypot(c.a[0], c.a[2]), `${state} ${c.part}`).toBeLessThan(RADIUS);
    }
    scene.dispose();
  });
});

describe("The nest with the dragon, the fire and the evening", () => {
  it(`asks the screen for no more than ${MOST_DRAWS} things, the dragon at its most, in the breath of fire, by day and by evening`, () => {
    const scene = realized();
    const dragon = nestDragon()!;
    // every kind of thing the dragon shows: the open wings (the folded ones are hidden), and the fire
    dragon.jump("fire", 2);
    dragon.advance({ time: 3, dt: 0, still: false, night: 0 });
    expect(dragon.flame.alive()).toBeGreaterThan(20);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(36, 25, 45);
    scene.update({ time: 3, dt: 0.016, still: false, night: 0 }, camera);
    const draws = scene.draws();
    console.info(`nest with dragon and fire: ${draws} things to draw`);
    expect(draws).toBeLessThanOrEqual(MOST_DRAWS);
    expect(draws).toBeGreaterThan(60);
    scene.update({ time: 3, dt: 0.016, still: false, night: 1 }, camera);
    expect(scene.draws()).toBeLessThanOrEqual(MOST_DRAWS);
    scene.dispose();
  });

  it("is given only the nest's own point lights and the dragon's own light at the mouth: at most four lights shine at once", () => {
    const lights = items.filter((i) => i.kind === "light");
    expect(lights.length + 1).toBeLessThanOrEqual(4);
  });
});

describe("The dragon's eyes follow the camera the room's frame is given", () => {
  it("on guard, the head turns to a camera on the south and to one on the north, to opposite sides", () => {
    const scene = realized();
    const dragon = nestDragon()!;
    dragon.set("alert");
    const turn = (z: number): number => {
      for (let n = 0; n < 120; n++) {
        const camera = new THREE.PerspectiveCamera();
        camera.position.set(20, 8, z);
        scene.update({ time: 10 + n * 0.05, dt: 0.05, still: false, night: 0 }, camera);
      }
      return dragon.rig.headYaw.rotation.y;
    };
    const south = turn(40);
    const north = turn(-40);
    expect(Math.sign(south)).toBe(-Math.sign(north));
    expect(Math.abs(south)).toBeGreaterThan(0.2);
    expect(Math.abs(north)).toBeGreaterThan(0.2);
    scene.dispose();
  });
});

describe("The dragon is brought to the time of the frame the room is given", () => {
  it("lives in a nest stage: the time of the world moves it, the clock that stands leaves it on guard, and the frame says whether anything moved", () => {
    const l = new Library(1);
    const stage = createRoomStage(l);
    stage.show(room);
    const dragon = nestDragon()!;
    dragon.set("sleep");
    let moved = false;
    for (let n = 0; n < 5; n++) moved = stage.advance({ time: n * 0.05, dt: 0.05, still: false, night: 0 }) || moved;
    expect(moved).toBe(true);
    expect(dragon.state()).toBe("sleep");
    expect(dragon.root.visible).toBe(true);
    stage.advance({ time: 1, dt: 0, still: true, night: 0 });
    expect(dragon.state()).toBe("alert");
    expect(dragon.flame.alive()).toBe(0);
    stage.dispose();
    l.dispose();
  });
});
