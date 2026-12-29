import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { BUNNY_COATS, CAT_COATS } from "@/world/pets";
import { TY } from "../outer/castle/data";
import { CLOSE_TIME, PET_LINE, PET_SPOTS, closeUp } from "./pets";

/** the cats and rabbits of the walk that are stroked: how many live where, their coats, and the line of the key in four languages */

describe("The animals of the walk that are stroked", () => {
  it("are thirteen rabbits and cats of the village with two rabbits of the river, and two cats of the court", () => {
    const ground = PET_SPOTS.filter((s) => s.floor === 0);
    const village = ground.filter((s) => s.zone.z0 > -12);
    const river = ground.filter((s) => s.zone.z0 <= -12);
    const court = PET_SPOTS.filter((s) => s.floor === TY);
    expect(village.filter((s) => s.kind === "bunny").length).toBeGreaterThanOrEqual(8);
    expect(village.filter((s) => s.kind === "cat").length).toBeGreaterThanOrEqual(5);
    expect(river.map((s) => s.kind)).toEqual(["bunny", "bunny"]);
    expect(court.map((s) => s.kind)).toEqual(["cat", "cat"]);
    expect(village.length + river.length + court.length).toBe(PET_SPOTS.length);
  });

  it("wear every coat: five of the cats, four of the rabbits", () => {
    const coats = (kind: string) => new Set(PET_SPOTS.filter((s) => s.kind === kind && s.floor === 0).map((s) => s.coat));
    expect([...coats("cat")].sort()).toEqual([...CAT_COATS].sort());
    expect([...coats("bunny")].sort()).toEqual([...BUNNY_COATS].sort());
  });

  it("are looked at from the side while they are stroked: from the side nearer the camera, from the other when that one is taken, from behind and nearer when both are", () => {
    const hero = { x: 0, z: 0 };
    const pet = { x: 0, z: 1.3 };
    // the hero looks north-east: the camera is behind it, to the south-west, so the west side is the nearer
    const yaw = Math.PI / 4;
    const west = closeUp(hero, pet, 0.5, yaw, () => true);
    expect(west.position[0]).toBeLessThan(-2);
    expect(west.position[2]).toBeCloseTo(west.target[2], 5);
    expect(Math.hypot(west.position[0] - west.target[0], west.position[2] - west.target[2])).toBeLessThanOrEqual(3.4);
    // the point looked at is between the two, nearer the animal
    expect(west.target[2]).toBeGreaterThan(0.65);
    const east = closeUp(hero, pet, 0.5, yaw, (x) => x > -1);
    expect(east.position[0]).toBeGreaterThan(2);
    const behind = closeUp(hero, pet, 0.5, yaw, (x) => Math.abs(x) < 1);
    expect(behind.position[2]).toBeLessThan(0);
    expect([behind.target[0], behind.target[2]]).toEqual([pet.x, pet.z]);
    expect(CLOSE_TIME).toBe(0.8);
  });

  it("have the line of the key in four languages, the same for a cat and a rabbit, with no long dash", () => {
    for (const lang of ["ru", "en", "fr", "ko"] as const) {
      const line = textsOf("castle/walk", lang)?.lines[PET_LINE]?.trim();
      expect(line, lang).toBeTruthy();
      expect(/[–—]/.test(line ?? ""), lang).toBe(false);
    }
    expect(textsOf("castle/walk", "ru")?.lines[PET_LINE]).toBe("Погладить");
    expect(textsOf("castle/walk", "en")?.lines[PET_LINE]).toBe("Pet");
  });
});
