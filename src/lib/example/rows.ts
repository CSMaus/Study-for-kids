import type { Look, Thing, Tone } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { thing } from "./layout";
import type { Say, Step } from "./steps";

/**
 * rows of things, as a wall, a floor or a strip of tiles are made: the first row is put and counted, then the others row by row, the last thing of each row numbered with how many
 * there are so far (5, 10, 15), and at the end the whole is the answer. the rows take two tones in turn, so they are told apart.
 */

export type RowsOptions = { rows: number; across: number; look: Look; place: (i: number) => Vec3; tones?: readonly [Tone, Tone]; value?: number };

/** the things of the rows, each row numbered at its end with the count so far */
export function rowThings(prefix: string, o: RowsOptions): Thing[] {
  const tones = o.tones ?? (["a", "b"] as const);
  return Array.from({ length: o.rows * o.across }, (_, i) => {
    const row = Math.floor(i / o.across);
    const last = (i + 1) % o.across === 0;
    return thing(`${prefix}${i}`, o.look, tones[row % 2], o.place(i), { ...(last ? { num: i + 1 } : {}), ...(o.value !== undefined ? { value: o.value } : {}) });
  });
}

/** the steps of rows: the first row, counted one by one; then the rest, row by row; then the end, the whole the answer */
export function rowSteps(prefix: string, o: RowsOptions, say: { first: Say; rows: Say; end: Say }, around: readonly Thing[] = []): Step[] {
  const all = rowThings(prefix, o);
  const first = all.slice(0, o.across).map((t, i) => ({ ...t, num: i + 1 }));
  return [
    { things: [...around, ...first], say: say.first },
    { things: [...around, ...all], say: say.rows },
    { things: [...around, ...all.map((t) => ({ ...t, answer: true as const }))], say: say.end },
  ];
}
