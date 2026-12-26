import { chipPiece } from "@/lessons/engine";
import type { Lesson, LessonSpec } from "@/lessons/engine";
import { frameChippable } from "@/lessons/topics/big-house/plan";
import { worldPicture } from "@/lib/picture";
import { PRESETS } from "@/world/cameras";
import { buildingKeys, describe, extentOf, partKeys, type Box3, type BuildPart, type BuildWord, type Item, type Picture, type Vec2, type Vec3 } from "@/world/vocabulary";

/**
 * the red dragon of the tower by the field of a house's page (.local/sandbox/spec-table-dragon.md, 2.1). all the houses stand on one plan: the walls from x -4.5 to 4.5 and z -3.5
 * to 3.5, the eaves of the roof at a height of 4.5 (the roof hangs over to x -5), the garden at z 4 to 6 in front, the fence along z 6.5 from x -7 to 7. the camera looks from +x +z,
 * so the left of the picture is -x +z: the dragon lies at the left edge of the field, in front of the left wall and beside the garden, in profile to the camera, with its nose to the
 * front left corner of the walls (-4.5, 3.5). further back it would be hidden by the walls as they rise (the first try, x -6.4, z 0.6, was behind them)
 */
export const HOUSE_DRAGON = {
  /** the middle of its body on the ground (the top of the ground is at 0.5); its near wing passes left of the end of the fence (x -7), its nose stays a block off the garden */
  at: [-8.8, 0.5, 5.2] as const,
  /** the turn that puts its nose toward the front left corner of the walls: the front of the body is (cos, 0, -sin) of it */
  yaw: Math.atan2(-(3.5 - 5.2), -4.5 + 8.8),
  /**
   * the size of a unit of its body in blocks: the head of the lying dragon is some 3 units high, so 0.3 puts its top about a block over the ground, far under the eaves (4.5), as
   * the rule asks (the head not above the eaves); its nose, some 11 units ahead of the middle of its body, then comes to about a block and a half from the corner of the walls
   */
  scale: 0.3,
  /** how far its lying head turns to each side to follow the block that grows, and how far it tilts up or down to it (the tower's turns 0.3 and does not tilt) */
  watcher: { turn: 1.1, tilt: 0.5 },
  seed: 7,
};

/**
 * where the nose of the lying dragon is in the world, about: the joint of its lying head is some 10.8 units of its body ahead of its middle and 1.9 up, the nose 4 more ahead. the building
 * is touched at its point nearest this, and the block nearest it is the one it nudges
 */
const NOSE_AHEAD = 14.8;
const NOSE_UP = 1.9;
export const NOSE_AT: Vec3 = [
  HOUSE_DRAGON.at[0] + NOSE_AHEAD * HOUSE_DRAGON.scale * Math.cos(HOUSE_DRAGON.yaw),
  HOUSE_DRAGON.at[1] + NOSE_UP * HOUSE_DRAGON.scale,
  HOUSE_DRAGON.at[2] - NOSE_AHEAD * HOUSE_DRAGON.scale * Math.sin(HOUSE_DRAGON.yaw),
];
/** how far the nudged block comes out of its place: half a cell out of the side the camera sees, a little along it toward the dragon, and a little up, so it is seen drawn out */
export const OUT_BY = 0.5;
export const OUT_ALONG = 0.15;
export const OUT_UP = 0.15;
/** a window counts this much farther from the dragon: a pane drawn out is hardly noticed */
const PANE_FARTHER = 100;
/** the way from the house to the camera of the house (cameras.ts, the preset `house`: its turn about the upright and its height): the sides of a block it sees are those that face this way */
const CAMERA_TOWARD: Vec3 = [Math.sin(PRESETS.house.yaw) * Math.cos(PRESETS.house.pitch), Math.sin(PRESETS.house.pitch), Math.cos(PRESETS.house.yaw) * Math.cos(PRESETS.house.pitch)];
/**
 * a point where the camera of the house is, about (its target and some 20 blocks out along its way): the dragon looks there, at the panel of the task, after a slip on an example that no
 * longer changes (a button of the page has no point in the world, .local/sandbox/spec-table-dragon.md 2.3)
 */
