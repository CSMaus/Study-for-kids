import { describe, expect, it } from "vitest";
import { builtRooms, loadRoom } from "../rooms/registry";
import { recordRoom } from "./builder";
import { foliage, plantBoxes } from "./foliage";

/** how far a tip of a leaf or a petal may stand out of the box it is made for (blocks) */
const TIP = 0.24;
/** the most triangles all the pots of one room may have */
const MOST = 14_000;

describe("The leaves and flowers of the pots in the new look", () => {
  it("are found in the rooms that have pots, by the names of the things, and stay by their boxes", async () => {
    const found: string[] = [];
    for (const id of builtRooms()) {
      const module = await loadRoom(id);
      const { leaves, blooms } = plantBoxes(recordRoom(module).items);
      if (!leaves.length) continue;
      found.push(id);
      const g = foliage(leaves, blooms);
      const at = g.getAttribute("position");
      expect(at.count / 3, id).toBeLessThan(MOST);
      for (let i = 0; i < at.count; i++) {
        const p = [at.getX(i), at.getY(i), at.getZ(i)];
        const near = leaves.some((b) => Math.abs(p[0] - b.at[0]) <= b.size[0] / 2 + TIP && Math.abs(p[2] - b.at[2]) <= b.size[2] / 2 + TIP && p[1] >= b.at[1] - TIP && p[1] <= b.at[1] + b.size[1] + TIP);
        if (!near) expect.fail(`${id}: a leaf is far from every box: ${p.map((v) => v.toFixed(2)).join(" ")}`);
      }
      g.dispose();
    }
    expect(found).toEqual(expect.arrayContaining(["kitchen", "vestibule", "throne", "music", "bedroom"]));
  });
});
