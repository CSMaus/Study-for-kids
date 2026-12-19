import { STAGE_IDS } from "../../ids";
import { castleOf } from "../castle/assemble";
import type { PartId } from "../castle/data";
import type { Piece } from "../castle/plan";
import { GATE, GLYPH, KERB, LIFTED_BY, PEGS, RINGS, SIGN, SIGN_GOES, TERRACE_TOP, WALLS, type Vec2, type Vec3 } from "./data";
import { SIGN_PIXEL } from "./palette";
import { gapBetween, type Box } from "./route";

/**
 * what marks the castle out on the empty site: a low stone kerb along the line of the walls and round each tower, pegs with a rope strung from one to the next, two posts and a beam where
 * the gate will be, and in the middle, where the throne hall will be, a sign. it is written in the castle's own blocks (the middle of the terrace at 0, the ground at 0, a box by the middle of
 * its foot) and nothing is drawn here. every mark names the part of the castle that takes it away: the stage that builds what the mark shows. and no mark stays where a block of the
 * castle is built: the first stage whose blocks enter a mark's box is the stage that takes the mark away, whatever the table says, so the marks and the castle are never one in another.
 * the first stage lifts the marks onto the terrace.
 */

export type MarkMat = "stone" | "log" | "plank" | "rope" | "pixel";
export type PixelColour = keyof typeof SIGN_PIXEL;
export type Mark = {
  name: string;
  mat: MarkMat;
  /** the middle of the foot, the foot's height above the ground (or above the terrace once it is laid) */
  at: Vec3;
  size: Vec3;
  /** the part of the castle whose being built takes the mark away */
  until: PartId;
  /** a solid: the walker meets it. a pixel of the sign and the rope are no solid, and say so */
  body: boolean;
  colour?: PixelColour;
};

const STAGES: readonly string[] = STAGE_IDS;
const order = (part: PartId): number => (STAGES.includes(part) ? STAGES.indexOf(part) : Infinity);
const earlier = (a: PartId, b: PartId): PartId => (order(a) <= order(b) ? a : b);
const later = (a: PartId, b: PartId): PartId => (order(a) >= order(b) ? a : b);

/* ---------- the blocks of the castle a mark must not stand in ---------- */

const CELL = 2;
const DEPTH_MOST = 0.001;
let index: Map<string, Piece[]> | null = null;

/** the pieces of the stages of the castle, by the two-block cell of the ground they cover */
function castleCells(): Map<string, Piece[]> {
  if (index) return index;
  const cells = new Map<string, Piece[]>();
  for (const p of castleOf().plan.pieces) {
    if (!STAGES.includes(p.part)) continue;
    for (let x = Math.floor((p.at[0] - p.size[0] / 2) / CELL); x <= Math.floor((p.at[0] + p.size[0] / 2) / CELL); x++) {
      for (let z = Math.floor((p.at[2] - p.size[2] / 2) / CELL); z <= Math.floor((p.at[2] + p.size[2] / 2) / CELL); z++) cells.set(`${x},${z}`, [...(cells.get(`${x},${z}`) ?? []), p]);
    }
  }
  index = cells;
  return cells;
}

/** the first stage whose blocks enter the box of a mark when it stands on the terrace, or null when none does */
function firstConflict(m: Mark): PartId | null {
  const lo = [m.at[0] - m.size[0] / 2, m.at[1] + TERRACE_TOP, m.at[2] - m.size[2] / 2];
  const hi = [m.at[0] + m.size[0] / 2, m.at[1] + TERRACE_TOP + m.size[1], m.at[2] + m.size[2] / 2];
  const cells = castleCells();
  let first: PartId | null = null;
  for (let x = Math.floor(lo[0] / CELL); x <= Math.floor(hi[0] / CELL); x++) {
    for (let z = Math.floor(lo[2] / CELL); z <= Math.floor(hi[2] / CELL); z++) {
      for (const p of cells.get(`${x},${z}`) ?? []) {
        const inX = Math.min(hi[0], p.at[0] + p.size[0] / 2) - Math.max(lo[0], p.at[0] - p.size[0] / 2);
        const inY = Math.min(hi[1], p.at[1] + p.size[1]) - Math.max(lo[1], p.at[1]);
        const inZ = Math.min(hi[2], p.at[2] + p.size[2] / 2) - Math.max(lo[2], p.at[2] - p.size[2] / 2);
        if (inX > DEPTH_MOST && inY > DEPTH_MOST && inZ > DEPTH_MOST && (first === null || order(p.part) < order(first))) first = p.part;
      }
    }
  }
  return first;
}

/* ---------- the kerb ---------- */

type Sub = { ix: number; iz: number; until: PartId };