const CAMERA_OUT = 20;
export const CAMERA_AT: Vec3 = [
  PRESETS.house.target[0] + CAMERA_TOWARD[0] * CAMERA_OUT,
  PRESETS.house.target[1] + CAMERA_TOWARD[1] * CAMERA_OUT,
  PRESETS.house.target[2] + CAMERA_TOWARD[2] * CAMERA_OUT,
];
/** the level sides of a block the camera of the house sees: the front (+z) and the right (+x) */
const SEEN_SIDES: readonly Vec3[] = (
  [
    [0, 0, 1],
    [1, 0, 0],
    [0, 0, -1],
    [-1, 0, 0],
  ] as const
).filter((n) => n[0] * CAMERA_TOWARD[0] + n[2] * CAMERA_TOWARD[2] > 0.2);

/** the things of the building words of a picture that stand (not those growing in now), with their keys */
const standingItems = (picture: Picture): Item[] => describe(picture.flatMap((w) => (w.word === "build" ? [{ ...w, building: 0 }] : []))).items;

/** the keys of the blocks of a picture that grow in now (the part of a right answer): the dragon nudges a block of the last part that was finished */
export function growingKeysOf(picture: Picture): string[] {
  const growing = picture.flatMap((w): BuildWord[] => (w.word === "build" && w.building > 0 ? [{ ...w, parts: w.parts.slice(w.placed, w.placed + w.building), placed: w.building, building: 0, extras: [] }] : []));
  return describe(growing)
    .items.filter((i) => i.kind === "block")
    .map((i) => i.key);
}

/** the point of a box nearest a point */
const nearestOn = (at: Vec3, size: Vec3, p: Vec3): Vec3 => [0, 1, 2].map((k) => Math.max(at[k] - size[k] / 2, Math.min(at[k] + size[k] / 2, p[k]))) as unknown as Vec3;
const sizeOf = (i: Item): Vec3 => (i.kind === "box" ? i.size : [1, 1, 1]);
const far = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export type HouseTouch = {
  /** the keys of the things of the building: they sway together */
  keys: string[];
  /** the point of the building nearest the dragon's nose: what it pokes, nibbles, claws and pushes */
  rock: Vec3 | null;
  /** the one block it may nudge out: of a part that was finished, seen by the camera, nearest its nose (`looseOf`); its key, its middle and the way it comes out */
  loose: { key: string; at: Vec3; out: Vec3 } | null;
  /** where the touch comes from on the ground (the building leans away from it) */
  from: Vec2;
};

/**
 * what the dragon touches of the building of a picture (.local/sandbox/spec-table-dragon.md, 2.3): the building's things sway, its nearest point is touched, and a block of the parts
 * that were finished (`finished`, the keys of the blocks they put up) that the camera sees may be nudged half a cell out toward it and the dragon (`looseOf`)
 */
export function houseTouchOf(picture: Picture, finished: readonly string[]): HouseTouch {
  const keys = buildingKeys(picture);
  const standing = standingItems(picture).filter((i) => i.kind === "block" || i.kind === "box");
  let rock: Vec3 | null = null;
  let best = Infinity;
  for (const i of standing) {
    const p = nearestOn(i.at, sizeOf(i), NOSE_AT);
    const d = far(p, NOSE_AT);
    if (d < best) {
      best = d;
      rock = p;
    }
  }
  return { keys, rock, loose: looseOf(standing, finished, extentOf(picture, "standing")), from: [NOSE_AT[0], NOSE_AT[2]] };
}

/** whether the ray from `from` along `way` passes through a box (its middle and size) before `most` */
function rayHits(from: Vec3, way: Vec3, at: Vec3, size: Vec3, most: number): boolean {
  let near = 0;
  let farthest = most;
  for (let k = 0; k < 3; k++) {
    const lo = at[k] - size[k] / 2;
    const hi = at[k] + size[k] / 2;
    if (Math.abs(way[k]) < 1e-9) {
      if (from[k] <= lo || from[k] >= hi) return false;
      continue;
    }
    const a = (lo - from[k]) / way[k];
    const b = (hi - from[k]) / way[k];
    near = Math.max(near, Math.min(a, b));
    farthest = Math.min(farthest, Math.max(a, b));
    if (near >= farthest) return false;
  }
  return true;
}

