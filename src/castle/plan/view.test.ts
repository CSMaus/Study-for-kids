import { describe, expect, it } from "vitest";
import { GROUND_TOP } from "@/world/vocabulary";
import { ROOM_IDS } from "../ids";
import { castleOf } from "../outer/castle/assemble";
import type { PartId, Vec3 } from "../outer/castle/data";
import { focusOf } from "../outer/castle/focus";
import { CASTLE_AT } from "../outer/place";
import { ROOM_DATA } from "../rooms/registry";
import { roomStaged } from "../state/rules";
import { lookOf, outerOf } from "./aim";
import { chosenPart, chosenRoom, inSight, outerLimits, partAt, rayOf, revealAim, roomLimits, roomOfPart, roomView, wholeAim } from "./chosen";
import { createEditorCamera } from "./editor-camera";
import { createFlyDriver, FIELD, poseOf, SITE_AIM } from "./fly-view";
import { cornersOf, framerOf, outOfFrame, type Pose } from "./frame";
import { dragCommand, gestureOf, wheelCommand } from "./orbit-input";
import { limited, moved, orbitOfPose, poseOfOrbit, step, type Orbit, type OrbitLimits } from "./orbit";
import { PLAN } from "./plan";
import { seriesOf, startOf } from "./series";
import { GLOW_SECONDS, glowAt } from "./view-glow";

/**
 * the view of the castle: the camera the player moves (orbit.ts, editor-camera.ts), what is chosen and where the camera is put for it (chosen.ts). the class that is checked through all of
 * it is "where the camera stands": whenever the view puts the camera somewhere (the whole castle when the view opens and when the view is brought back, a part that was chosen), on every item
 * of the series and not only the last, the camera is outside every block that stands, the castle is in the frame, and the eye sees it (a line from the camera to the castle is not shut in
 * by walls). the blocks are read here by their own boxes, not by the cells the camera itself reads.
 */

const plan = castleOf().plan;
const foci = focusOf(plan);
const framer = framerOf(plan, foci);
const bodies = plan.pieces.filter((p) => p.body);
const world = (p: Vec3): Vec3 => [CASTLE_AT.x + p[0], GROUND_TOP + p[1], CASTLE_AT.z + p[2]];
type Slab = { low: Vec3; high: Vec3; part: PartId };
const slabs: Slab[] = bodies.map((p) => ({ low: world([p.at[0] - p.size[0] / 2, p.at[1], p.at[2] - p.size[2] / 2]), high: world([p.at[0] + p.size[0] / 2, p.at[1] + p.size[1], p.at[2] + p.size[2] / 2]), part: p.part }));
const insideBlock = (p: Vec3, parts: readonly PartId[]): boolean => slabs.some((s) => parts.includes(s.part) && p.every((v, k) => v > s.low[k] && v < s.high[k]));

/** whether the segment from `from` to `to`, stopped short of `to`, goes through a block of one of the parts */
function blocked(from: Vec3, to: Vec3, parts: readonly PartId[]): boolean {
  const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const length = Math.hypot(d[0], d[1], d[2]);
  const end = (length - 1.6) / length;
  for (const s of slabs) {
    if (!parts.includes(s.part)) continue;
    let t0 = 0;
    let t1 = end;
    for (let k = 0; k < 3 && t0 <= t1; k++) {
      if (Math.abs(d[k]) < 1e-9) {
        if (from[k] < s.low[k] || from[k] > s.high[k]) t1 = -1;
      } else {
        const a = (s.low[k] - from[k]) / d[k];
        const b = (s.high[k] - from[k]) / d[k];
        t0 = Math.max(t0, Math.min(a, b));
        t1 = Math.min(t1, Math.max(a, b));
      }
    }
    if (t0 <= t1) return true;
  }
  return false;
}

