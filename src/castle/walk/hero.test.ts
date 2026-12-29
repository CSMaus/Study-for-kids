import { describe, expect, it } from "vitest";
import { ANNEX_IDS, ROOM_IDS, STAGE_IDS } from "../ids";
import { cellsOf } from "../kit/reach";
import { loadRoom } from "../rooms/registry";
import type { Solid } from "../types";
import { stateAt } from "./access";
import { cameraOf, inside, newRig } from "./camera";
import { cellOfNode, centreX, centreZ, reach, surfaceOfNode } from "./grid";
import { closeLow, heightsOf, roomPlace, type Place } from "./place";
import { advance, createSession, inPocket } from "./session";
import { BODY_HEIGHT, CAMERA_DISTANCE, CAMERA_FARTHEST, RADIUS, SPEED, STOP_HEIGHT, STUCK_SECONDS } from "./tuning";
import { NO_INTENT, stepWalker, walkerAt, type Intent, type WalkEvent } from "./walker";

/**
 * the hero as it moves and the camera behind it (docs/story-pack-k2-cas-fix, M3 to M7 and C4, C7), with nothing drawn: it runs twice as fast as it walks; it jumps 1.2 blocks up and
 * comes down, again while the key is held; it jumps on a thing a block high and falls off it, and does not jump off the edge of a floor; what is over its head stops the jump; against a
 * wall at an angle it slides along it; a hero that fell out of the ground or cannot leave a pocket is put back at the last safe point; and in every room, from every place and every way
 * of the look that are tried, the camera is inside the room, in no solid, with nothing between it and the hero.
 */

const FRAME = 1 / 60;
/** the share of the slide along a straight wall that is asked of a slide along a round one (the slowest measured: 38% from 30 degrees up, 23% at 20) */
const SHARE = 0.2;
/** half the diagonal of a cell of the grid */
const EDGE_CELL = 0.18;
const box = (min: [number, number, number], max: [number, number, number], step = false): Solid => ({ body: step ? { shape: "box", min, max, step: true } : { shape: "box", min, max }, layer: "always", part: "test" });

/** a square floor 20 across with what is put on it */
function yard(solids: Solid[]): Place {
  const onFloor = (x: number, z: number): boolean => Math.abs(x) < 10 && Math.abs(z) < 10;
  const cells = cellsOf([10, 10], solids, RADIUS, onFloor);
  closeLow(cells, solids, RADIUS);
  return { id: "world", cells, radius: RADIUS, shell: { inside: onFloor, top: Infinity }, heights: heightsOf(cells, solids, RADIUS, onFloor), spawns: { door: { x: 0, z: 0, floor: 0, yaw: 0 } }, doors: [], seats: [], chests: [], finds: [], solids };
}

const go = (place: Place, w: ReturnType<typeof walkerAt>, intent: Partial<Intent>, seconds: number, said: WalkEvent[] = []): WalkEvent[] => {
  for (let t = 0; t < seconds; t += FRAME) stepWalker(place, w, { ...NO_INTENT, ...intent }, FRAME, false, said);
  return said;
};

