import * as THREE from "three";
import type { GrassGround } from "@/world/grass";
import type { Guest, Rect, Tick } from "@/world/guest";
import { createDragon, type Circle, type Dragon, type HopPlan } from "./dragon";

/**
 * the dragon as a guest of the world: it is put at a named place with a turn (the perch on the tower), flies between two named places (the perch and the meadow
 * in front of the castle), and comes back from afar by a half circle. the world draws it in its one loop and tells it the time; it takes no place of its own:
 * the meadow is a free place of `MEADOW_FREE` blocks round the landing, where no tree or flower of the world stands. the dragon is in one place of the world: when
 * it is on the meadow it is not on the perch, and when it is away it is nowhere.
 */

export type Place = { at: readonly [number, number, number]; yaw: number };
export type Where = "perch" | "meadow" | "away";

export type DragonGuestOptions = {
  perch: Place;
  meadow: Place;
  /** how large the dragon is in the world: its body is in its own units, and this is what a unit is (0.36 on the tower of the castle) */
  scale: number;
  where?: Where;
  seed?: number;
};

export type DragonGuest = Guest & {
  readonly dragon: Dragon;
  where(): Where;
  /** a flight from where it is to the other place: the perch to the meadow and the meadow to the perch; false when it is flying or away */
  fly(): boolean;
  /** for a sheet that is looked at: the flight from `from` to the other place, shown from its beginning `tau` seconds in, held there or let go on in the time of the frames */
  show(from: Where, tau: number, hold: boolean): void;
  /** from away to the perch: from afar, round a half circle of `radius` (in blocks) first, or straight in; false when it is not away */
  come(circle?: { radius: number; side: 1 | -1 }): boolean;
  /** it leaves for good: over the edge and gone */
  leave(): boolean;
  /** the point of the world it looks at (the camera) */
  watch(at: THREE.Vector3 | null): void;
  onWhere(call: (where: Where) => void): void;
};

/** the blocks round the landing on the meadow where no tree or flower stands */
export const MEADOW_FREE = 8;
/** what the dragon says of its ground to the world's grass: it lays no lawn and covers none */
const MEADOW_GRASS: GrassGround = { lawns: [], bare: [] };

const vec = (p: readonly [number, number, number]): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);

export function dragonGuest(o: DragonGuestOptions): DragonGuest {
  const dragon = createDragon({ raw: false, leaves: false, ...(o.seed !== undefined ? { seed: o.seed } : {}) });
  let at: Where = o.where ?? "perch";
  let listener: ((w: Where) => void) | null = null;
  const settle = (w: Where) => {
    at = w;
    listener?.(w);
  };
  const [mx, , mz] = o.meadow.at;
  const free: Rect = { x0: mx - MEADOW_FREE, x1: mx + MEADOW_FREE, z0: mz - MEADOW_FREE, z1: mz + MEADOW_FREE };
  const put = (p: Place) => dragon.place(vec(p.at), p.yaw, o.scale);
  if (at === "meadow") put(o.meadow);
  else put(o.perch);
  if (at === "away") dragon.set("gone");
  dragon.onState((s) => {
    // the dragon that went over the edge is away until the guest brings it back
    if (s === "gone") {
      dragon.stay(true);
      settle("away");
    }
  });

  /** the flight from where it is to the other place */
  const plan = (): HopPlan => {
    const from = at === "perch" ? o.perch : o.meadow;
    const to = at === "perch" ? o.meadow : o.perch;
    const dx = to.at[0] - from.at[0];
    const dz = to.at[2] - from.at[2];
    return {
      dist: Math.hypot(dx, dz),
      dy: to.at[1] - from.at[1],
      yaw: Math.atan2(-dz, dx),
      rest: to.yaw,
      done: () => settle(at === "perch" ? "meadow" : "perch"),
    };
  };

  const guest: DragonGuest = {
    id: "dragon",
    object: dragon.root,
    footprints: [free],
    // the meadow is a meadow: the world's grass grows on it (world/grass.ts)
    grass: () => MEADOW_GRASS,
    dragon,
    where: () => at,
    fly() {
      if (at === "away") return false;
      return dragon.hop(plan());
    },
    show(from, tau, hold) {
      if (from === "away") return;
      at = from;
      put(from === "perch" ? o.perch : o.meadow);
      const how = { hop: plan() };
      if (hold) dragon.jump("hop", tau, how);
      else dragon.play("hop", tau, how);
    },
    come(circle) {
      if (at !== "away") return false;
      put(o.perch);
      settle("perch");
      const c: Circle | undefined = circle ? { radius: circle.radius / o.scale, side: circle.side } : undefined;
      return dragon.comeBack(c);
    },
    leave() {
      if (at !== "perch") return false;
      dragon.set("leave");
      return true;
    },
    watch: (p) => dragon.watch(p),
    onWhere: (call) => {
      listener = call;
    },
    advance(tick: Tick) {
      return dragon.advance(tick);
    },
    dispose() {
      dragon.dispose();
    },
  };
  return guest;
}
