import { describe, expect, it } from "vitest";
import { bushShape } from "./bush";
import { CAMERA_NAMES, cameraFor, screenOf } from "./cameras";
import { CROWN_RISE, JUMP_SECONDS, catAt, catPlan, previewCats, type CatPlan } from "./cat";
import { lightAt, MOON_FROM } from "./daylight";
import { housePicture } from "./houses";
import { HOUSE_B } from "./gallery";
import { BUSH_PINK_EVERY, PLATFORM_HALF, TREE_PINK_EVERY, inZone, plants, wildflowers } from "./layout";
import { mountains, skyBodyAt, SKY_BODY_SIZE } from "./sky";
import { yardOf, type Vec3 } from "./vocabulary";
import { YARD_MARGIN, blockedBy, yardBlocked } from "./wander";

const SEEDS = 1000;
const PAGE_ASPECTS = [760 / 835, 390 / 350, 1.8, 390 / 844];

function plansFor(seed: number, withYard: boolean): { plans: CatPlan[]; set: ReturnType<typeof plants>; blocked: ReturnType<typeof blockedBy> } {
  const set = plants(seed);
  const yard = withYard ? yardOf(housePicture(HOUSE_B, true), YARD_MARGIN) : null;
  const blocked = blockedBy(set, yardBlocked(yard));
  return { plans: [0, 1].map((i) => catPlan(seed, i, set.trees, blocked)), set, blocked };
}

describe("The cats' day", () => {
  it("is a function of the time and the seed: the same pose every time it is asked for, whatever came before (W13)", () => {
    for (let seed = 0; seed < SEEDS; seed += 7) {
      const { plans } = plansFor(seed, true);
      for (const plan of plans) {
        for (const t of [0, 3.3, 17.9, 120, 999.5]) expect(catAt(plan, t, false)).toEqual(catAt(plan, t, false));
      }
      expect(plansFor(seed, true).plans).toEqual(plans);
    }
  });

  it("walks, sleeps and sits in a tree over a long time, each of them, and is always a plain pose on the ground or in the crown (W13)", () => {
    const seen = new Set<string>();
    let sleepers = 0;
    for (let seed = 0; seed < 200; seed++) {
      const { plans, set } = plansFor(seed, false);
      for (const plan of plans) {
        if (plan.legs.length === 0) continue;
        for (let t = 0; t < plan.total; t += 0.25) {
          const pose = catAt(plan, t, false);
          expect(pose).not.toBeNull();
          if (!pose) continue;
          seen.add(pose.mode);
          if (pose.mode === "sleep") sleepers++;
          expect(Number.isFinite(pose.x + pose.y + pose.z + pose.heading)).toBe(true);
          if (pose.mode === "sit") {
            const tree = set.trees.find((tr) => Math.hypot(tr.at[0] - pose.x, tr.at[1] - pose.z) < 1e-6);
            expect(tree, `${seed} sits in no tree`).toBeDefined();
            expect(pose.y).toBeCloseTo((tree?.height ?? 0) + CROWN_RISE, 6);
          } else if (pose.mode !== "jump") expect(pose.y).toBeLessThan(0.1);
        }
      }
    }
    // the five things a cat always did, and the three it does besides (washes, looks about, plays)
    expect([...seen].sort()).toEqual(["jump", "look", "play", "sit", "sleep", "stand", "walk", "wash"]);
    expect(sleepers).toBeGreaterThan(0);
    // a day is now minutes long, every place of it reached over a way looked at every twentieth of a block: the test takes its time
  }, 120_000);

  it("jumps up in an arc to the crown and down to the ground, taking a short time each way and sitting between", () => {
    for (let seed = 0; seed < 50; seed++) {
      const { plans } = plansFor(seed, false);
      for (const plan of plans) {
        const leg = plan.legs.find((l) => l.activity === "tree");
        if (!leg) continue;
        let start = 0;
        for (const l of plan.legs) {
          if (l === leg) break;
          start += l.rest + l.walk;
        }
        const at = (u: number) => catAt({ ...plan, offset: start }, u, false);
        expect(at(JUMP_SECONDS / 2)?.mode).toBe("jump");
        expect(at(JUMP_SECONDS / 2)?.y).toBeGreaterThan(1);
        expect(at(JUMP_SECONDS + leg.sit / 2)?.mode).toBe("sit");
        expect(at(leg.rest - JUMP_SECONDS / 2)?.mode).toBe("jump");
        expect(at(leg.rest + 0.001)?.y ?? 1).toBeLessThan(0.1);
      }
    }
  });

  it("never steps into the place of the lesson, a tree, a bush, or the yard of a house, on any seed (W10, W13)", () => {
    const problems: string[] = [];
    for (let seed = 0; seed < SEEDS; seed += 3) {
      const { plans, blocked } = plansFor(seed, seed % 2 === 0);
      for (const plan of plans) {
        for (let t = 0; t < Math.min(plan.total, 400); t += 0.5) {
          const pose = catAt(plan, t, false);
          if (!pose || pose.mode === "sit") continue;
          if (pose.mode === "jump" && pose.y > 0.1) continue;
          if (Math.abs(pose.x) >= PLATFORM_HALF || Math.abs(pose.z) >= PLATFORM_HALF) problems.push(`${seed} off the platform`);
          if (pose.mode === "walk" && blocked(pose.x, pose.z)) problems.push(`${seed} ${t} walks on taken ground`);
          if (pose.mode === "sleep" || pose.mode === "stand") if (inZone(pose.x, pose.z)) problems.push(`${seed} rests in the lesson`);
        }
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  }, 120_000);

  it("with less motion only stands or lies, and never jumps, walks or sits, whatever the time (A8)", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const { plans } = plansFor(seed, seed % 3 === 0);
      for (const plan of plans) {
        for (const t of [0, 1.7, 55.5, 4000]) {
          const pose = catAt(plan, t, true);
          if (plan.legs.length === 0) {
            expect(pose).toBeNull();
            continue;
          }
          expect(["stand", "sleep"]).toContain(pose?.mode);
          expect(pose?.y).toBe(0);
          expect(pose).toEqual(catAt(plan, 0, true));
        }
      }
    }
  });

  it("has the three poses of the gallery: a walk, a sleep and a seat in the crown of the tree it builds", () => {
    expect(previewCats().map((p) => p.mode)).toEqual(["walk", "sleep", "sit"]);
  });
});

