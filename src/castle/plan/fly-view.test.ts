import { describe, expect, it } from "vitest";
import { ANNEX_IDS } from "../ids";
import { castleOf } from "../outer/castle/assemble";
import type { PartId, Vec3 } from "../outer/castle/data";
import { focusOf } from "../outer/castle/focus";
import { CASTLE_AT } from "../outer/place";
import { GROUND_TOP } from "@/world/vocabulary";
import { STEPS, PLAN, stepsOf } from "./plan";
import { aimAtFoci, poseOf } from "./fly-view";
import { cornersOf, framerOf, outOfFrame } from "./frame";

/**
 * where the camera of the building stands for a step: the parts the step has built are all in the frame, the camera is not inside any block that stands, and the new parts are not hidden by what
 * stood before, on any step of any number of steps, on a wide screen and on a tall one. the frame is the check the eye makes (the corners of the box of the parts seen through the camera as the
 * world makes it); the blocks are read here by their own boxes from the pieces of the castle's plan, by a check of its own, so that the cells the camera reads (frame.ts) are not trusted by themselves.
 */

const plan = castleOf().plan;
const foci = focusOf(plan);
const framer = framerOf(plan, foci);
const bodies = plan.pieces.filter((p) => p.body);

const world = (p: Vec3): Vec3 => [CASTLE_AT.x + p[0], GROUND_TOP + p[1], CASTLE_AT.z + p[2]];
type Slab = { low: Vec3; high: Vec3; part: PartId };
const slabs: Slab[] = bodies.map((p) => ({ low: world([p.at[0] - p.size[0] / 2, p.at[1], p.at[2] - p.size[2] / 2]), high: world([p.at[0] + p.size[0] / 2, p.at[1] + p.size[1], p.at[2] + p.size[2] / 2]), part: p.part }));

/** whether a point is inside a block of one of the parts */
const inside = (p: Vec3, parts: readonly PartId[]): boolean => slabs.some((s) => parts.includes(s.part) && p.every((v, k) => v > s.low[k] && v < s.high[k]));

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

/** the camera for the parts `show` with `standing` standing, and what is wrong with it at this proportion of the picture, if anything */
function check(show: readonly PartId[], standing: readonly PartId[], aspect: number, rays: boolean): string[] {
  const list = show.flatMap((id) => foci.get(id) ?? []);
  if (list.length === 0) return [];
  const aim = aimAtFoci(list, framer.keep(show, standing));
  if (!aim) return ["no aim"];
  const pose = poseOf(aim, aspect);
  const wrong: string[] = [];
  for (const corner of cornersOf(list)) if (outOfFrame(corner, pose, aspect) > 1) wrong.push("a corner of the new part is out of the frame");
  if (inside(pose.position, standing)) wrong.push("the camera is inside a block that stands");
  if (pose.position[1] < GROUND_TOP + 1) wrong.push("the camera is under the ground");
  if (rays) {
    const before = standing.filter((id) => !show.includes(id));
    const pieces = bodies.filter((p) => show.includes(p.part));
    const stride = Math.max(1, Math.floor(pieces.length / 12));
    const marks = pieces.filter((_, i) => i % stride === 0).map((p) => world([p.at[0], p.at[1] + p.size[1] / 2, p.at[2]]));
    const seen = marks.filter((m) => !blocked(pose.position, m, before)).length;
    if (marks.length > 0 && seen / marks.length < 0.2) wrong.push(`the new part is hidden (${seen} of ${marks.length} marks seen)`);
  }
  return wrong;
}

/** the places the series stands at in the order it builds: each stage of each step alone, then the step whole; then each annex */
function views(count: number): { show: PartId[]; standing: PartId[]; name: string }[] {
  const out: { show: PartId[]; standing: PartId[]; name: string }[] = [];
  let before: PartId[] = [];
  for (const step of stepsOf(PLAN, count)) {
    step.stages.forEach((stage, i) => out.push({ show: [stage], standing: [...before, ...step.stages.slice(0, i + 1)], name: `step ${step.n} stage ${stage}` }));
    before = [...before, ...step.stages];
    if (step.stages.length > 1) out.push({ show: [...step.stages], standing: before, name: `step ${step.n} whole` });
  }
  for (const annex of ANNEX_IDS) {
    before = [...before, annex];
    out.push({ show: [annex], standing: before, name: `annex ${annex}` });
  }
  return out;
}

describe("The camera of a step of the building", () => {
  const counts = Array.from({ length: STEPS.most - STEPS.least + 1 }, (_, i) => STEPS.least + i);
  // the proportions of the picture: a wide screen with the panel at its side, a square one, and a phone held upright with the panel under the picture
  const ASPECTS = [1.6, 1.03, 0.55, 0.4];

  it.each(counts)("has what a step builds whole in the frame and the camera outside the blocks, with %i steps, at every proportion", (count) => {
    for (const view of views(count)) for (const aspect of ASPECTS) expect(check(view.show, view.standing, aspect, false), `${count} steps, ${view.name}, aspect ${aspect}`).toEqual([]);
  });

  it.each([10, 14, 20])("shows what a step builds, not hidden behind what stood before, with %i steps", (count) => {
    for (const view of views(count)) for (const aspect of [1.6, 0.55]) expect(check(view.show, view.standing, aspect, true), `${count} steps, ${view.name}, aspect ${aspect}`).toEqual([]);
  });

  it("keeps the camera it likes when that place is clear, and moves it when it is inside a block", () => {
    const show: PartId[] = ["moat"];
    const aim = aimAtFoci(foci.get("moat") ? [foci.get("moat")!] : [], framer.keep(show, show));
    expect(aim).not.toBeNull();
    const pose = poseOf(aim!, 1.6);
    const plain = poseOf({ ...aim!, keep: undefined }, 1.6);
    pose.position.forEach((v, k) => expect(v).toBeCloseTo(plain.position[k], 6));
    const kitchen = aimAtFoci([foci.get("kitchen")!], framer.keep(["kitchen"], ["wall-front", "walls", "towers-front", "towers-back", "gate-towers", "hall-walls", "hall-roof", "vestibule", "passages", "kitchen"]));
    const liked = poseOf({ ...kitchen!, keep: undefined }, 1.6);
    const placed = poseOf(kitchen!, 1.6);
    // the place it likes is not taken when the kitchen is hidden from it
    expect(placed.position).not.toEqual(liked.position);
  });
});
