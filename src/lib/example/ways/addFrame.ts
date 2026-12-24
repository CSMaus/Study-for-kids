import { GROUND, TILE_SIZE, type Thing } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { asAnswer, cube, numbered, standing, thing } from "../layout";
import type { Way } from "../steps";

/**
 * two frames of ten places, two rows of five. 7 + 7: the first seven fill the first frame, three of the second seven fill it up to ten, and four go on to the second frame: 10 + 4.
 * for two numbers to ten whose sum passes ten
 */
const PLACES = 10;
const ROW = 5;
const FRAME_X = [-5.5, 0.5] as const;
/**
 * the second number waits in a row at the right of the second frame, in the middle of its depth: in front of the frames it stood over the word of the first number, or the word
 * lay small and far behind it (9 + 4, the owner, 24.12.2026); so both numbers and both words stand in one line before the camera. the cubes that fill the first frame go left to
 * it, the rest into the second
 */
const IN_FRONT = 0;
const WAIT_X = FRAME_X[1] + ROW + 1.5;
/** a cube stands on a tile of the frame */
const CUBE_ON_TILE = GROUND + TILE_SIZE[1] + 0.5;
/** the two rows of a frame a block apart: side by side, the numbers on the faces of the back row lay under those of the front row (9 + 4, 23.12.2026) */
const ROW_Z = 1.5;

const cell = (frame: 0 | 1, place: number, y: number): Vec3 => [FRAME_X[frame] + (place % ROW), y, place < ROW ? -ROW_Z : ROW_Z];

export const way: Way = {
  id: "addFrame",
  op: "add",
  rank: 3,
  fits: (ex) => ex.op === "add" && ex.terms.length === 2 && ex.terms.every((t) => t < PLACES) && ex.terms[0] + ex.terms[1] >= PLACES,
  steps(ex) {
    const [a, b] = ex.terms;
    const c = a + b;
    const fill = PLACES - a;
    const rest = b - fill;
    const tiles: Thing[] = [0, 1].flatMap((f) => Array.from({ length: PLACES }, (_, k) => thing(`f${f}c${k}`, "tile", "tile", cell(f as 0 | 1, k, standing("tile")))));
    const firsts = Array.from({ length: a }, (_, i) => cube(`a${i}`, "a", cell(0, i, CUBE_ON_TILE), { num: i + 1 }));
    const seconds = Array.from({ length: b }, (_, i) => cube(`b${i}`, "b", [WAIT_X + i, 1, IN_FRONT], { num: i + 1 }));
    // what fills the frame is counted on from the first number, and what waits keeps a count of its own, so no count goes off the picture
    // the cubes that wait slide up to the start of their line, and are counted afresh: so many are left (a count that went down on cubes that did not move read as counting anew)
    const filling = [
      ...seconds.slice(0, fill).map((t, i) => ({ ...t, at: cell(0, a + i, CUBE_ON_TILE), order: i, num: a + i + 1 })),
      ...numbered(seconds.slice(fill).map((t, i) => ({ ...t, at: [WAIT_X + i, 1, IN_FRONT] as Vec3 }))),
    ];
    const restMoved = [...filling.slice(0, fill), ...filling.slice(fill).map((t, i) => ({ ...t, at: cell(1, i, CUBE_ON_TILE), order: i, num: PLACES + i + 1 }))];
    const all = [...firsts, ...restMoved];
    return [
      { things: [...tiles, ...firsts], say: { key: "addFrame.first", params: { a } } },
      { things: [...tiles, ...firsts, ...seconds], say: { key: "addFrame.second", params: { b } } },
      { things: [...tiles, ...firsts, ...filling], say: { key: "addFrame.fill", params: { fill } } },
      { things: [...tiles, ...all], say: { key: "addFrame.rest", params: { rest } } },
      { things: [...tiles, ...asAnswer(numbered(all))], say: { key: "addFrame.end", params: { c, rest } } },
    ];
  },
};
