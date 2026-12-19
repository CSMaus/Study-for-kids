import { describe, expect, it } from "vitest";
import type { RoomId } from "../ids";
import { Library } from "../kit/library";
import { realizeRoom } from "../kit/realize";
import { loadRoom } from "../rooms/registry";
import type { Wall } from "../types";
import { createSurround } from "./surround";

/**
 * the three places that showed the stub's picture and now show the castle's deep view when the room is made for the walk: the glass walls of the greenhouse (the west wall to the west, the north and
 * south walls to their sides), the doorway of the vestibule's entrance (to the south, the court and the gate), and the round view from the nest (all four sides, the court, the wood and the village
 * far below). the views are the ones the windows of the other rooms use (one backdrop for a room and a side), and the room is no more than 260 draws.
 */

async function sidesOf(id: RoomId): Promise<{ sides: string[]; draws: number }> {
  const lib = new Library();
  const surround = createSurround(lib);
  const room = realizeRoom(await loadRoom(id), lib, surround.outlook);
  const sides = surround
    .views()
    .filter((v) => v.room === id)
    .map((v) => v.dir as Wall)
    .sort();
  const draws = room.draws();
  room.dispose();
  surround.dispose();
  lib.dispose();
  return { sides, draws };
}

describe("The view of the places that had the stub's picture", () => {
  it("is, in the greenhouse, to the north, the south and the west, one for each glass wall", async () => {
    const { sides, draws } = await sidesOf("greenhouse");
    expect(sides).toEqual(["n", "s", "w"]);
    expect(draws).toBeLessThanOrEqual(260);
  });

  it("is, in the vestibule's entrance, to the south, with the windows by it, which look south as well", async () => {
    const { sides, draws } = await sidesOf("vestibule");
    expect(sides).toEqual(["s"]);
    expect(draws).toBeLessThanOrEqual(260);
  });

  it("is, from the nest, to all four sides of the world", async () => {
    const { sides, draws } = await sidesOf("nest");
    expect(sides).toEqual(["e", "n", "s", "w"]);
    expect(draws).toBeLessThanOrEqual(200);
  });
});
