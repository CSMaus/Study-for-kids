import { describe, expect, it } from "vitest";
import { GROUND_TOP } from "@/world/vocabulary";
import { CASTLE_AT } from "../place";
import { castleOf } from "./assemble";
import { WALL_BOXES } from "./castle";
import { TY } from "./data";

describe("the great walls the world hides things behind (world/hidden.ts)", () => {
  it("have no opening in them: every block of each box above the terrace is a whole block of the castle", () => {
    const { plan } = castleOf();
    const open: string[] = [];
    for (const [part, box] of WALL_BOXES)
      for (let x = Math.ceil(box.x[0] - CASTLE_AT.x); x < box.x[1] - CASTLE_AT.x; x++)
        for (let z = Math.ceil(box.z[0] - CASTLE_AT.z); z < box.z[1] - CASTLE_AT.z; z++)
          for (let y = TY; y < box.y[1] - GROUND_TOP; y++) if (!plan.isSolid(x, y, z)) open.push(`${part} ${x},${y},${z}`);
    expect(open).toEqual([]);
  });
});
