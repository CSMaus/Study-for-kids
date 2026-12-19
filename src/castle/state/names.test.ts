import { describe, expect, it } from "vitest";
import { ANNEX_IDS, CHEST_ROOMS, DOOR_IDS, ROOM_IDS, STAGE_IDS } from "../ids";
import { CASTLE_VERSION, DRAGON_PLACES } from "./shape";

/**
 * the rule of the record: any change of the lists of names that the record is made of raises the version of the record (docs/KIDS-SAVE.md, section 8). a record is read against the lists of its
 * own app and an id that the app does not know is dropped, so an app that has one more name, and writes the record, would write the others' names off the record of an app that had them; a
 * later version is kept as it is and never written over, which is how an older app does not undo it. this test holds the lists of each version as they were when it was made: it is red when a list
 * is changed and the version is not raised, and it asks for the lists of a new version when the version is raised.
 */

type Names = {
  readonly stages: readonly string[];
  readonly annexes: readonly string[];
  readonly doors: readonly string[];
  readonly chestRooms: readonly string[];
  readonly rooms: readonly string[];
  readonly dragon: readonly string[];
};

/** the lists of names of each version of the record, written out; a new version adds its own entry and never changes an earlier one */
const BY_VERSION: Record<number, Names> = {
  1: {
    stages: ["moat", "wall-front", "walls", "towers-front", "towers-back", "gate-towers", "hall-walls", "hall-roof", "vestibule", "tower-bedroom", "tower-music", "passages", "kitchen", "library", "dragon-shaft", "dragon-top", "yard", "gates", "lights", "dragon"],
    annexes: ["gardens", "greenhouse", "tower"],
    doors: ["entry", "portal", "gallery-west", "gallery-east", "niche-west", "niche-east", "hall-west", "hall-east", "gallery-nest"],
    chestRooms: ["throne", "bedroom", "music", "library", "kitchen", "greenhouse", "tower"],
    rooms: ["throne", "bedroom", "vestibule", "music", "library", "kitchen", "greenhouse", "tower", "nest"],
    dragon: ["away", "nest", "meadow"],
  },
};

const NOW: Names = { stages: STAGE_IDS, annexes: ANNEX_IDS, doors: DOOR_IDS, chestRooms: CHEST_ROOMS, rooms: ROOM_IDS, dragon: DRAGON_PLACES };

describe("The lists of names of the record of the castle", () => {
  it("are those that the version of the record stands for: a list that is changed with the version not raised makes this red", () => {
    const written = BY_VERSION[CASTLE_VERSION];
    expect(written, `no lists of names written for the version ${CASTLE_VERSION} of the record: write them in BY_VERSION`).toBeDefined();
    expect(NOW.stages).toEqual(written.stages);
    expect(NOW.annexes).toEqual(written.annexes);
    expect(NOW.doors).toEqual(written.doors);
    expect(NOW.chestRooms).toEqual(written.chestRooms);
    expect(NOW.rooms).toEqual(written.rooms);
    expect(NOW.dragon).toEqual(written.dragon);
  });

  it("have a written entry for every version up to the one of the record, and none above it", () => {
    expect(Object.keys(BY_VERSION).map(Number)).toEqual(Array.from({ length: CASTLE_VERSION }, (_, i) => i + 1));
  });
});