/** how far the camera's ray from a side is looked along for what stands in its way, in blocks: past the house and its yard */
const LOOK_REACH = 30;

/**
 * the block the dragon may nudge out (the orchestrator, 25.12.2026, task 4.9): of the blocks the finished parts of this house put up (`finished`; never one of the part in hand, which
 * is not among them), one the camera sees, nearest the dragon's nose. a block is seen when a level side of it faces the camera (the front or the right) and out of the building (never into
 * the house), nothing stands against that side, and the camera's ray from that side meets nothing; it comes half a cell out of that side, a little along it toward the dragon, and a little
 * up. a window comes last. none when no such block stands (the parts finished are walls the camera does not see the outside of): the dragon then does other gestures
 */
/**
 * how the camera of the house sees the blocks of what stands: a side of a block is seen when it faces the camera (the front or the right), nothing stands against it, and the camera's ray
 * from it meets nothing on its way
 */
function sightOf(standing: readonly Item[], eye?: Vec3): (i: Item, n: Vec3) => boolean {
  const taken = new Set(standing.map((i) => i.at.map((v) => Math.round(v * 2)).join(",")));
  // a wall of planks is one box over many cells: a cell inside one is taken too
  const boxes = standing.filter((i) => i.kind === "box");
  const inside = (b: Item, p: Vec3) => [0, 1, 2].every((k) => Math.abs(p[k] - b.at[k]) < sizeOf(b)[k] / 2);
  const free = (p: Vec3) => !taken.has(p.map((v) => Math.round(v * 2)).join(",")) && !boxes.some((b) => inside(b, p));
  return (i, n) => {
    if (!free([i.at[0] + n[0], i.at[1] + n[1], i.at[2] + n[2]])) return false;
    const from: Vec3 = [i.at[0] + n[0] * 0.51, i.at[1] + n[1] * 0.51, i.at[2] + n[2] * 0.51];
    // the ray to the camera: along its way (as if it were far), or, with `eye`, to the point it stands at (it is near, and from a block at the back the ray rises less steeply)
    const reach = eye ? far(from, eye) : LOOK_REACH;
    const way: Vec3 = eye ? [(eye[0] - from[0]) / reach, (eye[1] - from[1]) / reach, (eye[2] - from[2]) / reach] : CAMERA_TOWARD;
    return !standing.some((s) => s !== i && (s.kind === "block" || s.kind === "box") && rayHits(from, way, s.at, sizeOf(s), reach));
  };
}

/**
 * where the camera of a house's page stands, about: measured on the page (canvas.__camera, 26.12.2026) at 844x390 (12, 13.4, 20.6), the nearer of the two sizes, and at 1280x800 (13.4, 14.7,
 * 23). a chip is judged seen by the rays to these points, and only when both meet nothing, so what is chipped is seen at either size: the camera is near, so from a block at the back the ray
 * rises less steeply than its way from the middle of the house (Ф1, run 5: blocks of the back wall were judged seen over the front wall, and the chip of the second part of the house of
 * addition, seed 8, was not seen)
 */
const CAMERA_EYES: readonly Vec3[] = [
  [12, 13.4, 20.6],
  [13.4, 14.7, 23],
];

/** the sides of a block by which a chip is seen: the level sides the camera sees, and the top (the camera looks down on the house) */
const CHIP_SIDES: readonly Vec3[] = [...SEEN_SIDES, [0, 1, 0]];

/**
 * the keys of the blocks of the frame of a house the dragon may chip (big-house/plan.ts, `frameChippable`: the posts of logs, the lintel, the belt and the gables, all above the foot; the
 * floor and the lowest row on the ground stay) of both houses: they stand from the first task to the last, are no part of any example, and the rabbits' blocks (`LAID`, and the rows laid
 * after a slip) are not among them. a block is keyed by its material and cell, so a key of the frame is never a key of the walls or the roof. the engine counts the same blocks (the
 * lesson's `frameBlocks`, from the same function)
 */