/** the share of the blocks of the parts that the eye sees from a place, with all the parts in its way */
function seenFrom(from: Vec3, parts: readonly PartId[]): number {
  const pieces = bodies.filter((p) => parts.includes(p.part));
  const stride = Math.max(1, Math.floor(pieces.length / 30));
  const marks = pieces.filter((_, i) => i % stride === 0).map((p) => world([p.at[0], p.at[1] + p.size[1] / 2, p.at[2]]));
  return marks.length === 0 ? 1 : marks.filter((m) => !blocked(from, m, parts)).length / marks.length;
}

const items = seriesOf(PLAN);
const partsAt = (n: number): PartId[] => {
  const state = startOf(items, n);
  return [...state.built, ...state.annexes];
};
// the proportions of the picture: a wide screen, the picture of a phone held sideways beside its panel, a square one, a phone held upright
const ASPECTS = [1.6, 1.63, 1.03, 0.55];

/** what is wrong with a place the view put the camera in, if anything */
function wrongWith(pose: Pose, parts: readonly PartId[], show: readonly PartId[], aspect: number): string[] {
  const wrong: string[] = [];
  if (insideBlock(pose.position, parts)) wrong.push("the camera is inside a block that stands");
  if (pose.position[1] < GROUND_TOP + 1) wrong.push("the camera is under the ground");
  const corners = cornersOf(show.flatMap((id) => foci.get(id) ?? []));
  if (corners.some((corner) => outOfFrame(corner, pose, aspect) > 1)) wrong.push("a corner of what is shown is out of the frame");
  return wrong;
}

describe("The view of the castle when it opens and when it is brought back", () => {
  it("looks at the whole castle from outside on every item of the series: the camera outside every block, all that stands in the frame, the castle seen and not shut in by walls", () => {
    for (let n = 1; n <= items.length; n++) {
      const parts = partsAt(n);
      const list = parts.flatMap((id) => foci.get(id) ?? []);
      if (list.length === 0) continue;
      for (const aspect of ASPECTS) {
        const pose = poseOf(wholeAim(list, framer.keep(parts, parts)), aspect);
        expect(wrongWith(pose, parts, parts, aspect), `item ${n}, aspect ${aspect}`).toEqual([]);
        // a camera shut in a tower or under a roof sees next to nothing of the castle; from outside it sees the near side of it (the walls hide the court, the far side and the floor of
        // the moat, so by no means all: the least over the series is about a sixth)
        expect(seenFrom(pose.position, parts), `item ${n}, aspect ${aspect}`).toBeGreaterThan(0.1);
        // it stands outside the box of all that is built, which no tower, roof or wall reaches out of
        const low = list.reduce((m, f) => m.map((v, k) => Math.min(v, f.low[k])), [Infinity, Infinity, Infinity]);
        const high = list.reduce((m, f) => m.map((v, k) => Math.max(v, f.high[k])), [-Infinity, -Infinity, -Infinity]);
        expect(pose.position.some((v, k) => v < low[k] || v > high[k]), `item ${n}, aspect ${aspect}`).toBe(true);
      }
    }
  });

  it("looks at the site when nothing stands", () => {
    expect(wholeAim([])).toBe(SITE_AIM);
  });

  it("is the same whatever was done last: an item says what is built, and the whole castle is looked at for a step, an annex, a door, a chest and finds alike", () => {
    const kinds = new Set<string>();
    for (let n = 1; n <= items.length; n++) {
      const last = items[n - 1];
      kinds.add(last.kind);
      // the look of the last item may well be into a room: that is what the view must not open on
      const parts = partsAt(n);
      const pose = poseOf(wholeAim(parts.flatMap((id) => foci.get(id) ?? []), framer.keep(parts, parts)), 1.6);
      expect(insideBlock(pose.position, parts), `after ${last.kind} ${n}`).toBe(false);
    }
    expect([...kinds].sort()).toEqual(["annex", "chest", "door", "finds", "step"]);
    expect(lookOf(items[items.length - 1], true).kind).toBe("room");
  });
});

