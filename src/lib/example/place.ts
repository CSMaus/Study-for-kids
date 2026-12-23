import { TEN, type Thing, type Tone } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { BAR_Y, barSpot, cellsOfBar, cube, oneSpot, placeColumns, plateSpot, thing } from "./layout";
import type { Say, Step } from "./steps";

/**
 * a number as plates, bars and cubes, and the two exchanges of the owner's decisions of 22.12.2026, the same each time they come: ten cubes gather into a column and click into a bar
 * (ten bars into a plate), and a bar crumbles into ten cubes (a plate into ten bars). each exchange is shown whole every time, so a child sees again and again what a bar is.
 */

export type Parts = { plates: Thing[]; bars: Thing[]; ones: Thing[] };

/** the plates, the bars and the cubes among things */
export function partsOf(things: readonly Thing[]): Parts {
  return { plates: things.filter((t) => t.look === "hundred"), bars: things.filter((t) => t.look === "ten"), ones: things.filter((t) => t.look === "cube") };
}

/** the parts laid out again in their columns, the whole centred on x at z; each thing keeps its name and its tone */
export function layParts(parts: Parts, x: number, z: number): Thing[] {
  const width = placeColumns(parts.plates.length, parts.bars.length, parts.ones.length, 0).end;
  const at = placeColumns(parts.plates.length, parts.bars.length, parts.ones.length, x - width / 2);
  return [...parts.plates.map((t, i) => ({ ...t, at: plateSpot(i, at.plates, z) })), ...parts.bars.map((t, i) => ({ ...t, at: barSpot(i, at.bars, z) })), ...parts.ones.map((t, i) => ({ ...t, at: oneSpot(i, at.ones, z) }))];
}

/**
 * the parts numbered place by place, each column its own count: the plates 100, 200; the bars 10, 20, 30; the cubes 1, 2, 3. never one count running across the places (the owner,
 * 23.12.2026: 7 + 13 counted the cubes on from the bars up to 30, and then the ten that gathered from 1 again)
 */
export function countParts(parts: Parts): Thing[] {
  return [...parts.plates.map((t, i) => ({ ...t, num: TEN * TEN * (i + 1) })), ...parts.bars.map((t, i) => ({ ...t, num: TEN * (i + 1) })), ...parts.ones.map((t, i) => ({ ...t, num: i + 1 }))];
}

/** a number laid out and counted: its plates, bars and cubes named prefix + p, t, o and a number */
export function valueParts(prefix: string, n: number, onesTone: Tone, barTone: Tone = "ten"): Parts {
  return {
    plates: Array.from({ length: Math.floor(n / (TEN * TEN)) }, (_, i) => thing(`${prefix}p${i}`, "hundred", "hundred", [0, BAR_Y, 0])),
    bars: Array.from({ length: Math.floor((n % (TEN * TEN)) / TEN) }, (_, i) => thing(`${prefix}t${i}`, "ten", barTone, [0, BAR_Y, 0])),
    ones: Array.from({ length: n % TEN }, (_, i) => cube(`${prefix}o${i}`, onesTone, [0, 1, 0])),
  };
}

/** the line of the end of a way with tens: "65: 6 tens and 5 ones", with a hundred "165: 1 hundred, 6 tens and 5 ones" */
export function endSay(c: number): Say {
  const h = Math.floor(c / (TEN * TEN));
  return { key: h > 0 ? "tensEnd.hundred" : "tensEnd.tens", params: { c, h, t: Math.floor((c % (TEN * TEN)) / TEN), o: c % TEN } };
}

/**
 * the line that splits a number into its places, "33 = 30 + 3" (the owner, 23.12.2026: before a ten is taken or added, a child sees what the number is made of). a way
 * with tens says it for each number it lays out, at its first steps
 */
export function splitSay(n: number, key = "split"): Say {
  const h = Math.floor(n / (TEN * TEN));
  const t = Math.floor((n % (TEN * TEN)) / TEN);
  // a number with no tens is said as it is, "7: only ones", not "7 = 0 + 7"
  return { key: `${key}.${h > 0 ? "hundred" : n < TEN ? "ones" : "tens"}`, params: { n, h, t, o: n % TEN, hh: h * TEN * TEN, tt: t * TEN } };
}

/** the value of parts: hundreds, tens and ones */
export const valueOfParts = (parts: Parts): number => parts.plates.length * TEN * TEN + parts.bars.length * TEN + parts.ones.length;

/**
 * ten cubes click into a bar: first they gather one after another into a column where the bar is to stand (a step that goes on by itself), then they click and the bar is there.
 * the cubes keep the counts they have (1 to 10 of the ones), nothing is counted again while they gather. `before` are the things that stand by while they gather, as they stood;
 * `after` the things as they stand once the bar is there; `bar` is the new bar where it stands, with its count among the tens (20 for 7 + 13; 10 when it has none)
 */
export function clickTen(cubes: readonly Thing[], bar: Thing, before: readonly Thing[], after: readonly Thing[], gather: Say, click: Say): Step[] {
  // the cells of the bar as it will lie or stand: a bar laid along the ground gathers its cubes in a row
  const cells = cellsOfBar(bar);
  return [
    { things: [...before, ...cubes.map((c, i) => ({ ...c, at: cells[i], order: i, num: c.num ?? i + 1 }))], say: gather, auto: true },
    { things: [...after, { ...bar, num: bar.num ?? TEN }], say: click, leave: "merge" },
  ];
}

/** ten bars click into a plate: they gather side by side where the plate is to stand, keeping their counts, and click; the plate takes its count among the hundreds */
export function clickHundred(bars: readonly Thing[], plate: Thing, before: readonly Thing[], after: readonly Thing[], gather: Say, click: Say): Step[] {
  return [
    { things: [...before, ...bars.map((b, i): Thing => ({ ...b, at: [plate.at[0] - (TEN - 1) / 2 + i, BAR_Y, plate.at[2]], order: i, num: b.num ?? TEN * (i + 1) }))], say: gather, auto: true },
    { things: [...after, { ...plate, num: plate.num ?? TEN * TEN }], say: click, leave: "merge" },
  ];
}

/** a bar crumbles: ten cubes come out where it stood and go to their places (`to`, ten of them); `others` stand by */
export function crumbleTen(bar: Thing, prefix: string, tone: Tone, to: readonly Vec3[], others: readonly Thing[], say: Say): Step {
  const cells = cellsOfBar(bar);
  return { things: [...others, ...to.map((at, k) => cube(`${prefix}${k}`, tone, at, { from: cells[k], order: k }))], say, leave: "crumble" };
}

/** a plate crumbles into ten bars that go to their places */
export function crumbleHundred(plate: Thing, prefix: string, to: readonly Vec3[], others: readonly Thing[], say: Say): Step {
  return { things: [...others, ...to.map((at, k) => thing(`${prefix}${k}`, "ten", "ten", at, { from: [plate.at[0] - (TEN - 1) / 2 + k, BAR_Y, plate.at[2]], order: k }))], say, leave: "crumble" };
}