export const FRAME_CHIP_KEYS: ReadonlySet<string> = new Set((["a", "b"] as const).flatMap((which) => partKeys({ word: "build", parts: frameChippable(which), placed: 0, building: 0 })));

/**
 * the keys of the blocks of the finished parts in the order the dragon chips them off (the orchestrator, 25.12.2026, task 6.5; picture.ts `chippedKeys` takes from the end of the last part
 * back): the parts stay in their order, and within a part the blocks the camera sees (`sightOf`, the same test as the block it nudges, though a side that looks into the house counts, a block
 * of the back wall seen through a gap of the front, and so does the top) come last, each group in the order it was laid. the last laid of those seen goes first, so a chip is seen. what is seen is judged on the
 * picture with all its blocks standing (the page's own, before the dragon's marks), so the order holds while blocks are off
 */
export function chipOrderOf(picture: Picture, parts: readonly (readonly string[])[]): string[][] {
  const seen = chipSightOf(picture);
  return parts.map((part) => {
    const shown = part.filter(seen);
    const hidden = part.filter((k) => !shown.includes(k));
    return [...hidden, ...shown];
  });
}

/** whether the camera of the house sees a block of a picture by a side a chip shows on (`CHIP_SIDES`), judged with all the picture's blocks standing */
export function chipSightOf(picture: Picture): (key: string) => boolean {
  const standing = standingItems(picture).filter((i) => i.kind === "block" || i.kind === "box");
  const byKey = new Map(standing.map((i) => [i.key, i] as const));
  const eyes = CAMERA_EYES.map((eye) => sightOf(standing, eye));
  return (key) => {
    const i = byKey.get(key);
    return i !== undefined && eyes.every((sees) => CHIP_SIDES.some((n) => sees(i, n)));
  };
}

/**
 * what of a picture the order of the chips is worked out of (26.12.2026, run 10: «дыры не прыгают»): only the building words that stand through every example of the part in hand, those
 * with a block of a finished part (`own`) or of the frame among the blocks they hold (the chains built so far with the rabbits' first blocks, `LAID`, and the frame with its foot). the word
 * of the part in hand (the rabbits' blocks of this example, more or fewer after every slip, `swapExample`) and the rows the rabbits laid after a slip (the house of multiplication) are left
 * out: they change with the example, and with them in, a new example could move holes the child had seen. in their place the queue takes every block the part in hand may have standing
 * by any example (`handReachOf`), so it is the same for every example of a part and every chip is still seen whatever the example
 */
function chipGroundOf(picture: Picture, own: ReadonlySet<string>): Picture {
  return picture.filter((w) => w.word === "build" && isGround(w, own));
}
const isGround = (w: BuildWord, own: ReadonlySet<string>): boolean => {
  const keys = partKeys(w);
  return w.parts.some((p, i) => i < w.placed && p.kind === "block" && (own.has(keys[i]) || FRAME_CHIP_KEYS.has(keys[i])));
};

/**
 * every block the part in hand of task `taskIndex` may have standing before its answer, whatever example a slip brings (`swapExample`): the rabbits' blocks of each example the part may
 * take (of its kind's list, all that fit the parts before, as loosely as a swap asks), as one word that stands. the queue of the chips takes them all as standing in the way
 * (`chipQueueOf`, `reach`), so a block it judges seen is seen with the blocks of any example, and the queue is the same for all of them (run 10, «дыры не прыгают»). worked out once a part:
 * the parts before do not change at a slip
 */
export function handReachOf(spec: LessonSpec, lesson: Lesson, taskIndex: number, parts: readonly (readonly string[])[]): Picture {
  const place = spec.plan[taskIndex];
  if (!place) return [];
  const kind = spec.kinds[place.kind];
  const builder = kind.steps[place.level]?.[0];
  if (!builder) return [];
  const before = lesson.tasks.slice(0, taskIndex);
  const own = new Set(parts.flat());
  const got = new Map<string, BuildPart>();
  for (const task of kind.generator.list?.() ?? [lesson.tasks[taskIndex]]) {
    if (!task || (kind.fits && !kind.fits(task, before, [], true))) continue;
    for (const w of worldPicture(builder(task, before).before)) {
      if (w.word !== "build" || isGround(w, own)) continue;
      const keys = partKeys(w);
      w.parts.forEach((p, i) => {
        if (i < w.placed && (p.kind === "block" || p.kind === "box") && !got.has(keys[i])) got.set(keys[i], p);
      });
    }
  }
  const all = [...got.values()];
  return all.length > 0 ? [{ word: "build", parts: all, placed: all.length, building: 0 }] : [];
}