describe("A part of the castle that is chosen", () => {
  it("is the part of a room pressed on the plan, and a part pressed in the picture names its room when it is one", () => {
    for (const room of ROOM_IDS) {
      expect(chosenRoom(room)).toEqual({ parts: outerOf(room), room });
      expect(roomOfPart(outerOf(room)[0])).not.toBeNull();
    }
    expect(chosenPart("moat")).toEqual({ parts: ["moat"], room: null });
    expect(chosenPart("kitchen").room).toBe("kitchen");
  });

  it("is found under a press on the picture: the part the line of sight meets first, among those that stand", () => {
    const parts = partsAt(items.length);
    const pose = poseOf(wholeAim(parts.flatMap((id) => foci.get(id) ?? []), framer.keep(parts, parts)), 1.6);
    // the middle of the picture is the middle of the castle: something of it is under it
    const hit = partAt(plan.pieces, parts, rayOf(pose, 0, 0, 1.6, FIELD));
    expect(hit).not.toBeNull();
    // a part that does not stand is never met
    expect(partAt(plan.pieces, [], rayOf(pose, 0, 0, 1.6, FIELD))).toBeNull();
    // the sky over the castle has no part
    expect(partAt(plan.pieces, parts, { from: pose.position, dir: [0, 1, 0] })).toBeNull();
    // a line of sight straight at the middle of a block of a part meets that part when it stands alone, and that part or one that stands before it when all stand
    for (const id of ["gates", "kitchen", "library", "tower"] as PartId[]) {
      const piece = bodies.find((p) => p.part === id)!;
      const at = world([piece.at[0], piece.at[1] + piece.size[1] / 2, piece.at[2]]);
      const dir: Vec3 = [at[0] - pose.position[0], at[1] - pose.position[1], at[2] - pose.position[2]];
      expect(partAt(plan.pieces, [id], { from: pose.position, dir }), id).toBe(id);
      expect(partAt(plan.pieces, parts, { from: pose.position, dir }), id).not.toBeNull();
    }
  });

  it("leaves the camera where it is when it is in sight, and when it is not, turns the camera to a place outside the blocks with the part whole in the frame, no nearer than it was", () => {
    let turned = 0;
    for (const n of [9, 14, 20, items.length]) {
      const parts = partsAt(n);
      const state = startOf(items, n);
      const list = parts.flatMap((id) => foci.get(id) ?? []);
      const whole = poseOf(wholeAim(list, framer.keep(parts, parts)), 1.6);
      // the same castle seen from the north, and from close by at the south-west corner
      const o = orbitOfPose(whole);
      const north = poseOfOrbit({ ...o, yaw: o.yaw + Math.PI });
      const near = poseOfOrbit({ target: [o.target[0] - 30, o.target[1], o.target[2] + 20], yaw: 0.4, pitch: 0.5, distance: 30 });
      for (const room of ROOM_IDS) {
        if (!roomStaged(state, room)) continue;
        const show = outerOf(room).filter((id) => parts.includes(id));
        const shown = show.flatMap((id) => foci.get(id) ?? []);
        if (shown.length === 0) continue;
        const keep = framer.keep(show, parts);
        for (const from of [whole, north, near]) {
          for (const aspect of [1.6, 0.55]) {
            if (inSight(from, aspect, keep)) continue;
            turned++;
            const aim = revealAim(from, aspect, shown, keep);
            expect(aim, `${room} at ${n}`).not.toBeNull();
            const pose = poseOf(aim!, aspect);
            expect(wrongWith(pose, parts, show, aspect), `${room} at ${n}, aspect ${aspect}`).toEqual([]);
            // the eye sees the part from there: a line from the camera to its blocks is not shut by what else stands
            const others = parts.filter((id) => !show.includes(id));
            const marks = bodies.filter((p) => show.includes(p.part));
            const stride = Math.max(1, Math.floor(marks.length / 12));
            const sample = marks.filter((_, i) => i % stride === 0).map((p) => world([p.at[0], p.at[1] + p.size[1] / 2, p.at[2]]));
            expect(sample.filter((m) => !blocked(pose.position, m, others)).length / sample.length, `${room} at ${n}, aspect ${aspect}`).toBeGreaterThanOrEqual(0.2);
            const before = Math.hypot(...from.position.map((v, k) => v - from.target[k]));
            const after = Math.hypot(...pose.position.map((v, k) => v - pose.target[k]));
            expect(after, `${room} at ${n}`).toBeGreaterThanOrEqual(Math.min(before, 40));
          }
        }
      }
    }
    // the check did turn the camera for some of the rooms: it is not an empty one
    expect(turned).toBeGreaterThan(5);
  });

  it("leaves the camera alone when the whole castle is looked at and a room is chosen whose part shows (the throne room, the towers of the rooms, the star tower, the nest), and takes it for one that the castle hides (the greenhouse, behind the west wall)", () => {
    const parts = partsAt(items.length);
    const list = parts.flatMap((id) => foci.get(id) ?? []);
    const taken: string[] = [];
    for (const aspect of [1.6, 1.14, 0.55]) {
      const whole = poseOf(wholeAim(list, framer.keep(parts, parts)), aspect);
      for (const room of ["throne", "bedroom", "music", "tower", "nest"] as const) if (!inSight(whole, aspect, framer.keep(outerOf(room), parts))) taken.push(`${room} at ${aspect}`);
      expect(inSight(whole, aspect, framer.keep(outerOf("greenhouse"), parts)), `greenhouse at ${aspect}`).toBe(false);
    }
    expect(taken).toEqual([]);
  });

  it("glows for a little while: it comes up, stands and fades, and is gone in under three seconds", () => {
    const total = GLOW_SECONDS.up + GLOW_SECONDS.stay + GLOW_SECONDS.down;
    expect(total).toBeGreaterThan(1.5);
    expect(total).toBeLessThan(3);
    expect(glowAt(0)).toBe(0);
    expect(glowAt(GLOW_SECONDS.up / 2)).toBeCloseTo(0.5, 6);
    expect(glowAt(GLOW_SECONDS.up + GLOW_SECONDS.stay / 2)).toBe(1);
    expect(glowAt(total - GLOW_SECONDS.down / 2)).toBeCloseTo(0.5, 6);
    expect(glowAt(total)).toBe(0);
    expect(glowAt(total + 5)).toBe(0);
  });
});