describe("The plants of the new kind", () => {
  it("flower pink on every third tree and on some bushes, whatever the seed (W11)", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const { trees, bushes } = plants(seed);
      trees.forEach((t, i) => expect(t.pink, `${seed} tree ${i}`).toBe(i % TREE_PINK_EVERY === TREE_PINK_EVERY - 1));
      expect(bushes.some((b) => b.pink) || bushes.length < BUSH_PINK_EVERY).toBe(true);
      expect(bushes.some((b) => !b.pink) || bushes.length === 0).toBe(true);
    }
  });

  it("make a bush of several blocks of different sizes, shifted, with small flowers: it is no cube and no single block (W11)", () => {
    const sizes = new Set<string>();
    for (let seed = 0; seed < SEEDS; seed++) {
      const { bushes } = plants(seed);
      for (const b of bushes) {
        const shape = bushShape(b.at, b.tall);
        expect(shape.leaves.length).toBeGreaterThanOrEqual(4);
        expect(shape.dots.length).toBeGreaterThanOrEqual(4);
        const distinct = new Set(shape.leaves.map((l) => l.size.map((s) => s.toFixed(2)).join(",")));
        expect(distinct.size, `${seed}`).toBeGreaterThan(2);
        expect(new Set(shape.leaves.map((l) => `${l.at[0].toFixed(2)},${l.at[2].toFixed(2)}`)).size).toBeGreaterThan(2);
        expect(shape.leaves.some((l) => l.size.every((s) => s >= 0.95 && s <= 1.05 && Math.abs(l.size[0] - l.size[1]) < 0.05))).toBe(false);
        if (b.tall) expect(Math.max(...shape.leaves.map((l) => l.at[1])), "tall").toBeGreaterThan(1.5);
        expect(bushShape(b.at, b.tall)).toEqual(shape);
        sizes.add(distinct.size.toString());
      }
    }
    expect(sizes.size).toBeGreaterThan(0);
  });

  it("scatter rare small flowers of the three kinds on the lawn, never in the place of the lesson and never under a tree or a bush (W11)", () => {
    const kinds = new Set<number>();
    for (let seed = 0; seed < SEEDS; seed += 5) {
      const set = plants(seed);
      const wild = wildflowers(seed, set);
      expect(wild.length).toBeGreaterThan(10);
      for (const w of wild) {
        kinds.add(w.variety);
        expect(inZone(w.at[0], w.at[1]), `${seed}`).toBe(false);
        expect(Math.abs(w.at[0]) < PLATFORM_HALF && Math.abs(w.at[1]) < PLATFORM_HALF).toBe(true);
        for (const t of set.trees) expect(Math.hypot(t.at[0] - w.at[0], t.at[1] - w.at[1])).toBeGreaterThan(1.5);
      }
      expect(wildflowers(seed, set)).toEqual(wild);
    }
    expect([...kinds].sort()).toEqual([0, 1, 2]);
  });
});