/** the key of the cell a point is in, by halves (as `sightOf` keys what stands) */
const cellKeyOf = (p: Vec3): string => p.map((v) => Math.round(v * 2)).join(",");

/**
 * the keys of the blocks in the very order the dragon chips them off, the first `n` of it being the `n` off (the owner, 26.12.2026: «дом до основания может быть разрушен неправильными
 * ответами!!»): every block of the finished parts and every block of the frame above its foot (`FRAME_CHIP_KEYS`), so the house may go down to its foot, the floor and the lowest row of
 * the frame. never a block of the part in hand, a flower or a block the rabbits laid.
 *
 * the order is chosen greedily, chip by chip as the engine cuts them (damage.ts `chipPiece`): the first block of each chip is the first, by the order below, that the camera sees
 * (`chipSightOf`'s test, at both sizes) with the blocks before it already off, so every chip takes a block seen at its moment, and the wall at the back shows as the front one goes.
 * the order: the blocks of the finished parts before those of the frame (the child's work goes first, as before), and of each the nearest the camera first, so the house crumbles from
 * its corner nearest the camera, from the top down, and back from there; of one distance by key. a block no taking off ever shows (behind the part in hand, say) is kept for the last
 * chips, never the first of one. it is worked out of what stands through every example of the part (`chipGroundOf`) with every block the part in hand may have (`reach`, of
 * `handReachOf`), so a reload with blocks off and a new example after a slip show the same holes (run 10).
 *
 * what it costs: each block's rays to the camera are cast once against what stands, and what stands in their way is noted; a block taken off then only counts down the rays it stood in
 */
