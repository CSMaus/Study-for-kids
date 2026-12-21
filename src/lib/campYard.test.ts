import { describe, expect, it } from "vitest";
import { emptyProgress } from "@/lessons/engine";
import { ANNEX_IDS } from "@/castle/ids";
import { CAMP_YARD } from "@/castle/outer/site/data";
import { bridgesOf } from "@/castle/outer/site/river";
import { stateAt } from "@/castle/walk/access";
import { routeOver, settle, type Stand } from "@/castle/walk/grid";
import { worldPlace } from "@/castle/walk/world";
import { walkVillage } from "./sandboxYard";

describe("The training camp in the walk", () => {
  it("is reached from the village over the camp bridge and through the gate of its fence into its yard", () => {
    const bridges = bridgesOf();
    const camp = bridges.find((b) => b.name === "camp");
    expect(camp).toBeDefined();
    const d = (camp as (typeof bridges)[number]).deck;
    // the village as the walk draws it, with the camp's fence and gate in it
    const place = worldPlace({ picture: walkVillage(emptyProgress(), false), state: stateAt(20, ANNEX_IDS, true) });
    const from = settle(place.cells, (d.x0 + d.x1) / 2, d.z1 + 1, 0, 1) as Stand;
    const inside = settle(place.cells, (d.x0 + d.x1) / 2, CAMP_YARD.z[1] - 1, 0, 2) as Stand;
    expect(from, "south end").not.toBeNull();
    expect(inside, "yard").not.toBeNull();
    // the way keeps to the camp bridge and to the gap of the gate
    const off = (x: number, z: number): boolean => bridges.some((o) => o !== camp && x > o.deck.x0 - 1 && x < o.deck.x1 + 1 && z > o.deck.z0 - 1 && z < o.deck.z1 + 1);
    const way = routeOver(place.cells, from, inside, off);
    expect(way).not.toBeNull();
    const onDeck = (x: number, z: number): boolean => x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1;
    expect((way as Stand[]).some((s) => onDeck(s.x, s.z))).toBe(true);
  });
});