describe("The camera of an editor", () => {
  const limits: OrbitLimits = { distance: [10, 100], pitch: [0.1, 1.5], low: [-20, 0, -20], high: [20, 10, 20], floor: 1 };
  const start: Orbit = { target: [0, 2, 0], yaw: 0, pitch: 0.6, distance: 40 };

  it("turns round its point, keeps its distance, and comes back to the same orbit from its pose", () => {
    const o = moved(start, { kind: "turn", yaw: 0.5, pitch: 0.2 }, limits, 45);
    expect(o.distance).toBe(40);
    expect(o.target).toEqual(start.target);
    const back = orbitOfPose(poseOfOrbit(o));
    expect(back.yaw).toBeCloseTo(o.yaw, 6);
    expect(back.pitch).toBeCloseTo(o.pitch, 6);
    expect(back.distance).toBeCloseTo(40, 6);
    // yaw 0 looks from the south (plus z), a quarter of a turn from the east (plus x)
    expect(poseOfOrbit({ ...start, pitch: 0 }).position[2]).toBeCloseTo(40, 6);
    expect(poseOfOrbit({ ...start, pitch: 0, yaw: Math.PI / 2 }).position[0]).toBeCloseTo(40, 6);
  });

  it("stays within its limits: no nearer and no farther, never under the floor, its point in its box", () => {
    expect(moved(start, { kind: "zoom", by: 0.01 }, limits, 45).distance).toBe(10);
    expect(moved(start, { kind: "zoom", by: 100 }, limits, 45).distance).toBe(100);
    expect(moved(start, { kind: "turn", yaw: 0, pitch: -5 }, limits, 45).pitch).toBeCloseTo(0.1, 6);
    expect(moved(start, { kind: "turn", yaw: 0, pitch: 5 }, limits, 45).pitch).toBeCloseTo(1.5, 6);
    expect(moved(start, { kind: "walk", right: 500, forward: 0 }, limits, 45).target[0]).toBe(20);
    expect(moved(start, { kind: "walk", right: 0, forward: 500 }, limits, 45).target[2]).toBe(-20);
    for (const o of [moved(start, { kind: "shift", right: 0, up: -9 }, limits, 45), limited({ ...start, target: [0, 0, 0], pitch: 0 }, limits)]) expect(poseOfOrbit(o).position[1]).toBeGreaterThanOrEqual(1 - 1e-9);
  });

  it("shifts the picture across itself and walks its point over the ground the way it looks", () => {
    const right = moved(start, { kind: "shift", right: 0.1, up: 0 }, limits, 45);
    expect(right.target[0]).toBeGreaterThan(0);
    expect(right.target[2]).toBeCloseTo(0, 6);
    const ahead = moved(start, { kind: "walk", right: 0, forward: 3 }, limits, 45);
    expect(ahead.target[2]).toBeCloseTo(-3, 6);
    expect(ahead.target[1]).toBe(2);
    const turned = moved({ ...start, yaw: Math.PI / 2 }, { kind: "walk", right: 0, forward: 3 }, limits, 45);
    expect(turned.target[0]).toBeCloseTo(-3, 6);
  });

  it("does not go into a block: it backs out of it, and stays where it was when there is no way", () => {
    const wall = (p: Vec3) => p[2] < 30 && p[2] > 20;
    const stopped = step(start, { kind: "zoom", by: 0.6 }, { ...limits, blocked: wall }, 45);
    expect(wall(poseOfOrbit(stopped).position)).toBe(false);
    const everywhere = step(start, { kind: "zoom", by: 0.6 }, { ...limits, blocked: () => true }, 45);
    expect(everywhere).toBe(start);
  });

  it("is led to show something and is the player's again the moment the player moves it, from the place it is in", () => {
    const camera = createEditorCamera({ limits: outerLimits(), near: 0.5, far: 600, fov: FIELD });
    const fly = createFlyDriver(SITE_AIM);
    camera.lead(fly);
    const tick = { time: 0, dt: 0.016, still: false, night: 0 };
    const led = camera.frame(tick, 1.6);
    expect(camera.state().mode).toBe("led");
    expect(led.position).toEqual(poseOf(SITE_AIM, 1.6).position);
    expect(camera.state().moves).toBe(0);
    // a glide of the fly-round is under way when the player turns the camera: the camera stays where the glide had brought it and turns from there
    fly.aim({ ...SITE_AIM, dir: [1, 0.5, 0] });
    camera.frame({ ...tick, dt: 0.3 }, 1.6);
    const midway = camera.pose()!;
    expect(camera.apply({ kind: "turn", yaw: 0.01, pitch: 0 })).toBe(true);
    expect(camera.state().mode).toBe("free");
    const after = camera.frame(tick, 1.6);
    expect(Math.hypot(...after.position.map((v, k) => v - midway.position[k]))).toBeLessThan(3);
    expect(camera.state().moves).toBe(1);
    // the next thing shown glides from where the player left the camera
    fly.stand(camera.pose()!);
    fly.aim(SITE_AIM);
    camera.lead(fly);
    const first = camera.frame({ ...tick, dt: 0 }, 1.6);
    expect(Math.hypot(...first.position.map((v, k) => v - after.position[k]))).toBeLessThan(1e-6);
  });

  it("walks while a way is held and stands when it is let go; a glide of its own takes it to a place and is given up when the player moves", () => {
    const camera = createEditorCamera({ limits: roomLimits(ROOM_DATA.throne!), near: 0.2, far: 700, fov: 45, fixed: false });
    const tick = { time: 0, dt: 0.1, still: false, night: 0 };
    const main = ROOM_DATA.throne!.views.main;
    camera.glideTo(main, true);
    const at = camera.frame(tick, 1.6);
    expect(at.position).toEqual(main.position);
    expect(at.fov).toBeUndefined();
    camera.hold({ right: 1, forward: 0 });
    const walked = camera.frame(tick, 1.6);
    expect(walked.moving).toBe(true);
    expect(walked.target[0]).toBeGreaterThan(main.target[0]);
    camera.hold(null);
    const stood = camera.frame(tick, 1.6);
    expect(stood.target).toEqual(walked.target);
    camera.glideTo(ROOM_DATA.throne!.views.top);
    camera.frame(tick, 1.6);
    expect(camera.state().mode).toBe("glide");
    camera.apply({ kind: "zoom", by: 1.1 });
    expect(camera.state().mode).toBe("free");
    // with less motion a glide is there at once
    camera.glideTo(main);
    expect(camera.frame({ ...tick, still: true }, 1.6).position.map((v) => Math.round(v))).toEqual(main.position.map((v) => Math.round(v)));
  });

  it("shows a room whole on a picture that is narrower than the one its view is set for: the camera stands back along its line of sight, and on a wide picture it stands where the view says", () => {
    const main = ROOM_DATA.kitchen!.views.main;
    expect(roomView(main, 1.6).position).toEqual(main.position);
    expect(roomView(main, 2.2).position).toEqual(main.position);
    const far = (p: Pose) => Math.hypot(...p.position.map((v, k) => v - p.target[k]));
    for (const aspect of [1.14, 1, 0.55]) {
      const back = roomView(main, aspect);
      expect(far(back), `aspect ${aspect}`).toBeGreaterThan(far(main));
      // the same line of sight
      const a = orbitOfPose(main);
      const b = orbitOfPose(back);
      expect(b.yaw).toBeCloseTo(a.yaw, 6);
      expect(b.pitch).toBeCloseTo(a.pitch, 6);
      // as much of the room across the picture as the wide view has
      const across = (p: Pose, shape: number, fov: number) => far(p) * Math.tan((fov * Math.PI) / 360) * shape;
      expect(across(back, aspect, aspect < 1 ? 62 : 45), `aspect ${aspect}`).toBeCloseTo(across(main, 1.6, 45), 6);
    }
  });

  it("keeps every main view of a room within the limits of that room, on a wide picture and a narrow one, so a room opens as its preview has it", () => {
    for (const room of ROOM_IDS) {
      const data = ROOM_DATA[room]!;
      for (const aspect of [1.14, 0.55]) expect(limited(orbitOfPose(roomView(data.views.main, aspect)), roomLimits(data)).distance, `${room} at ${aspect}`).toBeCloseTo(orbitOfPose(roomView(data.views.main, aspect)).distance, 6);
      const o = orbitOfPose(data.views.main);
      const within = limited(o, roomLimits(data));
      expect(within.distance, room).toBeCloseTo(o.distance, 6);
      expect(within.pitch, room).toBeCloseTo(o.pitch, 6);
      within.target.forEach((v, k) => expect(v, room).toBeCloseTo(o.target[k], 6));
    }
  });
});

