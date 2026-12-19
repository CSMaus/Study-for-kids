import { describe, expect, it } from "vitest";
import { ANNEX_IDS, CHEST_ROOMS, DOOR_IDS, LINKS, PICTURE_IDS, ROOM_IDS, ROOM_STAGE, STAGE_IDS } from "./ids";
import { CASTLE_AT, CASTLE_HALF, GATE_OFFSET_Z, SITE_MARGIN, WOOD_Z, toWorld } from "./outer/place";
import { ROOM_DATA } from "./rooms/registry";

/** the names the pack fixes once for every task (docs/story-pack-k2-cas/): nine rooms, twenty stages, three annexes, nine doors */

const unique = (list: readonly string[]) => new Set(list).size === list.length;

describe("The names of the castle", () => {
  it("are nine rooms, twenty stages in the order of the pack, three annexes and nine doors, each name once", () => {
    expect(ROOM_IDS).toHaveLength(9);
    expect(STAGE_IDS).toHaveLength(20);
    expect(ANNEX_IDS).toEqual(["gardens", "greenhouse", "tower"]);
    expect(DOOR_IDS).toHaveLength(9);
    for (const list of [ROOM_IDS, STAGE_IDS, ANNEX_IDS, DOOR_IDS, PICTURE_IDS]) expect(unique(list)).toBe(true);
    expect(STAGE_IDS[0]).toBe("moat");
    expect(STAGE_IDS[STAGE_IDS.length - 1]).toBe("dragon");
    expect(STAGE_IDS.indexOf("hall-roof")).toBe(7);
    expect(STAGE_IDS.indexOf("dragon-top")).toBe(15);
  });

  it("have no name that begins as a utility class of the look rules would", () => {
    for (const name of [...ROOM_IDS, ...STAGE_IDS, ...ANNEX_IDS, ...DOOR_IDS, ...PICTURE_IDS]) expect(name).not.toMatch(/^(text|border|ring|fill|stroke|font|shadow|bg|blur|outline|opacity|rounded)-/);
  });

  it("link the doors as the scheme of 20-ROOMS.md does: the sealed ones lead to the kitchen, the library, the greenhouse and the tower, each with its picture", () => {
    expect(Object.keys(LINKS).sort()).toEqual([...DOOR_IDS].sort());
    const sealed = DOOR_IDS.filter((d) => LINKS[d].sealed);
    expect(sealed.map((d) => LINKS[d].to).sort()).toEqual(["greenhouse", "kitchen", "library", "tower"]);
    for (const d of DOOR_IDS) expect(Boolean(LINKS[d].picture), d).toBe(LINKS[d].sealed);
    expect(LINKS.entry).toMatchObject({ from: "outside", to: "vestibule" });
    expect(LINKS["gallery-west"]).toMatchObject({ from: "vestibule", to: "bedroom" });
    expect(LINKS["gallery-east"]).toMatchObject({ from: "vestibule", to: "music" });
    // the doors of the annexes are opened by the annexes, the other sealed ones by their own series
    expect(LINKS["hall-west"].annex).toBe("greenhouse");
    expect(LINKS["hall-east"].annex).toBe("tower");
  });

  it("name for each room the stage after which it can be entered, and seven rooms with a chest", () => {
    expect(Object.keys(ROOM_STAGE).sort()).toEqual([...ROOM_IDS].sort());
    for (const stage of Object.values(ROOM_STAGE)) expect(STAGE_IDS).toContain(stage);
    expect(CHEST_ROOMS).toHaveLength(7);
    expect(CHEST_ROOMS).not.toContain("vestibule");
    expect(CHEST_ROOMS).not.toContain("nest");
  });

  it("agree with the doors the rooms have: a door of a room leads where its link says, from the room that has it", () => {
    for (const data of Object.values(ROOM_DATA)) {
      if (!data) continue;
      for (const door of data.doors) {
        const link = LINKS[door.id];
        expect(door.sealed, `${data.id} ${door.id}`).toBe(link.sealed);
        expect([link.from, link.to], `${data.id} ${door.id}`).toContain(data.id);
        expect(door.to, `${data.id} ${door.id}`).toBe(link.from === data.id ? link.to : link.from);
      }
    }
  });
});

describe("The place of the castle", () => {
  it("is north of the village, with the gate to the south at z = -42, and moves the prototype's points by one constant", () => {
    expect(CASTLE_AT).toEqual({ x: -14, z: -54 });
    expect(toWorld(0, GATE_OFFSET_Z)).toEqual([-14, -42]);
    expect(toWorld(-CASTLE_HALF.x, -CASTLE_HALF.z)).toEqual([-43, -76]);
  });

  it("keeps eight blocks round the castle, inside the strip between the village and the mountains", () => {
    const north = CASTLE_AT.z - CASTLE_HALF.z - SITE_MARGIN;
    const south = CASTLE_AT.z + CASTLE_HALF.z + SITE_MARGIN;
    expect(north).toBe(-84);
    expect(south).toBe(-24);
    // the little wood lies on the village side of the site, z from -12 to -24
    expect(WOOD_Z.to).toBe(south);
    expect(WOOD_Z.from).toBeGreaterThan(WOOD_Z.to);
  });
});