describe("The hero on foot", () => {
  it("runs twice as fast as it walks, and says its steps", () => {
    const place = yard([]);
    const a = walkerAt(place.spawns.door);
    const b = walkerAt(place.spawns.door);
    const steps = go(place, a, { forward: 1 }, 1);
    go(place, b, { forward: 1, run: true }, 1);
    expect(a.z).toBeCloseTo(SPEED, 0);
    expect(b.z / a.z).toBeCloseTo(2, 1);
    expect(steps.filter((e) => e.type === "step").length).toBeGreaterThanOrEqual(2);
  });

  it("jumps about 1.2 blocks up and lands, says so, and jumps again while the key is held", () => {
    const place = yard([]);
    const w = walkerAt(place.spawns.door);
    const said: WalkEvent[] = [];
    let top = 0;
    stepWalker(place, w, { ...NO_INTENT, jump: true }, FRAME, false, said);
    for (let n = 0; n < 60; n++) {
      stepWalker(place, w, NO_INTENT, FRAME, false, said);
      top = Math.max(top, w.lift);
    }
    expect(top).toBeGreaterThan(1.1);
    expect(top).toBeLessThan(1.35);
    expect(w.lift).toBe(0);
    expect(said.map((e) => e.type)).toEqual(["jump", "land"]);
    const held = go(place, w, { jump: true }, 2);
    expect(held.filter((e) => e.type === "jump").length).toBeGreaterThanOrEqual(3);
  });

  it("jumps on a thing a block high, stands on it, and falls off it to the floor; without a jump the thing stops it", () => {
    const place = yard([box([-1, 0, 2], [1, 1, 4])]);
    const walker = walkerAt(place.spawns.door);
    go(place, walker, { forward: 1 }, 1.5);
    expect(walker.z).toBeLessThan(2);
    expect(walker.floor).toBe(0);
    const w = walkerAt(place.spawns.door);
    go(place, w, { forward: 1, jump: true }, 0.5);
    go(place, w, { forward: 1 }, 0.25);
    go(place, w, {}, 0.5);
    expect(w.floor).toBe(1);
    expect(w.lift).toBe(0);
    expect(w.perched).toBe(true);
    expect(w.z).toBeGreaterThan(1.7);
    go(place, w, { forward: 1 }, 2);
    expect(w.z).toBeGreaterThan(4.3);
    expect(w.floor).toBe(0);
    expect(w.lift).toBe(0);
    expect(w.perched).toBe(false);
  });

  it("jumps and steps off the edge of a floor it walks on and lands on the floor under it (the owner's rule of 28.12.2026: no edge is an unseen wall), and does not jump on a thing that is too high", () => {
    const place = yard([box([-10, 0, -10], [10, 2, 0], true), box([-1, 2, -4], [1, 4, -3])]);
    const w = walkerAt({ x: 0, z: -1.5, floor: 2, yaw: 0 });
    go(place, w, { forward: 1, jump: true }, 2);
    expect(w.floor).toBe(0);
    expect(w.z).toBeGreaterThan(0);
    const foot = walkerAt({ x: 0, z: -1.5, floor: 2, yaw: 0 });
    go(place, foot, { forward: 1 }, 2);
    expect(foot.floor).toBe(0);
    expect(foot.z).toBeGreaterThan(0);
    // a place that says so holds the hero at its edges
    const held = walkerAt({ x: 0, z: -1.5, floor: 2, yaw: 0 });
    go({ ...place, drop: false }, held, { forward: 1, jump: true }, 2);
    expect(held.floor).toBe(2);
    expect(held.z).toBeLessThan(0);
    const back = walkerAt({ x: 0, z: -1.5, floor: 2, yaw: Math.PI });
    go(place, back, { forward: 1, jump: true }, 2);
    expect(back.floor).toBe(2);
    expect(back.z).toBeGreaterThan(-3);
  });

  it("is stopped in a jump by what is over its head", () => {
    const place = yard([box([-2, STOP_HEIGHT + 0.4, -2], [2, STOP_HEIGHT + 1, 2])]);
    const w = walkerAt(place.spawns.door);
    let top = 0;
    stepWalker(place, w, { ...NO_INTENT, jump: true }, FRAME, false);
    for (let n = 0; n < 60; n++) {
      stepWalker(place, w, NO_INTENT, FRAME, false);
      top = Math.max(top, w.lift);
    }
    expect(top).toBeGreaterThan(0.3);
    expect(top).toBeLessThanOrEqual(0.4 + 1e-6);
    expect(w.lift).toBe(0);
  });

  it.each([30, 45, 60])("slides along a wall it meets at %i degrees, and goes round the corner of a thing it meets head on", (degrees) => {
    const place = yard([box([-10, 0, 3], [10, 3, 4])]);
    const w = walkerAt({ x: -6, z: 2, floor: 0, yaw: (degrees * Math.PI) / 180 });
    go(place, w, { forward: 1 }, 2);
    // the wall is to the north of it (+z): it keeps south of it and goes on to the east (+x)
    expect(w.z).toBeLessThan(3);
    expect(w.x).toBeGreaterThan(-6 + SPEED * 2 * Math.sin((degrees * Math.PI) / 180) * 0.8);
    const corner = yard([box([0.2, 0, 2], [3, 3, 4])]);
    const c = walkerAt(corner.spawns.door);
    go(corner, c, { forward: 1 }, 2);
    expect(c.z).toBeGreaterThan(4);
  });
});

