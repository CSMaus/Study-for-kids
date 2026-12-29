import { describe, expect, it } from "vitest";
import { lineText } from "@/explain/texts";
import { makeRng } from "@/world/rng";
import { QUIET_TIME, REMEMBERED, TALK_TIME, VILLAGERS, VILLAGER_LINES, pickLine, spawnVillagers, stepVillager, type Villager } from "./villagers";

const FRAME = 1 / 60;
const open = () => true;

describe("The villagers", () => {
  const one = (): Villager => ({ ...spawnVillagers(VILLAGERS, makeRng(1), open)[0], x: 0, z: 0, tx: 0, tz: 0, home: { x: 0, z: 0 } });

  it("walk about and never step on ground that is not free", () => {
    const rng = makeRng(2);
    const free = (x: number) => x < 1;
    let v = one();
    let far = 0;
    for (let n = 0; n < 60 * 120; n++) {
      v = stepVillager(v, FRAME, null, 0, rng, free);
      expect(v.x).toBeLessThan(1);
      far = Math.max(far, Math.hypot(v.x, v.z));
    }
    expect(far).toBeGreaterThan(1);
    expect(v.line).toBeNull();
  });

  it("stop, turn to the child who comes near and say one line long enough to be read, then are quiet a while", () => {
    const rng = makeRng(3);
    const hero = { x: 2, z: 0 };
    let v = stepVillager(one(), FRAME, hero, 0, rng, open);
    expect(v.line).not.toBeNull();
    const line = v.line;
    for (let t = 0; t < TALK_TIME - 0.1; t += FRAME) v = stepVillager(v, FRAME, hero, 0, rng, open);
    expect(v.line).toBe(line);
    expect(v.moving).toBe(false);
    expect(Math.sin(v.heading)).toBeCloseTo(1, 2);
    for (let t = 0; t < 1; t += FRAME) v = stepVillager(v, FRAME, hero, 0, rng, open);
    expect(v.line).toBeNull();
    for (let t = 0; t < QUIET_TIME - 2; t += FRAME) v = stepVillager(v, FRAME, { x: v.x + 1, z: v.z }, 0, rng, open);
    expect(v.line).toBeNull();
  });

  it("do not speak two at a time", () => {
    expect(stepVillager(one(), FRAME, { x: 1, z: 0 }, 0, makeRng(4), open, true).line).toBeNull();
  });

  it("say what fits the hour, and not the same line twice running", () => {
    const rng = makeRng(5);
    const night = new Set(VILLAGER_LINES.filter((l) => l.when === "night").map((l) => l.id));
    for (let n = 0; n < 200; n++) {
      expect(night.has(pickLine(one(), 0, rng))).toBe(false);
      expect(pickLine({ ...one(), said: "talk.cats" }, 1, rng)).not.toBe("talk.cats");
    }
  });

  it("do not say after one another what was said lately, and always have a line left", () => {
    const rng = makeRng(6);
    for (const night of [0, 1]) {
      let spoken: string[] = [];
      for (let n = 0; n < 100; n++) {
        const line = pickLine({ ...one(), said: spoken[0] ?? null }, night, rng, spoken);
        expect(spoken).not.toContain(line);
        spoken = [...spoken, line].slice(-REMEMBERED);
      }
    }
  });

  it("have every line in the words of the walk", () => {
    for (const { id } of VILLAGER_LINES) expect(lineText("castle/walk", `walk.${id}`)).not.toBe(`walk.${id}`);
  });
});
