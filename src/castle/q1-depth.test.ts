import { describe, expect, it } from "vitest";
import { DEPTH_BITS, MIN_GAP } from "@/world/cameras";
import { ROOM_DATA, builtRooms } from "./rooms/registry";
import { NEAR as WALK_NEAR } from "./walk/tuning";

/**
 * the step of the depth buffer (docs/story-pack-k2-cas/90-ACCEPTANCE.md, section 5, point 5; the same law as the world's `depthStep`, with the near plane of the castle's cameras): in each room,
 * at the farthest thing a camera in the room can see (the corner of the room across, at the height of the wall), the step is less than half of the least gap the room's tests allow
 * between two faces (0.01, `SAME_PLANE` of `kit/faces.ts`). the near plane of the walk is `walk/tuning.ts`; that of the fly-round of a room is 0.2 (`kit/roomStage.ts`, not exported, written here).
 */
const FLY_NEAR = 0.2;
const step = (distance: number, near: number): number => (distance * distance) / (near * 2 ** DEPTH_BITS);

const dataOf = (id: string) => {
  const data = ROOM_DATA[id as keyof typeof ROOM_DATA];
  if (!data) throw new Error(`no room ${id}`);
  return data;
};

describe("The depth buffer of the castle's rooms", () => {
  it.each(builtRooms().map(String))("tells apart faces at the farthest thing of the room, for the walk's camera, for %s", (id) => {
    const { w, h, wallHeight } = dataOf(id).grid;
    const across = Math.hypot(w, h, wallHeight);
    expect(step(across, WALK_NEAR), `${id}: ${across.toFixed(1)} blocks`).toBeLessThan(MIN_GAP / 2);
  });

  it.each(builtRooms().map(String))("tells apart faces at the farthest corner of the room from each camera of the room's own views of the fly-round, for %s", (id) => {
    const data = dataOf(id);
    const { w, h, wallHeight } = data.grid;
    for (const [name, view] of Object.entries(data.views)) {
      const [x, y, z] = view.position;
      let far = 0;
      for (const cx of [-w / 2, w / 2]) for (const cz of [-h / 2, h / 2]) for (const cy of [0, wallHeight]) far = Math.max(far, Math.hypot(cx - x, cy - y, cz - z));
      expect(step(far, FLY_NEAR), `${id} ${name}: ${far.toFixed(1)} blocks`).toBeLessThan(MIN_GAP / 2);
    }
  });

  it("names how far from the walk's camera faces 0.01 apart are told apart: the number the report of the sheets gives for the walk outside", () => {
    const most = Math.sqrt((MIN_GAP / 2) * WALK_NEAR * 2 ** DEPTH_BITS);
    expect(most).toBeGreaterThan(60);
  });
});
