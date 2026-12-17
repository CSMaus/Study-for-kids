import type { Disc, Projector } from "./cameras";
import type { Item, Vec3 } from "./vocabulary";

/**
 * the number badges over blocks that are being built. a badge is a disc with a number, there for about two seconds
 * after its block appears. two badges that would overlap on the screen are not shown together: the one of the block
 * set last stays, and the earlier one goes out when the later one comes, so the last block set always has its number.
 * the plan is made from the screen positions the camera gives, so it is the same on a phone as on a wide screen.
 */

/** the seconds a badge stays when nothing crowds it, and the seconds a badge takes to come and to go */
export const LIFE = 2;
export const FADE_IN = 0.15;
export const FADE_OUT = 0.25;
/** the seconds between one block's appearing and the next's, which is when a block's number is put on */
export const STAGGER = 0.13;
/** the seconds a block takes to grow */
export const GROW = 0.18;
/** the width of a badge in world units, and the empty ring kept between two badges in pixels */
export const BADGE = 0.72;
export const BADGE_GAP = 2;

/** how high over a block's or a plant's middle its badge hangs */
const LIFT: Partial<Record<Item["kind"], number>> = { block: 0.95, flower: 1.25, post: 0.8, slab: 0.6, box: 0.8 };

export type Tag = { key: string; num: number; at: Vec3; born: number };
export type Planned = Tag & { dies: number };

/** the tags of the items of a scene that carry a number: when each appears, counted from the moment the picture was set */
export function tagsOf(items: readonly Item[], start = 0): Tag[] {
  const tags: Tag[] = [];
  for (const item of items) {
    const lift = LIFT[item.kind];
    if (lift !== undefined && "num" in item && item.num !== undefined && "order" in item && item.order !== undefined) {
      tags.push({ key: item.key, num: item.num, at: [item.at[0], item.at[1] + lift, item.at[2]], born: start + item.order * STAGGER });
    }
  }
  return tags;
}

function overlap(a: Disc, b: Disc): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r + BADGE_GAP;
}

/** when each badge goes out: after its life, or when a later badge that overlaps it comes, whichever is first */
export function planLabels(tags: readonly Tag[], project: Projector): Planned[] {
  const discs = tags.map((tag) => project(tag.at, BADGE));
  return tags.map((tag, i) => {
    let dies = tag.born + LIFE;
    tags.forEach((other, j) => {
      const mine = discs[i];
      const theirs = discs[j];
      const later = other.born > tag.born || (other.born === tag.born && j > i);
      if (later && mine && theirs && overlap(mine, theirs)) dies = Math.min(dies, other.born);
    });
    return { ...tag, dies };
  });
}

/** the badges that are shown at a time */
export function shownAt(plan: readonly Planned[], time: number): Planned[] {
  return plan.filter((p) => time >= p.born && time < p.dies);
}

/** how clear a badge is at a time, 0 to 1: it comes in quickly and, when its going is known, goes out before it */
export function opacityAt(p: Planned, time: number, still = false): number {
  if (time < p.born || time >= p.dies) return 0;
  if (still) return 1;
  return Math.min(1, (time - p.born) / FADE_IN, (p.dies - time) / FADE_OUT);
}

/**
 * with less motion nothing comes and goes, so the badges are those of the moment the last block has been set:
 * the ones that stay then, with the later crowding out the earlier as before
 */
export function stillTime(plan: readonly Planned[]): number {
  return plan.reduce((t, p) => Math.max(t, p.born), 0);
}
