import { describe, expect, it } from "vitest";
import { ANNEX_IDS } from "../ids";
import { CASTLE_AT } from "../outer/place";
import { stateAt } from "./access";
import { worldPlace } from "./world";

/** where one comes out of the vestibule's door: on the ground in front of it, not in the gate or in the wall (the castle's blocks: the door is at z 5.5, the gate at z 12) */
describe("The place where one comes out of the vestibule's door", () => {
  it.each([9, 12, 16])("is in front of the door on the court with %i stages built", (stages) => {
    const place = worldPlace({ picture: [], state: stateAt(stages, ANNEX_IDS, true) });
    const s = place.spawns.entry;
    const z = s.z - CASTLE_AT.z;
    expect({ x: Math.abs(s.x - CASTLE_AT.x) < 4, z: z > 6 && z < 10, floor: s.floor >= 2 }).toEqual({ x: true, z: true, floor: true });
  });
});
