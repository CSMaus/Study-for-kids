import type { Body, Vec3 } from "../../types";
import { RIVER_ZONE, groundAt } from "./data";
import { covered, fresh, lengthOf, putDown, rampCovered, rampOf, spans, type Bridge, type Lying } from "./bridge";
import { BOARD, BOARDS, CELL, POLES, RAMP, RAMP_LOW, RAMP_MID, TIES, boardBody, rampAt, rampStep } from "./things";

/**
 * the riddle of the bridge as it stands now, one for the page (.local/tasks/hall-truth.md, step 5): the drawing of the hall (thingsLife.ts) and the walk (walk/burrow.ts, walk/planks.ts)
 * read the same thing here. the walk changes it by `move` and tells every frame where the hero is; the drawing lays the boards where this says they are. it lives while the page does:
 * between visits the state of the castle keeps it (types.ts, `burrow`), and the walk puts the kept one here when one comes down (WalkView.tsx). here too is where a board is drawn and what its body is, from where the riddle says it is, so the picture and the body are one.
 */

/** what was last done, for the drawing and the sound */
/** (`rail`: a pair of posts of the railing was set; `railed`: the last one, the railing is whole) */
export type StageEvent = "taken" | "put" | "laid" | "over" | "built" | "off" | "rail" | "railed";
/** the hero in the hall: its feet, the way its body faces, whether it walks */
export type StageHero = { x: number; y: number; z: number; facing: number; walks: boolean };

/** what of the boards is heard (.local/sound/labyrinth-sounds.md, 39 to 53): a board lifted, put on the ground, seated in the poles (`n` 0 its near end, 1 its far end), too long, slid back, the bridge built, a sign burnt */
/** (and of the railing: a pair of posts set, `n` which; the light that runs along the whole railing; and the chest on the ledge as its lid is thrown back) */
export type StageSound = { what: "lift" | "ground" | "slot" | "over" | "slide" | "done" | "burn" | "rail" | "railed" | "chest"; n?: number };

/**
 * `heard` is what the drawing did that is heard: the walk takes it away each frame and says it for the sound. `wave` is how many seconds ago the bridge was built while the light still
 * runs along the river (-1 when it does not), `bright` how much of the built bridge's light the hall has (0 to 1: it is a quarter lighter at 1, and stays so); the drawing of the things
 * counts both and the drawing of the hall (life.ts) reads them. `pace` is how fast the moves of the boards and the light of the built bridge go, 1 as they are: only the one who
 * shoots them for a sheet slows them (scripts/browser/hall-truth.mjs). `chest` is whether the chest on the ledge is open: the walk sets it, the drawing throws the lid back
 */
export const stage: { bridge: Bridge; chest: boolean; version: number; hero: StageHero | null; event: StageEvent | null; heard: StageSound[]; wave: number; bright: number; pace: number } = { bridge: fresh(), chest: false, version: 0, hero: null, event: null, heard: [], wave: -1, bright: 0, pace: 1 };
/** the hall is this much lighter when the bridge is built */
export const BUILT_LIGHT = 0.25;

/** the riddle becomes another: the drawing and the walk see the new count */
export function move(next: Bridge, event: StageEvent | null): void {
  stage.bridge = next;
  stage.event = event;
  stage.version++;
}

/** a board on the shoulder when one comes into the hall lies where it lay at first */
export function settle(): void {
  if (stage.bridge.held === null) return;
  const { held, laid, lying } = stage.bridge;
  move(putDown(stage.bridge, fresh().lying[held]) ?? { held: null, laid, lying }, null);
}

/** how a board is drawn: the middle of its under side, how it is turned and tipped (degrees), how long it is drawn */
/** (`pitch`: how much its far end is lifted, degrees: a board of the ramp) */
export type Pose = { at: Vec3; yaw: number; roll: number; long: number; pitch?: number };

/** a board lies as it lay at first (on another, or tipped) while it has not been moved */
const isFirst = (board: number, l: Lying): boolean => l.x === BOARDS[board].at[0] && l.z === BOARDS[board].at[2] && l.yaw === BOARDS[board].yaw;

/** which boards each board lies on at first: the second 2 on the 3, the first 2 on the second 2 and on the 4 */
const RESTS: Readonly<Record<number, readonly number[]>> = { 3: [1], 4: [3, 2] };
/** a board on the ground is taken when no board still lies on it */
export const isFree = (s: Bridge, board: number): boolean =>
  board in s.lying && !Object.entries(RESTS).some(([upper, under]) => under.includes(board) && Number(upper) in s.lying && isFirst(Number(upper), s.lying[Number(upper)]));