describe("The hands of the camera", () => {
  it("turn with the left button and one finger, shift with the right and the middle button and with Shift, and take no other button", () => {
    expect(gestureOf("mouse", 0, false)).toBe("turn");
    expect(gestureOf("mouse", 0, true)).toBe("shift");
    expect(gestureOf("mouse", 2, false)).toBe("shift");
    expect(gestureOf("mouse", 1, false)).toBe("shift");
    expect(gestureOf("mouse", 3, false)).toBeNull();
    expect(gestureOf("touch", 0, false)).toBe("turn");
  });

  it("make the picture follow the hand, and the wheel bring it nearer and farther by a measured step", () => {
    const turn = dragCommand("turn", 100, 0, 500);
    expect(turn.kind === "turn" && turn.yaw < 0 && turn.pitch === 0).toBe(true);
    const shift = dragCommand("shift", 50, -25, 500);
    expect(shift).toEqual({ kind: "shift", right: -0.1, up: -0.05 });
    const nearer = wheelCommand(-100, 0);
    const farther = wheelCommand(100, 0);
    expect(nearer.kind === "zoom" && nearer.by < 1).toBe(true);
    expect(farther.kind === "zoom" && farther.by > 1).toBe(true);
    const wild = wheelCommand(100000, 0);
    expect(wild.kind === "zoom" && wild.by < 1.5).toBe(true);
  });
});