export function chipQueueOf(picture: Picture, parts: readonly (readonly string[])[], reach: Picture = []): string[] {
  const growing = new Set(growingKeysOf(picture));
  const own = new Set(parts.flat());
  const standing = standingItems([...chipGroundOf(picture, own), ...reach]).filter((i) => i.kind === "block" || i.kind === "box");
  const near = CAMERA_EYES[0];
  const cands = standing
    .map((item, at) => ({ item, at }))
    .filter(({ item }) => item.kind === "block" && !growing.has(item.key) && (own.has(item.key) || FRAME_CHIP_KEYS.has(item.key)))
    .map(({ item, at }) => ({ item, at, tier: own.has(item.key) ? 0 : 1, d: Math.round(far(item.at, near) * 1e6) }))
    .sort((a, b) => a.tier - b.tier || a.d - b.d || (a.item.key < b.item.key ? -1 : a.item.key > b.item.key ? 1 : 0));
  // which standing thing is which block that may go
  const slot = new Map<number, number>();
  cands.forEach((c, n) => slot.set(c.at, n));
  const byCell = new Map<string, number[]>();
  standing.forEach((s, n) => {
    const key = cellKeyOf(s.at);
    const list = byCell.get(key);
    if (list) list.push(n);
    else byCell.set(key, [n]);
  });
  const boxes = standing.flatMap((s, n) => (s.kind === "box" ? [n] : []));
  const inside = (b: Item, p: Vec3) => [0, 1, 2].every((k) => Math.abs(p[k] - b.at[k]) < sizeOf(b)[k] / 2);
  // each ray (a block, an eye, a side): how many blocks that may go still stand in its way (Infinity when something that stays does), and the rays each block stands in
  const RAYS = CAMERA_EYES.length * CHIP_SIDES.length;
  const left = new Float64Array(cands.length * RAYS);
  const stoods: number[][] = cands.map(() => []);
  // the box round each thing that stands, for a quick look at what may lie on a block's rays at all
  const lo = standing.map((s) => [0, 1, 2].map((k) => s.at[k] - sizeOf(s)[k] / 2));
  const hi = standing.map((s) => [0, 1, 2].map((k) => s.at[k] + sizeOf(s)[k] / 2));
  cands.forEach((c, n) => {
    const i = c.item;
    // what lies in the box round all the rays of this block (from a little round it to the eyes): only that may be in their way
    const from0 = [0, 1, 2].map((k) => Math.min(i.at[k] - 0.51, ...CAMERA_EYES.map((eye) => eye[k])));
    const to0 = [0, 1, 2].map((k) => Math.max(i.at[k] + 0.51, ...CAMERA_EYES.map((eye) => eye[k])));
    const around: number[] = [];
    for (let idx = 0; idx < standing.length; idx++) {
      if (idx !== c.at && lo[idx][0] < to0[0] && hi[idx][0] > from0[0] && lo[idx][1] < to0[1] && hi[idx][1] > from0[1] && lo[idx][2] < to0[2] && hi[idx][2] > from0[2]) around.push(idx);
    }
    CAMERA_EYES.forEach((eye, e) => {
      CHIP_SIDES.forEach((side, s) => {
        const ray = n * RAYS + e * CHIP_SIDES.length + s;
        const inWay = new Set<number>();
        let stays = false;
        const meet = (idx: number) => {
          if (idx === c.at) return;
          if (!slot.has(idx)) stays = true;
          else inWay.add(slot.get(idx)!);
        };
        // what stands against the side
        const p: Vec3 = [i.at[0] + side[0], i.at[1] + side[1], i.at[2] + side[2]];
        for (const idx of byCell.get(cellKeyOf(p)) ?? []) meet(idx);
        for (const idx of boxes) if (!stays && inside(standing[idx], p)) meet(idx);
        // what stands on the way to the eye
        if (!stays) {
          const from: Vec3 = [i.at[0] + side[0] * 0.51, i.at[1] + side[1] * 0.51, i.at[2] + side[2] * 0.51];
          const reach = far(from, eye);
          const way: Vec3 = [(eye[0] - from[0]) / reach, (eye[1] - from[1]) / reach, (eye[2] - from[2]) / reach];
          for (let m = 0; m < around.length && !stays; m++) {
            const s2 = standing[around[m]];
            if (rayHits(from, way, s2.at, sizeOf(s2), reach)) meet(around[m]);
          }
        }
        left[ray] = stays ? Infinity : inWay.size;
        if (!stays) for (const b of inWay) stoods[b].push(ray);
      });
    });
  });
  const seenNow = (n: number) => {
    for (let e = 0; e < CAMERA_EYES.length; e++) {
      let any = false;
      for (let s = 0; s < CHIP_SIDES.length && !any; s++) any = left[n * RAYS + e * CHIP_SIDES.length + s] === 0;
      if (!any) return false;
    }
    return true;
  };
  // a block no taking off ever shows (hidden behind what stays, the part in hand say): it goes in a chip with a seen one, never first in it
  const hiddenEver = cands.map((_, n) => {
    for (let e = 0; e < CAMERA_EYES.length; e++) {
      let any = false;
      for (let s = 0; s < CHIP_SIDES.length && !any; s++) any = left[n * RAYS + e * CHIP_SIDES.length + s] !== Infinity;
      if (!any) return true;
    }
    return false;
  });
  // the greedy pick, a chip at a time as the engine cuts them (damage.ts, `chipPiece`): its first block the first seen, the rest the blocks never seen while any is left, else the
  // first seen again. a block once seen stays seen (taking blocks off only clears the way)
  const sizes = parts.map((p) => p.length);
  const frame = cands.filter((c) => c.tier === 1).length;
  const off = new Uint8Array(cands.length);
  const seen = new Uint8Array(cands.length);
  const out: string[] = [];
  const firstSeen = (): number => {
    let first = -1;
    for (let n = 0; n < cands.length; n++) {
      if (off[n] || hiddenEver[n]) continue;
      if (first < 0) first = n;
      if (seen[n] || seenNow(n)) {
        seen[n] = 1;
        return n;
      }
    }
    return first;
  };
  const firstHidden = (): number => hiddenEver.findIndex((h, n) => h && !off[n]);
  const take = (n: number) => {
    off[n] = 1;
    out.push(cands[n].item.key);
    for (const ray of stoods[n]) left[ray]--;
  };
  // the chips as the engine cuts them, and the places kept for the blocks never seen: the last places of the last chips that are not the first of their chip
  const pieces: number[] = [];
  for (let c = 0; c < cands.length; ) {
    const piece = chipPiece(sizes, c, frame) || cands.length - c;
    pieces.push(piece);
    c += piece;
  }
  const forHidden = new Uint8Array(cands.length);
  let hiddenLeft = hiddenEver.filter(Boolean).length;
  for (let p = pieces.length - 1, end = cands.length; p >= 0 && hiddenLeft > 0; end -= pieces[p], p--) {
    for (let k = pieces[p] - 1; k >= 1 && hiddenLeft > 0; k--, hiddenLeft--) forHidden[end - pieces[p] + k] = 1;
  }
  for (const piece of pieces) {
    for (let k = 0; k < piece; k++) {
      let n = forHidden[out.length] ? firstHidden() : firstSeen();
      if (n < 0) n = forHidden[out.length] ? firstSeen() : firstHidden();
      take(n);
    }
  }
  // (a block of a finished part not in the picture, which should not be: last, so the count is still the engine's)
  const placed = new Set(out);
  for (const part of [...parts].reverse()) for (const key of [...part].reverse()) if (!placed.has(key)) out.push(key);
  return out;
}