/** the kerb as boxes: the cells of the walls and of each tower's round, cut on a grid of half a block so that no two of them lie one over the other, then joined into long boxes */
function kerbMarks(): Mark[] {
  const subs = new Map<string, Sub>();
  const lay = (x: number, z: number, part: PartId) => {
    for (const dx of [-0.25, 0.25]) {
      for (const dz of [-0.25, 0.25]) {
        const ix = Math.floor((x + dx) / KERB.grid);
        const iz = Math.floor((z + dz) / KERB.grid);
        const key = `${ix},${iz}`;
        const known = subs.get(key);
        subs.set(key, { ix, iz, until: known ? later(known.until, part) : part });
      }
    }
  };
  const inRing = (x: number, z: number) => RINGS.some((r) => Math.hypot(x - r.at[0], z - r.at[1]) <= r.radius + 0.35);
  for (const w of WALLS) {
    for (let x = w.x[0]; x <= w.x[1]; x++) {
      for (let z = w.z[0]; z <= w.z[1]; z++) {
        if ((w.gate && Math.abs(x) <= 2) || inRing(x, z)) continue;
        lay(x, z, w.part);
      }
    }
  }
  for (const r of RINGS) {
    const reach = Math.ceil(r.radius) + 1;
    for (let x = -reach; x <= reach; x++) {
      for (let z = -reach; z <= reach; z++) {
        const d = Math.hypot(x, z);
        if (d <= r.radius + 0.35 && d > r.radius - 0.85) lay(r.at[0] + x, r.at[1] + z, r.part);
      }
    }
  }
  // a cell that the castle's blocks enter before its own part is built goes at that stage
  const mark = (ix: number, iz: number, nx: number, nz: number, until: PartId): Mark => ({
    name: "kerb",
    mat: "stone",
    at: [((ix + nx / 2) * KERB.grid), 0, ((iz + nz / 2) * KERB.grid)],
    size: [nx * KERB.grid, KERB.high, nz * KERB.grid],
    until,
    body: true,
  });
  const cells = [...subs.values()].map((s) => {
    const m = mark(s.ix, s.iz, 1, 1, s.until);
    const first = firstConflict(m);
    return { ...s, until: first ? earlier(first, s.until) : s.until };
  });
  const out: Mark[] = [];
  for (const until of new Set(cells.map((c) => c.until))) {
    const here = cells.filter((c) => c.until === until);
    const rows = new Map<number, number[]>();
    for (const c of here) rows.set(c.iz, [...(rows.get(c.iz) ?? []), c.ix]);
    // runs along x in each row, then rows of the same run beside one another joined
    const runs: { ix: number; n: number; iz: number; rows: number }[] = [];
    for (const [iz, list] of [...rows].sort((a, b) => a[0] - b[0])) {
      const sorted = [...list].sort((a, b) => a - b);
      let start = sorted[0];
      for (let k = 1; k <= sorted.length; k++) {
        if (k === sorted.length || sorted[k] !== sorted[k - 1] + 1) {
          runs.push({ ix: start, n: sorted[k - 1] - start + 1, iz, rows: 1 });
          start = sorted[k];
        }
      }
    }
    const joined: typeof runs = [];
    for (const r of runs) {
      const above = joined.find((j) => j.ix === r.ix && j.n === r.n && j.iz + j.rows === r.iz);
      if (above) above.rows++;
      else joined.push({ ...r });
    }
    for (const j of joined) out.push(mark(j.ix, j.iz, j.n, j.rows, until));
  }
  return out;
}

/* ---------- the pegs and the rope ---------- */

const onBox = (m: Mark): Box => ({ x0: m.at[0] - m.size[0] / 2, x1: m.at[0] + m.size[0] / 2, z0: m.at[2] - m.size[2] / 2, z1: m.at[2] + m.size[2] / 2 });