describe("The sky", () => {
  it("is blue above and pale at the horizon by day, dark at night, with the sun by day and the moon by night", () => {
    expect(lightAt(0).tint).toEqual([1, 1, 1]);
    const night = lightAt(1).tint;
    expect(night.every((c) => c < 0.3)).toBe(true);
    expect(MOON_FROM).toBeGreaterThan(0);
    expect(MOON_FROM).toBeLessThan(1);
  });

  it("puts the sun and the moon where every camera sees them on a wide screen and a phone, above the horizon and clear of the hills, so the sun is seen (W4)", () => {
    const body = skyBodyAt();
    const half = SKY_BODY_SIZE / 2;
    const slabs = mountains(7);
    for (const name of CAMERA_NAMES) {
      for (const aspect of PAGE_ASPECTS) {
        const pose = cameraFor(name, aspect);
        const screen = screenOf(pose, aspect, 1);
        const centre = screen([body[0], body[1], body[2]]);
        expect(centre, `${name} ${aspect}`).not.toBeNull();
        if (!centre) continue;
        expect(centre.x / aspect, `${name} ${aspect} x`).toBeGreaterThan(0.1);
        expect(centre.x / aspect, `${name} ${aspect} x`).toBeLessThan(0.9);
        expect(centre.y, `${name} ${aspect} y`).toBeGreaterThan(0.03);
        // the ray from the camera to the sun does not pass through a step of a hill
        const ray = (t: number): Vec3 => [pose.position[0] + (body[0] - pose.position[0]) * t, pose.position[1] + (body[1] - pose.position[1]) * t, pose.position[2] + (body[2] - pose.position[2]) * t];
        for (const s of slabs) {
          for (let t = 0.02; t < 0.99; t += 0.01) {
            const p = ray(t);
            const hit = Math.abs(p[0] - s.x) < s.w / 2 && Math.abs(p[1] - s.y) < s.h / 2 && Math.abs(p[2] - s.z) < s.d / 2;
            expect(hit, `${name} ${aspect}: the hills hide the sun`).toBe(false);
          }
        }
        // the block sun is wholly in the picture too
        const edge = screen([body[0] - half, body[1] + half, body[2]]);
        expect(edge && edge.y > 0, `${name} ${aspect} top of the sun`).toBe(true);
      }
    }
  });
});

describe("The camera of the lesson", () => {
  it("fills the picture with the two frames and keeps the place of the lesson round the middle, with the sky and the hills in the top quarter (the addendum, A)", () => {
    // the pictures the page really has: the world beside its panel at 1200, over its panel at 390, and a tall phone
    for (const aspect of [760 / 835, 390 / 350, 390 / 844]) {
      const screen = screenOf(cameraFor("lesson", aspect), aspect, 1);
      const spots = [[-5.5, 0.5, -0.5], [5.5, 0.5, -0.5], [-5.5, 1.5, 1.5], [5.5, 1.5, 1.5]].map((p) => screen([p[0], p[1], p[2]]));
      expect(spots.every((s) => s !== null)).toBe(true);
      const xs = spots.map((s) => (s ? s.x / aspect : 0));
      expect(Math.max(...xs) - Math.min(...xs), `${aspect}`).toBeGreaterThanOrEqual(2 / 3);
      const middle = screen([0, 1, 1.5]);
      expect(middle?.y, `${aspect}`).toBeGreaterThan(0.35);
      expect(middle?.y, `${aspect}`).toBeLessThan(0.62);
    }
  });
});
