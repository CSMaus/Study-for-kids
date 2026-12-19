import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { textsOf } from "@/explain/texts";
import { LINKS } from "../../ids";
import { recordRoom, solidsOf } from "../../kit/builder";
import { Library } from "../../kit/library";
import { skyOutlook } from "../../kit/outlook";
import { realizeRoom } from "../../kit/realize";
import type { Item, Live } from "../../types";
import { ENTERING } from "./allowed";
import { CAULDRON, SOUP } from "./layout";
import { room } from "./index";
import { MAT } from "./pictures";

const data = room.data;
const items = (): Item[] => recordRoom(room).items;

describe("The kitchen", () => {
  it("is a room of 24 by 18 with walls 10 high, and has one door in the east wall that leads to the vestibule and is sealed at first", () => {
    expect(data.grid).toEqual({ w: 24, h: 18, wallHeight: 10 });
    expect(data.doors).toHaveLength(1);
    const [door] = data.doors;
    expect(door).toMatchObject({ id: "niche-west", to: "vestibule", wall: "e", sealed: true });
    expect(LINKS[door.id]).toMatchObject({ from: "vestibule", to: "kitchen" });
    // the kitchen is not opened from the throne room
    expect(data.doors.some((d) => d.to === "throne")).toBe(false);
  });

  it("has a seat for each of the six chairs and the bench, and the chest with its lock to the room", () => {
    expect(data.seats.map((s) => s.id).sort()).toEqual(["bench", "chair-north-0", "chair-north-1", "chair-north-2", "chair-south-0", "chair-south-1", "chair-south-2"]);
    expect(data.chests[0]).toMatchObject({ turn: 1 });
  });

  it("has a white hood with a thin copper edge, and not a copper one", () => {
    const hood = items().filter((i) => i.kind === "box" && i.part === "hood");
    expect(hood.some((i) => i.kind === "box" && i.mat === MAT.hood)).toBe(true);
    expect(hood.some((i) => i.kind === "box" && i.mat === MAT.copper && i.size[1] <= 0.06)).toBe(true);
    for (const i of hood) if (i.kind === "box" && i.mat !== MAT.hood) expect(i.mat, "only the edge is copper").toBe(MAT.copper);
    expect(MAT.hood.texture?.id).toBe("kitchen.hood");
  });

  it("keeps the soup off the plane of the rim of the cauldron, and the two logs of the fire apart", () => {
    expect(Math.abs(SOUP.y + SOUP.h - (CAULDRON.y + CAULDRON.h))).toBeGreaterThan(0.01);
    expect(Math.abs(SOUP.y - (CAULDRON.y + CAULDRON.h))).toBeGreaterThan(0);
    const logs = solidsOf(items()).filter((s) => s.part === "logs" && s.body.shape === "box");
    expect(logs).toHaveLength(2);
    const [a, b] = logs.map((s) => (s.body.shape === "box" ? s.body : null));
    const apart = [0, 1, 2].some((k) => (a?.max[k] ?? 0) <= (b?.min[k] ?? 0) || (b?.max[k] ?? 0) <= (a?.min[k] ?? 0));
    expect(apart).toBe(true);
  });

  it("lays the cloth of the table 0.01 or more over its top", () => {
    const top = solidsOf(items()).find((s) => s.part === "table" && s.body.shape === "box" && s.body.max[1] > 1.4 && s.body.max[1] < 1.5);
    const cloth = items().find((i) => i.kind === "custom" && i.part === "cloth");
    const flat = cloth?.kind === "custom" ? cloth.flats[0] : undefined;
    expect(top && top.body.shape === "box" && flat && flat.shape === "rect" ? flat.at - top.body.max[1] : 0).toBeGreaterThanOrEqual(0.01);
  });

  it("lights the jars of honey and jam by themselves, and has the glowing pie with the finds", () => {
    expect(MAT.honey.kind).toBe("glow");
    expect(MAT.jam.kind).toBe("glow");
    const parts = (layer: string) => new Set(items().filter((i) => i.layer === layer).map((i) => i.part));
    expect(parts("finds").has("scales")).toBe(true);
    expect(parts("finds").has("pie")).toBe(true);
    expect(parts("set").has("chandelier")).toBe(true);
  });

  it("breathes the fire slowly while the clock runs, and holds its quiet height while it stands", () => {
    const fire = items().find((i) => i.kind === "custom" && i.part === "fire");
    expect(fire?.kind).toBe("custom");
    const made = fire?.kind === "custom" ? (fire.make(THREE) as Live) : null;
    expect(made?.frame).toBeDefined();
    const mesh = made?.object.children[0] as THREE.Mesh;
    expect(made?.frame?.({ time: 3, dt: 0.016, still: false, night: 0 })).toBe(true);
    expect(mesh.scale.y).not.toBe(1);
    expect(Math.abs(mesh.scale.y - 1)).toBeLessThan(0.1);
    expect(made?.frame?.({ time: 4, dt: 0.016, still: true, night: 0 })).toBe(false);
    expect(mesh.scale.y).toBe(1);
    made?.release?.();
  });

  it("names, for the pairs it lets enter one another, things the room has", () => {
    const parts = new Set(items().map((i) => i.part));
    for (const pair of ENTERING) for (const part of pair.split("|")) expect(parts.has(part), pair).toBe(true);
  });

  it("has its words in the approved files, in the four languages, the Russian ones as the pack gives them", () => {
    const ids = [data.name, data.set ?? "", data.third, "view.main", "view.door", "view.top"];
    for (const lang of ["ru", "en", "fr", "ko"]) {
      const lines = textsOf("castle/kitchen", lang)?.lines ?? {};
      for (const id of ids) expect(lines[id]?.trim(), `${lang} ${id}`).toBeTruthy();
      expect(Object.keys(lines).sort(), lang).toEqual([...ids].sort());
    }
    expect(textsOf("castle/kitchen", "ru")?.lines).toEqual({ "room.kitchen": "Кухня", "set.kitchen": "Трапезная", "view.main": "Общий", "view.door": "От входа", "view.top": "Сверху", "view.kitchen": "У печи" });
  });

  it("asks the screen for no more than the budget of a room with every layer shown", () => {
    const lib = new Library();
    const scene = realizeRoom(room, lib, skyOutlook(lib));
    expect(scene.draws()).toBeLessThanOrEqual(200);
    scene.dispose();
    lib.dispose();
  });
});
