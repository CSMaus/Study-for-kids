import { CARROT_PIECES, heartsFrom, type Food, type HeartAt } from "@/world/pets";

/**
 * the food of the walk (carrots for the rabbits, small fish for the cats, both for the dragons), as plain values.
 * it lies on the big table of the castle's kitchen and in baskets about the world (food.ts). the hero takes one thing and carries it in its hand. held out to the animal that likes it, it
 * is eaten (world/pets.ts); the other animal sniffs it and turns away and it stays in the hand; and the dragon roasts it with a small flame and eats it. the food lives in the walk that is
 * on the page and is kept nowhere: a walk begun again has an empty hand, and the heaps never end. this draws nothing (carrotView.ts draws).
 */

/** who the food was held out to and has not yet been taken by: a cat or a rabbit (by its number), or the dragon */
export type Eater = { who: "pet"; id: number } | { who: "dragon" };
/** the hand of the hero: the food in it (a carrot, a small fish, or none), and who it is held out to now */
export type Hand = { food: Food | null; to: Eater | null };

export const EMPTY_HAND: Hand = { food: null, to: null };

/** the lines of the key of action: by the bunch on the table, and by a rabbit or the dragon with a carrot in the hand */
export const TAKE_LINE: Record<Food, string> = { carrot: "walk.carrot.take", fish: "walk.fish.take" };
export const FEED_LINE = "walk.feed";
export const FOOD_LINES: readonly string[] = [TAKE_LINE.carrot, TAKE_LINE.fish, FEED_LINE];

/** how near the bunch on the table the hero takes a carrot, over the floor (the table is wide and chairs stand along it) */
export const CARROT_REACH = 2.1;

/** food is taken from a heap: one thing at a time. a hand that holds the same takes none (null), one that holds the other food puts that back and takes this; what is held out is not changed */
export const takeFood = (hand: Hand, food: Food): Hand | null => (hand.food === food || hand.to !== null ? null : { food, to: null });
/** the food in the hand is held out to one who eats it; null when there is none, or it is held out already */
export const holdOut = (hand: Hand, to: Eater): Hand | null => (hand.food !== null && hand.to === null ? { food: hand.food, to } : null);
/** the one it was held out to has taken it (or is no longer there to take it, `taken` false: the food stays) */
export const letGo = (hand: Hand, taken: boolean): Hand => (taken ? EMPTY_HAND : { food: hand.food, to: null });
/** the food the key of action would feed with here: it is in the hand and held out to no one; null when there is none */
export const canFeed = (hand: Hand): Food | null => (hand.to === null ? hand.food : null);

/* ---------- the dragon ---------- */

/**
 * what the dragon does when the hero touches it. stroked (`pet`), it breathes out a warm puff of smoke at `PET.puff` and hearts rise over its head from `PET.hearts`, till `PET.end`.
 * given a carrot (`feed`), it sniffs it, roasts it in the hand with a small flame from `FEED.roast` to `FEED.fly` (the carrot browns), the carrot flies from the hand into its mouth and
 * is there at `FEED.eaten` (a soft gulp), and then it is glad: a puff and hearts from `FEED.hearts`, till `FEED.end`. with less motion nothing flies: the carrot is brown at once and is
 * gone at `FEED.eaten`, and one heart rises
 */
export const PET = { puff: 0.35, hearts: [0.5, 0.8, 1.1], end: 2.4 } as const;
export const FEED = { roast: 0.5, fly: 1.6, eaten: 2.2, puff: 2.3, hearts: [2.4, 2.7, 3], end: 4.2 } as const;

export type Treat = { kind: "pet" | "feed"; t: number };
export type TreatSound = "purr" | "roast" | "gulp" | "heart" | "puff";

export const beginTreat = (kind: Treat["kind"]): Treat => ({ kind, t: 0 });

/** the treat a frame later (null when it is over) and what of it is heard in that frame; `puff` is the dragon's own breath of smoke, asked of it by the page */
export function stepTreat(treat: Treat, dt: number, still: boolean): { treat: Treat | null; heard: TreatSound[] } {
  const t = treat.t + dt;
  const heard: TreatSound[] = [];
  const at = (moment: number, what: TreatSound): void => {
    if (treat.t <= moment && t > moment) heard.push(what);
  };
  const feeds = treat.kind === "feed";
  at(0, "purr");
  if (feeds) {
    at(FEED.roast, "roast");
    at(FEED.eaten, "gulp");
  }
  at(feeds ? FEED.puff : PET.puff, "puff");
  const hearts = feeds ? FEED.hearts : PET.hearts;
  hearts.slice(0, still ? 1 : hearts.length).forEach((moment) => at(moment, "heart"));
  return { treat: t < (feeds ? FEED.end : PET.end) ? { kind: treat.kind, t } : null, heard };
}

export type TreatLook = {
  /** the carrot is in the hand still, how brown it is (0 fresh, 1 roasted), and whether the small flame is on it */
  inHand: boolean;
  roast: number;
  flame: boolean;
  /** how far the carrot has flown from the hand to the mouth (0 to 1), or null when it does not fly */
  fly: number | null;
  /** the hearts over the head of the dragon */
  hearts: HeartAt[];
};

const clamp = (v: number): number => Math.max(0, Math.min(1, v));

/** how a treat is drawn at its moment */
export function treatLook(treat: Treat, still: boolean): TreatLook {
  if (treat.kind === "pet") return { inHand: false, roast: 0, flame: false, fly: null, hearts: heartsFrom(treat.t, PET.hearts, still) };
  const t = treat.t;
  const flies = !still && t >= FEED.fly && t < FEED.eaten;
  return {
    inHand: t < (still ? FEED.eaten : FEED.fly),
    roast: still ? 1 : clamp((t - FEED.roast) / (FEED.fly - FEED.roast)),
    flame: !still && t >= FEED.roast && t < FEED.fly,
    fly: flies ? (t - FEED.fly) / (FEED.eaten - FEED.fly) : null,
    hearts: heartsFrom(t, FEED.hearts, still),
  };
}

/** the thirds of the carrot that are drawn in the hand: all of them while it is there */
export const piecesIn = (hand: Hand, hidden: boolean): number => (hand.food !== null && !hidden ? CARROT_PIECES : 0);
