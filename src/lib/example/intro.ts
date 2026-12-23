import { FIRST, TEN, type Thing } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { BAR_Y, LYING, cube, thing, wallCell } from "./layout";
import { clickHundred, clickTen } from "./place";
import type { Step } from "./steps";

/**
 * the meeting of the cube, the bar and the plate (the owner's decision of 22.12.2026: a child does not learn from one showing what they are): one cube; ten cubes; they gather into a
 * column and click into a bar, a ten; ten bars; they gather side by side and click into a plate, a hundred. it comes before a way with tens the first time two-figure numbers come
 * in a visit of the sandbox, and the same gathering and clicking comes again at every exchange of the ways.
 */

/**
 * the first ten cubes stand as a wall five across before they gather, so the number on the face of each is seen and the camera stays near (loose about the middle, front to back,
 * they laid their numbers over one another and kept a phone's numbers small)
 */
const LOOSE = 5;
/**
 * the ten cubes gather in a row on the ground in front of them and click into a bar lying there, so the meeting is low and the camera near (a bar standing up kept the numbers
 * of a phone held across small); when ten bars come, they stand up in a row from the left, the first where the lying bar was
 */
const LYING_AT: Vec3 = [0, FIRST, 2.5];
const BAR_AT: Vec3 = [-4, BAR_Y, 2.5];
const BAR_GAP = 1.35;

/**
 * the meeting, up to what the example uses (the owner, 23.12.2026: a hundred is not shown for 20 − 12): the plate of a hundred comes only when `hundreds` is asked, for an example
 * with a number of a hundred or more in it or in its answer
 */
export function introSteps(hundreds = true): Step[] {
  const cubes: Thing[] = Array.from({ length: TEN }, (_, i) => cube(`i${i}`, "a", wallCell(i, LOOSE, 0, 0), { num: i + 1 }));
  const bar = thing("it0", "ten", "ten", LYING_AT, { spin: LYING });
  const bars = Array.from({ length: TEN }, (_, i): Thing => thing(`it${i}`, "ten", "ten", [BAR_AT[0] + i * BAR_GAP, BAR_Y, BAR_AT[2]], { num: TEN * (i + 1) }));
  const plate = thing("ih", "hundred", "hundred", [0, BAR_Y, 0]);
  return [
    { things: [cubes[0]], say: { key: "intro.cube" } },
    { things: cubes, say: { key: "intro.cubes" } },
    ...clickTen(cubes, bar, [], [], { key: "intro.gather" }, { key: "intro.ten" }),
    ...(hundreds ? [{ things: bars, say: { key: "intro.tens" } }, ...clickHundred(bars, plate, [], [], { key: "intro.gatherTens" }, { key: "intro.hundred" })] : []),
  ];
}