function looseOf(standing: readonly Item[], finished: readonly string[], box: Box3 | null): HouseTouch["loose"] {
  const wanted = new Set(finished);
  if (wanted.size === 0) return null;
  const mid: Vec2 = box ? [(box.x[0] + box.x[1]) / 2, (box.z[0] + box.z[1]) / 2] : [0, 0];
  const sees = sightOf(standing);
  let loose: HouseTouch["loose"] = null;
  let best = Infinity;
  for (const i of standing) {
    if (i.kind !== "block" || !wanted.has(i.key)) continue;
    const d = far(i.at, NOSE_AT) + (i.material === "window" ? PANE_FARTHER : 0);
    if (d >= best) continue;
    // the seen side that looks most toward the dragon, of those that look out of the building (a block is never pushed into the house)
    const toNose: Vec2 = [NOSE_AT[0] - i.at[0], NOSE_AT[2] - i.at[2]];
    const sides = SEEN_SIDES.filter((n) => n[0] * (i.at[0] - mid[0]) + n[2] * (i.at[2] - mid[1]) > 0 && sees(i, n)).sort((a, b) => b[0] * toNose[0] + b[2] * toNose[1] - (a[0] * toNose[0] + a[2] * toNose[1]));
    const n = sides[0];
    if (!n) continue;
    // along the side, toward the dragon: across the side's way, on the side of the nose
    const along = n[0] === 0 ? Math.sign(toNose[0] || -1) : Math.sign(toNose[1] || 1);
    const out: Vec3 = [n[0] * OUT_BY + (n[0] === 0 ? along * OUT_ALONG : 0), OUT_UP, n[2] * OUT_BY + (n[2] === 0 ? along * OUT_ALONG : 0)];
    best = d;
    loose = { key: i.key, at: i.at, out };
  }
  return loose;
}

/** the middle of a box */
const middleOf = (b: Box3): Vec3 => [(b.x[0] + b.x[1]) / 2, (b.y[0] + b.y[1]) / 2, (b.z[0] + b.z[1]) / 2];

/** what the dragon watches: the parts of the building that grow now (the last that stood when none grows), else the middle of what stands; at the end, the middle of the whole house */
export function watchPointOf(picture: Picture, finished: boolean): Vec3 | null {
  if (finished) {
    const whole = extentOf(picture);
    return whole ? middleOf(whole) : null;
  }
  const growing: Picture = picture.flatMap((w) => {
    if (w.word !== "build") return [];
    const from = w.building > 0 ? w.placed : Math.max(0, w.placed - 1);
    const to = w.building > 0 ? w.placed + w.building : w.placed;
    return to > from ? [{ ...w, parts: w.parts.slice(from, to), placed: to - from, building: 0, extras: [] }] : [];
  });
  const box = extentOf(growing) ?? extentOf(picture, "standing");
  return box ? middleOf(box) : null;
}