describe("The hero against a wall that runs along neither axis", () => {
  /** a round floor 16 across (the floor of a round tower): its edge is a stair of cells all the way round */
  const round = (): Place => {
    const onFloor = (x: number, z: number): boolean => Math.hypot(x, z) < 8;
    const cells = cellsOf([10, 10], [], RADIUS, onFloor);
    return { id: "world", cells, radius: RADIUS, shell: { inside: onFloor, top: Infinity }, heights: heightsOf(cells, [], RADIUS, onFloor), spawns: { door: { x: 0, z: 0, floor: 0, yaw: 0 } }, doors: [], seats: [], chests: [], finds: [], solids: [] };
  };

  it.each([20, 30, 40, 50, 60, 70])("slides along the round wall when it walks at it %i degrees off straight, to either side, from every place round the room", (off) => {
    const place = round();
    const stuck: string[] = [];
    let worst = Infinity;
    for (let around = 0; around < 360; around += 10) {
      for (const side of [1, -1]) {
        const out = (around * Math.PI) / 180;
        // it stands near the wall and walks at it, turned `off` degrees to one side of the way straight out
        const yaw = out + (side * off * Math.PI) / 180;
        const w = walkerAt({ x: Math.sin(out) * 7, z: Math.cos(out) * 7, floor: 0, yaw });
        go(place, w, { forward: 1 }, 0.5);
        const x0 = w.x;
        const z0 = w.z;
        go(place, w, { forward: 1 }, 1);
        // along a straight wall it would go the sine of the angle of its speed; a share of that is asked of the stair of cells
        const least = SPEED * Math.sin((off * Math.PI) / 180) * SHARE;
        const went = Math.hypot(w.x - x0, w.z - z0);
        worst = Math.min(worst, (went * SHARE) / least);
        if (went < least) stuck.push(`at ${around} to side ${side}: went ${went.toFixed(2)} of ${least.toFixed(2)}`);
        // it stays on the floor (a cell whose middle is on the floor reaches a little past the edge)
        expect(Math.hypot(w.x, w.z)).toBeLessThan(8 + EDGE_CELL);
      }
    }
    console.info(`${off} degrees off straight: the slowest slide is ${(worst * 100).toFixed(0)}% of the slide along a straight wall; slower than ${(SHARE * 100).toFixed(0)}%: ${stuck.length} of 72`);
    expect(stuck).toEqual([]);
  });

  it("stands when it walks straight into a flat wall, and does not creep along it", () => {
    const place = yard([box([-10, 0, 3], [10, 3, 4])]);
    const w = walkerAt({ x: 0.1, z: 2, floor: 0, yaw: 0 });
    go(place, w, { forward: 1 }, 2);
    expect(Math.abs(w.x - 0.1)).toBeLessThan(0.05);
    expect(w.z).toBeLessThan(3);
  });
});

describe("A hero that is caught", () => {
  it("is put back at the last safe point when it stands where nothing can stand", () => {
    const place = yard([box([4, 0, -1], [6, 3, 1])]);
    const s = createSession(place, "door");
    for (let n = 0; n < 90; n++) advance(s, { ...NO_INTENT, forward: 1 }, FRAME, false);
    const safe = { ...s.safe };
    expect(s.safe).not.toBeNull();
    s.walker.x = 5;
    s.walker.z = 0;
    advance(s, NO_INTENT, FRAME, false);
    expect(s.rescued).toBe(1);
    expect(s.walker.x).toBeCloseTo(safe.x as number, 6);
    expect(s.walker.z).toBeCloseTo(safe.z as number, 6);
    s.walker.x = 500;
    advance(s, NO_INTENT, FRAME, false);
    expect(s.rescued).toBe(2);
    expect(Math.abs(s.walker.x)).toBeLessThan(10);
  });

  it("is put back when it is asked to walk and cannot leave a pocket, and is left alone when it only walks into a wall of an open place", () => {
    const walls = [box([2, 0, 2], [5, 3, 2.5]), box([2, 0, 4.5], [5, 3, 5]), box([2, 0, 2], [2.5, 3, 5]), box([4.5, 0, 2], [5, 3, 5])];
    const place = yard(walls);
    const s = createSession(place, "door");
    for (let n = 0; n < 60; n++) advance(s, NO_INTENT, FRAME, false);
    s.walker.x = 3.5;
    s.walker.z = 3.5;
    expect(inPocket(place, s.walker)).toBe(true);
    for (let t = 0; t < STUCK_SECONDS + 1 && s.rescued === 0; t += FRAME) advance(s, { ...NO_INTENT, forward: 1 }, FRAME, false);
    expect(s.rescued).toBe(1);
    expect(Math.hypot(s.walker.x, s.walker.z)).toBeLessThan(1);
    const open = createSession(yard([]), "door");
    for (let t = 0; t < 12; t += FRAME) advance(open, { ...NO_INTENT, forward: 1 }, FRAME, false);
    expect(open.rescued).toBe(0);
  });
});