/** the pegs outside each wall, three blocks apart, with a rope from each to the next that is three blocks off; a peg that would stand on the kerb or touch it is not put */
function pegMarks(kerb: readonly Mark[]): Mark[] {
  const out: Mark[] = [];
  const lines: { part: PartId; name: string; along: "x" | "z"; across: number; from: number; to: number }[] = [
    { part: "wall-front", name: "front", along: "x", across: 13.5 + PEGS.off, from: -18, to: 18 },
    { part: "walls", name: "back", along: "x", across: -13.5 - PEGS.off, from: -18, to: 18 },
    { part: "walls", name: "west", along: "z", across: -19.5 - PEGS.off, from: -11, to: 11 },
    { part: "walls", name: "east", along: "z", across: 19.5 + PEGS.off, from: -11, to: 11 },
  ];
  for (const line of lines) {
    const kept: number[] = [];
    for (let s = Math.ceil(line.from / PEGS.every) * PEGS.every; s <= line.to; s += PEGS.every) {
      if (line.name === "front" && Math.abs(s) < PEGS.gate) continue;
      const at: Vec3 = line.along === "x" ? [s, 0, line.across] : [line.across, 0, s];
      const peg: Mark = { name: `peg.${line.name}.${s}`, mat: "log", at, size: PEGS.size, until: line.part, body: true };
      const box = onBox(peg);
      if (kerb.some((k) => gapBetween(box, onBox(k)) < PEGS.keep / 2)) continue;
      kept.push(s);
      out.push(peg);
    }
    for (let k = 1; k < kept.length; k++) {
      if (kept[k] - kept[k - 1] !== PEGS.every) continue;
      const mid = (kept[k] + kept[k - 1]) / 2;
      const long = PEGS.every - PEGS.size[0];
      const at: Vec3 = line.along === "x" ? [mid, PEGS.y, line.across] : [line.across, PEGS.y, mid];
      const size: Vec3 = line.along === "x" ? [long, PEGS.rope, PEGS.rope] : [PEGS.rope, PEGS.rope, long];
      out.push({ name: `rope.${line.name}.${kept[k]}`, mat: "rope", at, size, until: line.part, body: false });
    }
  }
  return out;
}

/* ---------- the gate and the sign ---------- */

function gateMarks(): Mark[] {
  const side = GATE.half - GATE.post / 2;
  const posts: Mark[] = [-1, 1].map((s) => ({ name: `gate.post.${s}`, mat: "log", at: [s * side, 0, GATE.z], size: [GATE.post, GATE.height - GATE.lintel, GATE.post], until: "wall-front", body: true }));
  const beam: Mark = { name: "gate.beam", mat: "log", at: [0, GATE.height - GATE.lintel, GATE.z], size: [GATE.half * 2, GATE.lintel, GATE.post], until: "wall-front", body: true };
  return [...posts, beam];
}

const COLOURS: Readonly<Record<string, PixelColour>> = { S: "stone", B: "roof", R: "flag", W: "window", D: "gate", G: "ground" };

function signMarks(): Mark[] {
  const [x, z] = SIGN.at as Vec2;
  const post: Vec3 = SIGN.post;
  const front = z + post[2] / 2;
  const base: Mark = { name: "sign.base", mat: "stone", at: [x, 0, z], size: SIGN.base, until: SIGN_GOES, body: true };
  const stand: Mark = { name: "sign.post", mat: "log", at: [x, SIGN.base[1], z], size: post, until: SIGN_GOES, body: true };
  const board: Mark = { name: "sign.board", mat: "plank", at: [x, SIGN.boardFoot, front + SIGN.board[2] / 2], size: SIGN.board, until: SIGN_GOES, body: true };
  const face = front + SIGN.board[2];
  const rows = GLYPH.length;
  const pixels: Mark[] = [];
  GLYPH.forEach((row, r) => {
    [...row].forEach((letter, k) => {
      const colour = COLOURS[letter];
      if (!colour) return;
      pixels.push({
        name: `sign.pixel.${r}.${k}`,
        mat: "pixel",
        at: [x + (k - (row.length - 1) / 2) * SIGN.pixel, SIGN.pixelFoot + (rows - 1 - r) * SIGN.pixel, face + SIGN.pixelDepth / 2],
        size: [SIGN.pixel, SIGN.pixel, SIGN.pixelDepth],
        until: SIGN_GOES,
        body: false,
        colour,
      });
    });
  });
  return [base, stand, board, ...pixels];
}

/** where the diamond floats over the sign: the middle of its foot, in the castle's blocks, above the top of the sign's post */
export function diamondAt(): Vec3 {
  return [SIGN.at[0], SIGN.base[1] + SIGN.post[1] + SIGN.diamond, SIGN.at[1]];
}

let made: Mark[] | null = null;

/** every mark of the site, each with the part that takes it away (made once; the castle is the one that has been placed) */
export function marksOf(): readonly Mark[] {
  if (made) return made;
  const kerb = kerbMarks();
  const rest = [...pegMarks(kerb), ...gateMarks(), ...signMarks()];
  made = [...kerb, ...rest.map((m) => {
    const first = firstConflict(m);
    return first ? { ...m, until: earlier(first, m.until) } : m;
  })];
  return made;
}

/** the marks that stand when these parts of the castle are built: a mark goes when its part is */
export function standing(built: readonly PartId[]): Mark[] {
  return marksOf().filter((m) => !built.includes(m.until));
}

/** whether the terrace is laid, so the marks stand on it */
export const lifted = (built: readonly PartId[]): boolean => built.includes(LIFTED_BY);
