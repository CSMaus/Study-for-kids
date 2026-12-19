import { routeOver, canStand } from "./grid";
import { inZone, type PlaceId } from "./place";
import type { Session } from "./session";
import { sitOn } from "./session";
import { EYE } from "./tuning";
import { standUp } from "./walker";

/**
 * development only: what the page of the walk tells the scripts. the page gives them no way to know where the child is, so the bot of the browser (scripts/browser/castle-bot.mjs) could only hold a
 * key and turn at random. this is `window.__walk`: where the child is, the doors, seats and chests of the place, a way over the grid from where it stands to a point (the middles of the cells), and,
 * for the sheets, putting the child at a point and turning it. it changes nothing of the walk's own rules: a child put at a point is put where it can stand, and the keys still walk it. a built page
 * has no such hook. the time a door takes is taken by the bot, from the outside, by the phase the hook tells (`where().phase`).
 */

/** by default every this many middles of the cells of a way are given */
const EVERY = 6;

export type HookApi = {
  session: Session;
  /** the child touches the chest of the place, as the button "open" does */
  open(): void;
  /** the rooms whose libraries (their textures) are held now */
  libs(): string[];
  /** how many things the room that is shown asks the screen to draw (more when the set of a chest is shown), 0 in the world */
  draws(): number;
};

type Pose = { place: PlaceId; x: number; z: number; floor: number; yaw: number; pitch: number; phase: string; fog: number; sitting: string | null };

export function installHook(api: HookApi): () => void {
  const w = window as unknown as { __walk?: unknown };
  const s = (): Session => api.session;
  const pose = (): Pose => {
    const k = s();
    return { place: k.place.id, x: k.walker.x, z: k.walker.z, floor: k.walker.floor, yaw: k.walker.yaw, pitch: k.walker.pitch, phase: k.phase, fog: k.fog, sitting: k.walker.sitting?.seat.id ?? null };
  };
  w.__walk = {
    where: pose,
    spawns: () => Object.fromEntries(Object.entries(s().place.spawns).map(([name, p]) => [name, [p.x, p.z, p.floor, p.yaw]])),
    doors: () => s().place.doors.map((d) => ({ id: d.id, to: d.to, state: d.state, at: d.at, zone: d.zone, floor: d.floor })),
    seats: () => s().place.seats.map((x) => ({ id: x.id, at: x.at, height: x.height })),
    chests: () => s().place.chests.map((c) => ({ id: c.id, at: c.at })),
    /** the way to a point, every `every`-th middle of the cells and the last; null when there is none */
    route: (x: number, z: number, floor: number, every = EVERY) => {
      const k = s();
      // the way keeps out of the doorways but the one the goal is in
      const goalIn = k.place.doors.filter((d) => inZone(d.zone, x, z));
      const keepOff = k.place.doors.filter((d) => !goalIn.includes(d));
      const way = routeOver(k.place.cells, { x: k.walker.x, z: k.walker.z, floor: k.walker.floor }, { x, z, floor }, (px, pz) => keepOff.some((d) => inZone(d.zone, px, pz)));
      if (!way) return null;
      return way.filter((_, i) => i % every === 0 || i === way.length - 1).map((p) => [p.x, p.z, p.floor]);
    },
    put: (x: number, z: number, yaw: number, pitch = 0, floor?: number) => {
      const k = s();
      if (k.walker.sitting) standUp(k.walker);
      const at = floor ?? k.walker.floor;
      if (!canStand(k.place.cells, x, z, at)) return false;
      k.walker.x = x;
      k.walker.z = z;
      k.walker.floor = at;
      k.walker.eye = at + EYE;
      k.walker.yaw = yaw;
      k.walker.pitch = pitch;
      return true;
    },
    turn: (yaw: number, pitch = 0) => {
      s().walker.yaw = yaw;
      s().walker.pitch = pitch;
    },
    sit: (id: string) => {
      const seat = s().place.seats.find((x) => x.id === id);
      return seat ? sitOn(s(), seat) : false;
    },
    stand: () => standUp(s().walker),
    open: () => api.open(),
    libs: () => api.libs(),
    draws: () => api.draws(),
  };
  return () => {
    delete w.__walk;
  };
}