const ALL = stateAt(STAGE_IDS.length, [...ANNEX_IDS], true);
const YAWS = [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.PI / 4, (-3 * Math.PI) / 4];
const PITCHES = [0, -0.5, 0.6];
const EVERY = 157;

describe("The camera behind the hero", () => {
  it("stands behind and above it at the distance asked for in an open place, and comes into the head when the hero's back is at a wall", () => {
    const place = yard([box([-10, 0, -4], [10, 6, -3])]);
    const w = walkerAt(place.spawns.door);
    const far = cameraOf(place, w, "third", newRig(CAMERA_DISTANCE), FRAME);
    expect(far.mode).toBe("third");
    expect(far.position[2]).toBeLessThan(-1);
    expect(far.position[2]).toBeGreaterThan(-3);
    expect(far.position[1]).toBeGreaterThan(BODY_HEIGHT);
    expect(inside(place, far)).toBe(true);
    const near = walkerAt({ x: 0, z: -2.6, floor: 0, yaw: 0 });
    const view = cameraOf(place, near, "third", newRig(CAMERA_DISTANCE), FRAME);
    expect(view.mode).toBe("first");
    expect(cameraOf(place, w, "first", newRig(CAMERA_DISTANCE), FRAME).mode).toBe("first");
  });

  it("stays behind the hero that stands in a doorway at a shut door, its look turned a little toward a jamb (23.12.2026: it went into the head there)", () => {
    // a wall along x at z from -1 to 0 with a doorway a block wide in it, the door shut inside at z -0.6; the hero stands in the doorway looking in (toward -z), the way back open
    const JAMB = 0.5;
    const place = yard([box([-10, 0, -1], [-JAMB, 4, 0]), box([JAMB, 0, -1], [10, 4, 0]), box([-JAMB, 3, -1], [JAMB, 4, 0]), box([-JAMB, 0, -0.65], [JAMB, 3, -0.55])]);
    for (const turn of [0, 0.004, 0.008, 0.02, -0.008]) {
      for (const x of [0, 0.024, -0.024]) {
        const w = walkerAt({ x, z: -0.2, floor: 0, yaw: Math.PI + turn });
        const view = cameraOf(place, w, "third", newRig(CAMERA_DISTANCE), FRAME);
        expect(view.mode, `turn ${turn}, x ${x}`).toBe("third");
        expect(view.distance, `turn ${turn}, x ${x}`).toBeGreaterThan(CAMERA_DISTANCE / 2);
        expect(inside(place, view), `turn ${turn}, x ${x}`).toBe(true);
      }
    }
  });

  it.each(ROOM_IDS.map((id) => [id]))("is inside the room %s, in no solid and with nothing between it and the hero, from the places and the looks that are tried, near and far", async (id) => {
    const place = roomPlace(await loadRoom(id), ["always", "set", "finds"], ALL);
    const spawn = Object.values(place.spawns)[0];
    const nodes = [...reach(place.cells, spawn)].sort((a, b) => a - b).filter((_, i) => i % EVERY === 0);
    let third = 0;
    let views = 0;
    for (const node of nodes) {
      const n = cellOfNode(node);
      for (const yaw of YAWS) {
        for (const pitch of PITCHES) {
          for (const asked of [CAMERA_DISTANCE, CAMERA_FARTHEST]) {
            const w = walkerAt({ x: centreX(place.cells, n), z: centreZ(place.cells, n), floor: surfaceOfNode(place.cells, node), yaw });
            w.pitch = pitch;
            const view = cameraOf(place, w, "third", newRig(asked), FRAME);
            views++;
            if (view.mode === "third") third++;
            expect(inside(place, view), `${id} at ${w.x}, ${w.z} (floor ${w.floor}), yaw ${yaw.toFixed(2)}, pitch ${pitch}, asked ${asked}: the camera at ${view.position.map((v) => v.toFixed(2)).join(", ")}`).toBe(true);
          }
        }
      }
    }
    console.info(`${id}: ${views} views tried, ${third} of them from behind the hero, the others from its head for want of room`);
    // the third person is the view of the room, not the exception
    expect(third / views).toBeGreaterThan(0.5);
  });
});
