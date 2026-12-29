import { describe, expect, it } from "vitest";
import { castleOf } from "./assemble";
import { ofTower } from "./plan";

describe("The round towers of the castle, for the new look", () => {
  it("are all named with their blocks and their windows", () => {
    const { plan } = castleOf();
    expect(plan.towers.map((t) => t.name).sort()).toEqual(["dragon-tower", "star-tower", "tower.bedroom", "tower.corner.0", "tower.corner.1", "tower.corner.2", "tower.corner.3", "tower.gate.0", "tower.gate.1", "tower.music"]);
    for (const t of plan.towers) {
      expect(plan.pieces.filter((p) => ofTower(t, p)).length, t.name).toBeGreaterThan(100);
      expect(t.windows.length, t.name).toBeGreaterThan(0);
    }
  });
});
