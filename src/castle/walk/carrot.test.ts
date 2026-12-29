import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { BITE_AT, CARROT_PIECES, EAT_TAKE, EAT_TIME, FED_FOLLOW, FOLLOW_TIME, REFUSE_TIME, SNIFF_TIME, carrotLeft, feed, heartsAt, offered, poseOf, spawnPets, stepPet, tookCarrot, type HeroAt, type Pet } from "@/world/pets";
import { MOUTH_CARROT } from "@/world/petsView";
import { makeRng } from "@/world/rng";
import { CARROTS, CHAIR_ROWS, CHAIR_STEPS, TABLE } from "../rooms/kitchen/data";
import { CLOTH_SIZE } from "../rooms/kitchen/layout";
import { CARROT_REACH, EMPTY_HAND, FEED, FOOD_LINES, PET, beginTreat, canFeed, holdOut, letGo, piecesIn, stepTreat, takeFood, treatLook, type Treat, type TreatSound } from "./carrot";
import { HAND_CARROT } from "./carrotView";

/** the carrot of the walk: taken from the table of the kitchen, carried, eaten by a rabbit in three bites, refused by a cat, roasted and eaten by the dragon */

const HERO: HeroAt = { x: 0, z: 0, floor: 0, ax: 0, az: 1 };
const FRAME = 1 / 60;
const free = (): boolean => true;
const animal = (kind: "bunny" | "cat"): Pet => {
  const [p] = spawnPets([{ kind, coat: kind === "bunny" ? "white" : "ginger", zone: { x0: 0, x1: 0, z0: 1, z1: 1 }, floor: 0, reach: 3 }], makeRng(1), free);
  return { ...p, rest: 60 };
};
/** the animal after so many seconds of frames, and all that was heard meanwhile */
function run(from: Pet, seconds: number, still = false, hero: HeroAt | null = HERO): { pet: Pet; heard: string[] } {
  let pet = from;
  const heard: string[] = [];
  const rng = makeRng(2);
  for (let n = 0; n < Math.round(seconds / FRAME); n++) {
    const next = stepPet(pet, FRAME, hero, rng, free, still);
    pet = next.pet;
    heard.push(...next.heard);
  }
  return { pet, heard };
}