export function lyingPose(board: number, l: Lying): Pose {
  const long = lengthOf(board) * CELL;
  if (isFirst(board, l)) return { at: BOARDS[board].at, yaw: BOARDS[board].yaw, roll: BOARDS[board].roll, long };
  return { at: [l.x, groundAt(l.x, l.z), l.z], yaw: l.yaw, roll: 0, long };
}

/** the gap between two boards of the bridge */
export const BOARD_GAP = 0.02;
/**
 * the boards of the bridge lie in the notches, their tops level with the poles: each from the end of the one before it (a gap between them) to its own end, and the last one up to the tie
 * that still lies at the edge of what is laid (the ties under the boards are gone: `tiesHidden`). its number is at its near end
 */
export function laidPoses(s: Bridge): { board: number; pose: Pose }[] {
  const list = spans(s);
  return list.map(({ board, z0, z1 }, k) => {
    const near = z1 - (k === 0 ? 0 : BOARD_GAP / 2);
    const far = k === list.length - 1 ? TIES[covered(s)] + POLES.tie / 2 : z0 + BOARD_GAP / 2;
    return { board, pose: { at: [(POLES.west + POLES.east) / 2, POLES.seat, (near + far) / 2], yaw: 90, roll: 0, long: near - far } };
  });
}
/** how many ties, from the near bank on, are not drawn: those the boards lie over */
export const tiesHidden = (s: Bridge): number => covered(s);

/** the wood of the bridge is stood on a hair over the far floor (things.ts, `DECK_HAIR`) */
export const DECK = POLES.top + 0.02;

/** the body of a board on the ground that was put there: it lies straight along x or along z */
function putBody(p: Pose): Body {
  const alongX = Math.round(p.yaw / 90) % 2 === 0;
  const [hx, hz] = alongX ? [p.long / 2, BOARD.wide / 2] : [BOARD.wide / 2, p.long / 2];
  return { shape: "box", min: [p.at[0] - hx, p.at[1], p.at[2] - hz], max: [p.at[0] + hx, p.at[1] + BOARD.thick, p.at[2] + hz], step: true };
}

/** the bodies of one board on the ground */
export function lyingBodies(board: number, l: Lying): Body[] {
  return isFirst(board, l) ? boardBody(BOARDS[board]) : [putBody(lyingPose(board, l))];
}

/**
 * the bodies of all the boards as the riddle has them: one on the ground is a low step, one in the bridge is a floor over the water from the outer side of one pole to the outer side of
 * the other; the one on the shoulder has none
 */
export function plankBodies(s: Bridge): Body[] {
  return [
    ...Object.entries(s.lying).flatMap(([k, l]) => lyingBodies(Number(k), l)),
    ...spans(s).map(({ z0, z1 }): Body => ({ shape: "box", min: [POLES.west, POLES.seat, z0], max: [POLES.east, DECK, z1], step: true, deck: true })),
    // (a board of the ramp is stood on as steps from cleat to cleat, as far up as the boards go)
    ...Array.from({ length: rampCovered(s) * RAMP.steps }, (_, k) => rampStep(k)),
  ];
}

/** the boards of the ramp lie on its poles from the foot up, a board after a board (a gap between them), each tipped as the poles lean; its number is at its lower end */
export function rampPoses(s: Bridge): { board: number; pose: Pose }[] {
  let cell = 0;
  return rampOf(s).map((board) => {
    const d0 = cell * CELL;
    cell += lengthOf(board);
    const [x, y] = rampAt((d0 + cell * CELL) / 2, RAMP.pole);
    return { board, pose: { at: [x, y, RAMP_MID], yaw: 0, roll: 0, pitch: Math.asin(RAMP.sin) * (180 / Math.PI), long: cell * CELL - d0 - BOARD_GAP } };
  });
}
/** where the boards of a ramp of so many cells end, along the wall: the hero lays the next one from here, standing before the foot or on the end of the last board */
export const rampHead = (cells: number): number => RAMP_LOW + cells * CELL * RAMP.cos;

/**
 * a board too long for what is left of the river is laid all the same for a moment: its near end on the poles where the boards end, its far part on the far bank, so it lies as a
 * slope. the middle of its under side, and how much its far end is lifted (radians)
 */
export function overPose(s: Bridge, board: number): { at: Vec3; pitch: number } {
  const [near, half] = [headOf(covered(s)), (lengthOf(board) * CELL) / 2];
  const pitch = Math.atan2(OVER_CLEAR - POLES.seat, near - RIVER_ZONE.z0);
  return { at: [(POLES.west + POLES.east) / 2, POLES.seat + half * Math.sin(pitch), near - half * Math.cos(pitch)], pitch };
}
/** how far over the far bank's edge such a board passes */
const OVER_CLEAR = 0.04;

/** where the laid boards end: the hero lays the next one from here, standing on the bank or on the end of the last board */
export const headOf = (cells: number): number => RIVER_ZONE.z1 - cells * CELL;
