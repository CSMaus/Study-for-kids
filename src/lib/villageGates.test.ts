import { describe, expect, it } from "vitest";
import { stateAt } from "@/castle/walk/access";
import { GATE_OPEN, gateNear, leafBox, setGate } from "@/castle/walk/gates";
import { canStand, routeOver, settle, type Stand } from "@/castle/walk/grid";
import { worldPlace } from "@/castle/walk/world";
import { emptyProgress } from "@/lessons/engine";
import { walkVillage } from "./sandboxYard";
import { VILLAGE_GATES, VILLAGE_HOUSES, doorOf, gateOf, insideOf } from "./villageMap";

/** the doors of the houses round the square (the owner's word of 22.12.2026: one press of F opens the door, another shuts it, like in Minecraft): a shut door stops the walker, an open one does not */

const picture = walkVillage(emptyProgress(), false, false);
const inside = (house: (typeof VILLAGE_HOUSES)[number]) => {
  const r = insideOf(house);
  return (x: number, z: number) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
};

describe("The doors of the houses", () => {
  it("stand in the doorway when shut, and lie inside the room along the jamb when open", () => {
    for (const house of VILLAGE_HOUSES) {
      const gate = gateOf(house);
      const door = doorOf(house);
      const shut = leafBox(gate, 0);
      // the shut leaf stands across the cell of the doorway: its middle is in that cell, and it is as wide as the doorway
      const middle = [(shut.min[0] + shut.max[0]) / 2, (shut.min[2] + shut.max[2]) / 2];
      expect(Math.abs(middle[0] - door.x) <= 0.5 && Math.abs(middle[1] - door.z) <= 0.5, house.id).toBe(true);
      expect(Math.max(shut.max[0] - shut.min[0], shut.max[2] - shut.min[2]), house.id).toBeGreaterThan(0.9);
      const open = leafBox(gate, GATE_OPEN);
      const far = [open.min[0] + open.max[0], open.min[2] + open.max[2]].map((v) => v / 2) as [number, number];
      expect(inside(house)(far[0], far[1]), house.id).toBe(true);
    }
  });

  it("shut, stop the way into the house; opened by the key, let it through; shut again, stop it again", () => {
    const place = worldPlace({ picture, state: stateAt(0, [], false), gates: VILLAGE_GATES });
    const from = place.spawns.village;
    for (const house of VILLAGE_HOUSES) {
      const middle = settle(place.cells, house.at[0], house.at[1], 0, 1.5) as Stand;
      expect(middle, house.id).not.toBeNull();
      expect(routeOver(place.cells, from, middle), `${house.id} shut`).toBeNull();
      const gate = place.gates?.find((g) => g.gate.id === `door.${house.id}`);
      expect(gate, house.id).toBeDefined();
      // the hero at the door outside finds this door within reach of the key
      const door = doorOf(house);
      expect(gateNear(place.gates, door.x + door.out[0] * 1.2, door.z + door.out[1] * 1.2, 0)?.gate.id).toBe(gate!.gate.id);
      expect(setGate(place.cells, gate!, true)).toBe(true);
      expect(routeOver(place.cells, from, middle), `${house.id} open`).not.toBeNull();
      expect(setGate(place.cells, gate!, false)).toBe(true);
      expect(routeOver(place.cells, from, middle), `${house.id} shut again`).toBeNull();
    }
  });

  it("is not shut on a walker who stands in the doorway", () => {
    const place = worldPlace({ picture, state: stateAt(0, [], false), gates: VILLAGE_GATES, open: new Set(VILLAGE_GATES.map((g) => g.id)) });
    for (const house of VILLAGE_HOUSES) {
      const gate = place.gates!.find((g) => g.gate.id === `door.${house.id}`)!;
      // the walker stands where the shut leaf would be
      const walker = { x: gate.at[0], z: gate.at[2] };
      expect(canStand(place.cells, walker.x, walker.z, 0), house.id).toBe(true);
      expect(setGate(place.cells, gate, false, walker), house.id).toBe(false);
      expect(gate.open).toBe(true);
      expect(canStand(place.cells, walker.x, walker.z, 0), house.id).toBe(true);
    }
  });
});
