import type { Example } from "@/lib/example/example";
import { newSession, type Session } from "@/lib/example/session";

/**
 * the master's board of the building (.local/tasks/village-build.md, step 2, item 9; 28.12.2026: more blocks are earned by an example solved
 * in the same menu). the child touches a material it has none of, the board opens over the belt with an example, and a right answer brings a crate of
 * blocks of that material. this file is the data of it: which examples the board asks, and how many blocks a crate holds. pure
 */

/**
 * the examples the board asks: drawn as "solve it yourself" of the sandbox draws them (src/lib/example/practice.ts) from a choice of actions and bounds. the sandbox keeps its choice
 * in the memory of its page and nowhere else, so there is no choice to read here, and the board asks what a child of the first years counts: adding and taking away to twenty, and the
 * tables of 2, 5 and 10
 */
export const MASTER_BLOCKS: readonly string[] = ["add:1-10", "add:11-20", "sub:1-10", "sub:11-20", "mul:2", "mul:5", "mul:10"];
export const masterSession = (): Session => ({ ...newSession(), ops: ["add", "sub", "mul"], ticked: MASTER_BLOCKS });

/** how many blocks a crate holds, by how hard the example was: a plain one, one that goes over a ten, a multiplication or a division */
export const CRATE = { plain: 3, overTen: 5, table: 6 } as const;
const TEN = 10;

/** whether adding or taking away goes over a ten: the ones do not fit (8 + 5, 13 − 5) */
function overTen(example: Example): boolean {
  const [a, b] = example.terms;
  if (example.op === "add") return (a % TEN) + (b % TEN) >= TEN;
  if (example.op === "sub") return a % TEN < b % TEN;
  return false;
}

/** how many blocks the crate of an example holds */
export function crateOf(example: Example): number {
  if (example.op === "mul" || example.op === "div") return CRATE.table;
  return overTen(example) ? CRATE.overTen : CRATE.plain;
}