describe("The carrot of the walk", () => {
  it("is taken one at a time, held out once, and leaves the hand only when it was taken", () => {
    expect(piecesIn(EMPTY_HAND, false)).toBe(0);
    const held = takeFood(EMPTY_HAND, "carrot");
    expect(held).toEqual({ food: "carrot", to: null });
    if (!held) return;
    expect(takeFood(held, "carrot")).toBeNull();
    // the other food is taken in its place
    expect(takeFood(held, "fish")).toEqual({ food: "fish", to: null });
    expect(piecesIn(held, false)).toBe(CARROT_PIECES);
    expect(canFeed(held)).toBe("carrot");
    expect(canFeed(EMPTY_HAND)).toBeNull();
    expect(holdOut(EMPTY_HAND, { who: "dragon" })).toBeNull();
    const out = holdOut(held, { who: "pet", id: 5 });
    expect(out?.to).toEqual({ who: "pet", id: 5 });
    if (!out) return;
    // held out, it is not held out again, no second animal is fed with it, and it is not changed for other food
    expect(holdOut(out, { who: "dragon" })).toBeNull();
    expect(canFeed(out)).toBeNull();
    expect(takeFood(out, "fish")).toBeNull();
    // the rabbit went off without it: it stays; the rabbit took it: the hand is empty, and another carrot can be taken
    expect(letGo(out, false)).toEqual({ food: "carrot", to: null });
    expect(letGo(out, true)).toEqual(EMPTY_HAND);
    expect(takeFood(letGo(out, true), "carrot")).not.toBeNull();
  });

  it("a fish is eaten by a cat in three bites on its four feet, and sniffed by a rabbit that lays its ears back", () => {
    const cat = animal("cat");
    expect([offered(cat, "fish"), offered(animal("bunny"), "fish")]).toEqual(["eat", "refuse"]);
    const fed = feed(cat, "fish");
    expect([fed.mood, fed.meal]).toEqual(["eat", "fish"]);
    const eaten = run(fed, EAT_TIME - 0.05);
    expect(eaten.heard).toEqual(["crunch", "crunch", "crunch", "heart", "heart", "heart"]);
    const biting = poseOf(run(fed, BITE_AT[1] + 0.08).pet, 0, false);
    expect(biting.pitch).toBe(0);
    expect(biting.nod).toBeGreaterThan(0.12);
    expect(run(fed, EAT_TIME + 0.1).pet.mood).toBe("follow");
    const sniffs = feed(animal("bunny"), "fish");
    expect([sniffs.mood, carrotLeft(sniffs)]).toEqual(["refuse", 0]);
    const away = poseOf(run(sniffs, REFUSE_TIME - 0.6).pet, 0, false);
    expect([away.ears > 0.8, away.eyesShut]).toEqual([true, true]);
    expect(offered(run(sniffs, REFUSE_TIME + 0.1).pet, "fish")).toBe("stroke");
    expect(offered(run(sniffs, REFUSE_TIME + 0.1).pet, "carrot")).toBe("eat");
  });

  it("is eaten by a rabbit in three bites with a crunch each, then hearts, and the rabbit follows twice as long as after a stroke", () => {
    const bunny = animal("bunny");
    expect(offered(bunny, "carrot")).toBe("eat");
    const fed = feed(bunny, "carrot");
    expect([fed.mood, fed.stage, tookCarrot(fed), carrotLeft(fed)]).toEqual(["eat", 2, false, 0]);
    // it takes the whole carrot out of the hand, and a third is gone at each bite
    expect(carrotLeft(run(fed, EAT_TAKE + 0.05).pet)).toBe(CARROT_PIECES);
    expect(BITE_AT.length).toBe(CARROT_PIECES);
    BITE_AT.forEach((at, n) => expect(carrotLeft(run(fed, at + 0.05).pet), `bite ${n}`).toBe(CARROT_PIECES - n - 1));
    const eaten = run(fed, EAT_TIME - 0.05);
    expect(eaten.heard).toEqual(["crunch", "crunch", "crunch", "heart", "heart", "heart"]);
    expect(eaten.pet.mood).toBe("eat");
    // it stands up to the carrot while it eats, and its head reaches at a bite
    const biting = poseOf(run(fed, BITE_AT[1] + 0.08).pet, 0, false);
    expect(biting.pitch).toBeLessThan(-0.3);
    expect(biting.nod).toBeGreaterThan(0.03);
    expect(heartsAt(run(fed, EAT_TIME - 0.5).pet, false).length).toBeGreaterThan(0);
    const after = run(fed, EAT_TIME + 0.1).pet;
    expect([after.mood, after.stay]).toEqual(["follow", FED_FOLLOW]);
    expect(FED_FOLLOW).toBe(FOLLOW_TIME * 2);
    // it still follows when a stroked one would have gone home, and goes home when its own time is over
    expect(run(after, FOLLOW_TIME + 2).pet.mood).toBe("follow");
    expect(run(after, FED_FOLLOW + 0.5).pet.mood).toBe("roam");
  });

  it("is sniffed by a cat that then turns away; the cat remembers it and is stroked the next time", () => {
    const cat = { ...animal("cat"), heading: Math.PI };
    expect(offered(cat, "carrot")).toBe("refuse");
    const sniffing = feed(cat, "carrot");
    expect([sniffing.mood, sniffing.sniffed, carrotLeft(sniffing)]).toEqual(["refuse", true, 0]);
    // first its nose is to the hero (the hero is to the south of it), lifted to the carrot; then it is turned away, eyes shut, tail up
    const nose = run(sniffing, SNIFF_TIME - 0.1).pet;
    expect(Math.cos(nose.heading - Math.PI)).toBeGreaterThan(0.95);
    expect(poseOf(nose, 0, false).nod).toBeLessThan(-0.15);
    const away = run(sniffing, REFUSE_TIME - 0.3);
    expect(Math.cos(away.pet.heading - Math.PI)).toBeLessThan(0);
    const proud = poseOf(away.pet, 0, false);
    expect([proud.eyesShut, proud.tail > 0.8]).toEqual([true, true]);
    expect(away.heard).toEqual([]);
    const done = run(sniffing, REFUSE_TIME + 0.1).pet;
    expect([done.mood, done.sniffed, offered(done, "carrot")]).toEqual(["roam", true, "stroke"]);
    expect(feed(done, "carrot").mood).toBe("petted");
  });

  it("with less motion nothing hops: the rabbit sits and the carrot grows shorter, one heart rises, and the cat is turned away at once", () => {
    const fed = feed(animal("bunny"), "carrot");
    for (const t of [0.2, 1, 1.7, 2.6, 3.5]) {
      const pose = poseOf(run(fed, t, true).pet, t, true);
      expect([pose.lift, pose.pitch, pose.squash, pose.nod, pose.nose], `t ${t}`).toEqual([0, 0, 1, 0, 0]);
    }
    expect(carrotLeft(run(fed, BITE_AT[0] + 0.05, true).pet)).toBe(CARROT_PIECES - 1);
    const all = run(fed, EAT_TIME + 0.1, true);
    expect(all.heard.filter((h) => h === "heart").length).toBe(1);
    expect(all.pet.mood).toBe("roam");
    const cat = run(feed(animal("cat"), "carrot"), SNIFF_TIME + FRAME * 2, true).pet;
    const pose = poseOf(cat, 0, true);
    expect([pose.eyesShut, pose.tail, pose.nod, pose.sway]).toEqual([true, 1, 0, 0]);
    expect(Math.cos(cat.heading - Math.PI)).toBeLessThan(0);
  });

  it("is roasted by the dragon with a small flame, flies into its mouth and is eaten; a stroked dragon breathes out and hearts rise", () => {
    const play = (kind: Treat["kind"], still: boolean): { heard: TreatSound[]; lasted: number } => {
      let treat: Treat | null = beginTreat(kind);
      const heard: TreatSound[] = [];
      let lasted = 0;
      while (treat) {
        const next = stepTreat(treat, FRAME, still);
        heard.push(...next.heard);
        treat = next.treat;
        lasted += FRAME;
      }
      return { heard, lasted };
    };
    expect(play("pet", false).heard).toEqual(["purr", "puff", "heart", "heart", "heart"]);
    expect(play("pet", false).lasted).toBeCloseTo(PET.end, 1);
    expect(play("feed", false).heard).toEqual(["purr", "roast", "gulp", "puff", "heart", "heart", "heart"]);
    expect(play("feed", true).heard).toEqual(["purr", "roast", "gulp", "puff", "heart"]);
    const at = (t: number, still = false) => treatLook({ kind: "feed", t }, still);
    expect(at(0.2)).toMatchObject({ inHand: true, roast: 0, flame: false, fly: null });
    const roasting = at((FEED.roast + FEED.fly) / 2);
    expect([roasting.inHand, roasting.flame, roasting.fly]).toEqual([true, true, null]);
    expect(roasting.roast).toBeCloseTo(0.5, 5);
    const flying = at((FEED.fly + FEED.eaten) / 2);
    expect([flying.inHand, flying.flame, flying.roast]).toEqual([false, false, 1]);
    expect(flying.fly).toBeCloseTo(0.5, 5);
    expect(at(FEED.eaten + 0.01)).toMatchObject({ inHand: false, fly: null });
    expect(at(FEED.hearts[0] + 0.2).hearts.length).toBe(1);
    // with less motion nothing flies and no flame flickers: the carrot is brown and then it is gone
    expect(at(1, true)).toMatchObject({ inHand: true, roast: 1, flame: false, fly: null });
    expect(at(FEED.eaten + 0.01, true)).toMatchObject({ inHand: false, fly: null });
    expect(treatLook({ kind: "pet", t: PET.hearts[0] + 0.2 }, false).hearts.length).toBe(1);
  });

  it("lies on the bare strip of the kitchen's table, beside the cloth and between two chairs, within the hero's reach from the floor", () => {
    // the board of the bunch (0.96 by 0.6) is on the top of the table (7.2 by 2.7) and clear of the cloth
    const [halfLong, halfWide] = [0.48, 0.3];
    expect(Math.abs(CARROTS.x - TABLE.x) + halfLong).toBeLessThan(3.6);
    expect(CARROTS.z - TABLE.z + halfWide).toBeLessThan(1.35);
    expect(CARROTS.z - TABLE.z - halfWide).toBeGreaterThan(CLOTH_SIZE[1] / 2);
    expect(CARROTS.top).toBeCloseTo(1.25 + 0.16, 5);
    // between two chairs of the south row (each 0.9 wide), and a hero behind that row still reaches it
    const gaps = CHAIR_STEPS.map((dx) => Math.abs(TABLE.x + dx - CARROTS.x));
    expect(Math.min(...gaps)).toBeGreaterThan(0.45 + 0.3);
    const behind = Math.max(...CHAIR_ROWS.map(([dz]) => dz)) + 0.45 + 0.35;
    expect(Math.hypot(0, TABLE.z + behind - CARROTS.z)).toBeLessThan(CARROT_REACH);
  });

  it("touches neither the hand nor the face it is at: the carrot in the hand is before the front of the hand, the one at the mouth before the face and under the nose", () => {
    // the hand (hero.json): its outer side is at -0.055, and the sleeve over it (outer side at -0.065) ends at -0.27
    expect(HAND_CARROT.side + Math.max(...HAND_CARROT.thick) / 2).toBeLessThan(-0.065);
    expect(HAND_CARROT.top + HAND_CARROT.leaf[1]).toBeLessThan(-0.27);
    expect(HAND_CARROT.thick.length).toBe(CARROT_PIECES);
    // the head of a rabbit (petsView.ts): its front is at 0.2 and its bottom at -0.2; the nose is from -0.05 down to its front at 0.24
    expect(MOUTH_CARROT.from).toBeGreaterThan(0.2);
    expect(MOUTH_CARROT.under + Math.max(...MOUTH_CARROT.thick) / 2).toBeLessThan(-0.05);
    expect(MOUTH_CARROT.thick.length).toBe(CARROT_PIECES);
  });

  it("has the lines of the key in four languages, with no long dash", () => {
    for (const lang of ["ru", "en", "fr", "ko"] as const) {
      for (const id of FOOD_LINES) {
        const line = textsOf("castle/walk", lang)?.lines[id]?.trim();
        expect(line, `${lang} ${id}`).toBeTruthy();
        expect(/[–—]/.test(line ?? ""), `${lang} ${id}`).toBe(false);
      }
    }
    expect(FOOD_LINES.map((id) => textsOf("castle/walk", "ru")?.lines[id])).toEqual(["Взять морковку", "Взять рыбку", "Покормить"]);
    expect(FOOD_LINES.map((id) => textsOf("castle/walk", "en")?.lines[id])).toEqual(["Take a carrot", "Take a fish", "Feed"]);
  });
});
