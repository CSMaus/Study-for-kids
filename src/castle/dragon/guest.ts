import * as THREE from "three";
import type { GrassGround } from "@/world/grass";
import type { Guest, Rect, Tick } from "@/world/guest";
import { makeRng } from "@/world/rng";
import { BURN_FROM, createDragon, type Circle, type Dragon, type HopPlan, type Strength } from "./dragon";
import { warmRig } from "./model";
import { chooseGesture, type Gesture } from "./states";

/**
 * the dragon as a guest of the world: it is put at a named place with a turn (the perch on the tower), flies between two named places (the perch and the meadow
 * in front of the castle), and comes back from afar by a half circle. the world draws it in its one loop and tells it the time; it takes no place of its own:
 * the meadow is a free place of `MEADOW_FREE` blocks round the landing, where no tree or flower of the world stands. the dragon is in one place of the world: when
 * it is on the meadow it is not on the perch, and when it is away it is nowhere.
 * a guest with no meadow has one place only (by the field of a house's page): it keeps no ground, does not fly between places, comes in by the end of its way in and
 * lies down there (`land`), and watches.
 */

export type Place = { at: readonly [number, number, number]; yaw: number };
export type Where = "perch" | "meadow" | "away";
type Point = readonly [number, number, number];

/**
 * what a touch of the dragon that watches does to the building, said at the moment it touches: it rocks it (a poke of the nose or the claw, a nibble, a push of the paw), draws its loose
 * block half out (a nudge) or pushes it back in, or only smokes at it
 */
export type TouchKind = "rock" | "out" | "in" | "smoke";
export type DragonTouch = { kind: TouchKind; gesture: Gesture; strength: Strength };
/** after a lazy nudge (a long think) the dragon pushes the block back in itself, this many seconds of its clock later, and up to `BACK_SPREAD` more by chance (3 to 4) */
export const BACK_AFTER = 3;
export const BACK_SPREAD = 1;

export type DragonGuestOptions = {
  perch: Place;
  /** the second place it flies to; left out, it has none: no ground is kept, and `fly` and `show` do nothing */
  meadow?: Place;
  /** how large the dragon is in the world: its body is in its own units, and this is what a unit is (0.36 on the tower of the castle) */
  scale: number;
  where?: Where;
  seed?: number;
  /** the dragon that lies and watches (dragon.ts, `DragonOptions.watcher`): the stillness leaves it lying, and its head follows what it watches wider and with a tilt */
  watcher?: { turn: number; tilt: number };
};

export type DragonGuest = Guest & {
  readonly dragon: Dragon;
  where(): Where;
  /** a flight from where it is to the other place: the perch to the meadow and the meadow to the perch; false when it is flying or away, or has no meadow */
  fly(): boolean;
  /** for a sheet that is looked at: the flight from `from` to the other place, shown from its beginning `tau` seconds in, held there or let go on in the time of the frames; false when it has no meadow */
  show(from: Where, tau: number, hold: boolean): boolean;
  /** from away to the perch: from afar, round a half circle of `radius` (in blocks) first, or straight in; false when it is not away */
  come(circle?: { radius: number; side: 1 | -1 }): boolean;
  /** it leaves for good: over the edge and gone */
  leave(): boolean;
  /**
   * the short way in onto the perch: the last `LAND_LEFT` seconds of the way in from behind (flight.ts, `arriveFrame`), and then it lies down at once, held lying (no sleep, no fire,
   * no rest of its own). with less motion, or a clock that stands, it is lying on the perch at once
   */
  land(): void;
  /** lying on the perch at once, with no way in */
  lie(): void;
  /** the point of the world it looks at (the camera) */
  watch(at: THREE.Vector3 | null): void;
  /** the same, by its three numbers */
  watchAt(at: readonly [number, number, number] | null): void;
  /** one breath of smoke (dragon.ts, `puff`) */
  puff(): void;
  /**
   * the steps that give each mesh of its body the ball round it ahead, one mesh at a step, from the shape it was made in: else the first drawing that has it counts the balls from
   * every corner of every mesh, moved by its bones (three.js sorts the things it draws by them, `SkinnedMesh.computeBoundingSphere`), a long step of its own (some 60 ms on a
   * computer, 240 ms with the processor slowed four times). its meshes are not left out of a drawing by them (model.ts, `frustumCulled`)
   */
  boundsAhead(): Generator<void, void, void>;
  onWhere(call: (where: Where) => void): void;
  /** where the building is to be touched: the point of it nearest the dragon (`rock`) and the middle of its one block that may be nudged out (`loose`); null for none */
  aim(rock: Point | null, loose: Point | null): void;
  /**
   * a gesture by name, at the building (dragon.ts, `gesture`): false when it cannot be done (the dragon is not lying, there is no point for it, a nudge with no loose block or with one out
   * already). its touch is said to `onTouch`; a lazy nudge is pushed back by the dragon itself `BACK_AFTER` to `BACK_AFTER + BACK_SPREAD` seconds of its clock later, a strong one stays out
   */
  act(name: Gesture, strength: Strength): boolean;
  /** a gesture of the first step chosen by its seed (states.ts, `chooseGesture`: never the same twice running, a nudge only when a block may be nudged), done: the gesture, or null when none could be */
  react(strength: Strength): Gesture | null;
  /** a gesture that is going on eases back to lying (an answer came) */
  calm(): void;
  /** the loose block is in its place again by the page (a right answer pushes it back): the dragon no longer waits to push it back itself */
  shiftDone(): void;
  /** whether a block is out of its place by the dragon */
  isOut(): boolean;
  onTouch(call: (touch: DragonTouch) => void): void;
  /**
   * a chip of the building (.local/sandbox/spec-table-dragon.md 2.3, "Разрушение"), at the middle `at` of the blocks it takes: a push of the paw (a puff of smoke from the nostrils, the
   * paw drawn back, then pushed at them: they crumble at the push), or a short fire (they are scorched when the flame is on them, and crumble after). `moment` is told "breath" as the
   * fire begins (its sound), "scorch" and "crumble"; with less motion all at once. an answer that cuts it short does not keep the blocks up: what is still to come is told at once.
   * false when it cannot be done (not lying, a chip going on), and nothing is told
   */
  chip(how: ChipHow, at: Point, moment: (m: ChipMoment) => void): boolean;
  /** a mend: the dragon draws its paw back (a gesture going on eases back) and turns its head away from the building for a moment, while the blocks grow back */
  mend(): void;
  /**
   * the long think (.local/sandbox/spec-table-dragon.md 3, "Долгое раздумье"): the example the child is thinking over now (null when none is asked: the answer is in, the house is done)
   * and whether the count is to stand (the hint is open, the tab is hidden). the dragon counts `THINK_AFTER` seconds of its own clock with no touch and no press, and does a lazy gesture
   * of the first step once an example: a new example begins the count again and allows one more. the count stands while the clock stands (less motion, a pause, a hidden tab), while the
   * blocks grow and while the dragon does anything but lie. nothing is lost and nothing is kept
   */
  ponder(example: string | null, paused: boolean): void;
  /** a touch or a press of the child on the page: the count of the long think begins again */
  stir(): void;
  /**
   * a look at the point (the camera, where the panel of the task is) for `GLANCE_LOOK` seconds, then back at the building: after a slip on an example that no longer changes, as if to
   * say the hint is there. a gesture or a chip going on is let end first
   */
  glance(at: Point): void;
  /** the house begun afresh: a gesture or a chip going on ends at once, a block out is in its place (the page puts it there with no slide), the count of the long think begins again */
  reset(): void;
};

/** the seconds of the dragon's clock with no touch and no press after which it does its lazy gesture (the long think), once an example */
export const THINK_AFTER = 60;
/** the seconds it looks at the panel of the task after a slip on an example that no longer changes */
export const GLANCE_LOOK = 2.5;

/** how the dragon chips the building: a push of the paw, or a short fire */
export type ChipHow = "paw" | "fire";
export type ChipMoment = "breath" | "scorch" | "crumble";
/** how long the dragon looks away from the building at a mend, seconds of its clock, and the point it looks at then: this far to its side toward the camera (+z), in blocks */
export const MEND_LOOK = 1.4;
const MEND_AWAY = 8;

/** the blocks round the landing on the meadow where no tree or flower stands */
export const MEADOW_FREE = 8;
/** the seconds the way in lasts (flight.ts, `arriveFrame`, 8.4) and the seconds of its end the short way in shows: it begins 2.4 seconds in */
const ARRIVE_LASTS = 8.4;
export const LAND_LEFT = 6;
/** what the dragon says of its ground to the world's grass: it lays no lawn and covers none */
const MEADOW_GRASS: GrassGround = { lawns: [], bare: [] };

const vec = (p: readonly [number, number, number]): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);

/** the model of the world's dragon made ahead, a part at each step (model.ts, `warmRig`): a page that makes a guest later does not make the model in one long step */
export function* warmDragon(): Generator<void, void, void> {
  yield* warmRig(false);
}

export function dragonGuest(o: DragonGuestOptions): DragonGuest {
  const dragon = createDragon({ raw: false, leaves: false, ...(o.seed !== undefined ? { seed: o.seed } : {}), ...(o.watcher ? { watcher: o.watcher } : {}) });
  const meadow = o.meadow;
  let at: Where = o.where ?? "perch";
  if (at === "meadow" && !meadow) at = "perch";
  let listener: ((w: Where) => void) | null = null;
  /** the short way in is on: when it ends on guard, the dragon lies down */
  let landing = false;
  /** the touches of the building: where, the gesture before (not chosen twice running), whether a block is out and when the dragon pushes it back itself, the clock of the frames */
  const choice = makeRng((o.seed ?? 7) + 101);
  let rock: Point | null = null;
  let loose: Point | null = null;
  let last: Gesture | null = null;
  let out = false;
  let backAt: number | null = null;
  let pushing = false;
  let now = 0;
  let toucher: ((t: DragonTouch) => void) | null = null;
  const tell = (kind: TouchKind, gesture: Gesture, strength: Strength) => toucher?.({ kind, gesture, strength });
  /** the chip going on: the moments still to be told (told at once if it is cut short) and the call; the point it watched before a mend turned its head away, and till when */
  let chipping: { left: ChipMoment[]; moment: (m: ChipMoment) => void } | null = null;
  const chipTold = (m: ChipMoment) => {
    if (!chipping || !chipping.left.includes(m)) return;
    const c = chipping;
    c.left = c.left.filter((x) => x !== m);
    if (c.left.length === 0) chipping = null;
    c.moment(m);
  };
  const chipRest = () => {
    if (!chipping) return;
    const c = chipping;
    chipping = null;
    breathAt = null;
    for (const m of c.left) c.moment(m);
  };
  let watching: THREE.Vector3 | null = null;
  let awayTill: number | null = null;
  /** when the flame of a short fire begins, by the guest's clock (its breath is told then) */
  let breathAt: number | null = null;
  /** the long think: the example thought over, whether the count stands, the seconds counted, whether its gesture was done for this example; a look at the panel waiting for its turn */
  let musing: string | null = null;
  let musePaused = false;
  let mused = 0;
  let museDone = false;
  let glanceAt: THREE.Vector3 | null = null;
  /** the look away is a look at the panel (with less motion it is held, the clock standing, till the child touches the page again); whether the clock stood at the last frame */
  let glancing = false;
  let stillNow = false;
  const lookBack = () => {
    awayTill = null;
    glancing = false;
    dragon.watch(watching);
  };
  const settle = (w: Where) => {
    at = w;
    listener?.(w);
  };
  const free: Rect[] = meadow ? [{ x0: meadow.at[0] - MEADOW_FREE, x1: meadow.at[0] + MEADOW_FREE, z0: meadow.at[2] - MEADOW_FREE, z1: meadow.at[2] + MEADOW_FREE }] : [];
  const put = (p: Place) => dragon.place(vec(p.at), p.yaw, o.scale);
  if (at === "meadow" && meadow) put(meadow);
  else put(o.perch);
  if (at === "away") dragon.set("gone");
  // the dragon that watches breathes fire only for a chip: the lamp of its fire is not in the world till then, which would count it in the shader of every thing it has (all made again,
  // and lit by one lamp more in every pixel, though the lamp is dark); the dragon lights it while it burns (dragon.ts)
  if (o.watcher) dragon.flame.light.visible = false;
  dragon.onState((s) => {
    // the dragon that went over the edge is away until the guest brings it back
    if (s === "gone") {
      dragon.stay(true);
      settle("away");
    }
    // the short way in has ended on guard: it lies down at once
    if (s === "alert" && landing) {
      landing = false;
      dragon.set("lie");
    }
  });

  /** the flight from where it is to the other place */
  const plan = (m: Place): HopPlan => {
    const from = at === "perch" ? o.perch : m;
    const to = at === "perch" ? m : o.perch;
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
    footprints: free,
    // the meadow is a meadow: the world's grass grows on it (world/grass.ts)
    grass: () => MEADOW_GRASS,
    // the lamp of the fire of the dragon that watches is lit only while it burns: the world makes the shaders with it lit ahead
    lamps: o.watcher ? [dragon.flame.light] : [],
    dragon,
    where: () => at,
    fly() {
      if (at === "away" || !meadow) return false;
      return dragon.hop(plan(meadow));
    },
    show(from, tau, hold) {
      if (from === "away" || !meadow) return false;
      at = from;
      put(from === "perch" ? o.perch : meadow);
      const how = { hop: plan(meadow) };
      if (hold) dragon.jump("hop", tau, how);
      else dragon.play("hop", tau, how);
      return true;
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
    land() {
      put(o.perch);
      at = "perch";
      landing = true;
      dragon.play("arrive", ARRIVE_LASTS - LAND_LEFT);
    },
    lie() {
      chipRest();
      landing = false;
      put(o.perch);
      at = "perch";
      dragon.set("lie");
      dragon.snap();
    },
    watch(p) {
      watching = p;
      if (awayTill === null) dragon.watch(p);
    },
    watchAt(p) {
      guest.watch(p ? vec(p) : null);
    },
    puff: () => dragon.puff(),
    *boundsAhead() {
      const meshes: THREE.SkinnedMesh[] = [];
      dragon.root.traverse((m) => {
        if ((m as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(m as THREE.SkinnedMesh);
      });
      for (const m of meshes) {
        if (m.boundingSphere === null) {
          if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
          m.boundingSphere = (m.geometry.boundingSphere as THREE.Sphere).clone();
        }
        yield;
      }
    },
    onWhere: (call) => {
      listener = call;
    },
    aim(r, l) {
      rock = r;
      loose = l;
    },
    act(name, strength) {
      // a gesture over a chip that is going on: the chip's blocks fall at once
      chipRest();
      if (name === "nudge") {
        if (!loose || out) return false;
        const from = loose;
        const done = dragon.gesture(name, strength, vec(from), () => {
          out = true;
          // a long think: the dragon pushes it back itself a little later; after a wrong answer it stays out
          backAt = strength === "lazy" ? now + BACK_AFTER + choice() * BACK_SPREAD : null;
          tell("out", name, strength);
        });
        if (done) last = name;
        return done;
      }
      const at = name === "smoke" ? (rock ?? loose) : rock;
      if (!at) return false;
      const done = dragon.gesture(name, strength, vec(at), () => tell(name === "smoke" ? "smoke" : "rock", name, strength));
      if (done && name !== "smoke") last = name;
      return done;
    },
    react(strength) {
      const name = chooseGesture(choice, last, loose !== null && !out);
      return guest.act(name, strength) ? name : null;
    },
    chip(how, p, moment) {
      if (chipping) return false;
      const at = vec(p);
      if (how === "fire") {
        chipping = { left: ["breath", "scorch", "crumble"], moment };
        // the breath is told with the flame: the moment of it is the dragon's, so it is told by the clock below (the sound of the fire as it comes)
        const done = dragon.burn(
          at,
          () => {
            breathAt = null;
            chipTold("breath");
            chipTold("scorch");
          },
          () => chipTold("crumble"),
        );
        if (!done) chipping = null;
        else if (chipping) breathAt = now + BURN_FROM;
        return done;
      }
      chipping = { left: ["crumble"], moment };
      // a puff of smoke from the nostrils as the paw is drawn back, then the push: the blocks crumble at it
      const done = dragon.gesture("paw", "strong", at, () => chipTold("crumble"));
      if (!done) chipping = null;
      else dragon.puff();
      if (done) last = "paw";
      return done;
    },
    mend() {
      guest.calm();
      // it turns its head away from the building, toward the camera's side, for a moment
      awayTill = now + MEND_LOOK;
      glancing = false;
      glanceAt = null;
      dragon.watch(vec([o.perch.at[0], o.perch.at[1] + o.scale * 3, o.perch.at[2] + MEND_AWAY]));
    },
    ponder(example, paused) {
      if (example !== musing) {
        musing = example;
        mused = 0;
        museDone = false;
      }
      musePaused = paused;
    },
    stir() {
      mused = 0;
      // with less motion the look at the panel is held till the child does something
      if (glancing && stillNow) lookBack();
    },
    glance(p) {
      glanceAt = vec(p);
    },
    reset() {
      chipRest();
      dragon.calm();
      out = false;
      backAt = null;
      pushing = false;
      glanceAt = null;
      mused = 0;
      if (awayTill !== null) lookBack();
    },
    calm() {
      chipRest();
      dragon.calm();
      // a push back cut short before its touch is done again a little later
      if (pushing && out) backAt = now + BACK_AFTER;
      pushing = false;
    },
    shiftDone() {
      out = false;
      backAt = null;
      pushing = false;
    },
    isOut: () => out,
    onTouch(call) {
      toucher = call;
    },
    advance(tick: Tick) {
      now = tick.time;
      // the flame of a short fire begins: its breath is heard
      if (breathAt !== null && tick.time >= breathAt) {
        breathAt = null;
        chipTold("breath");
      }
      stillNow = tick.still;
      // the moment it looked away at a mend or at the panel is over: it watches the building again (a look at the panel is held while the clock stands)
      if (awayTill !== null && (tick.still ? !glancing : tick.time >= awayTill)) lookBack();
      // the dragon that watches lies through the stillness: what it was doing (the way in) is done at once, and it lies on the perch
      if (tick.still && o.watcher && dragon.state() !== "lie" && dragon.state() !== "gone") guest.lie();
      const lying = dragon.state() === "lie" && !chipping && !landing;
      // a look at the panel of the task, once what it was doing is done
      if (glanceAt && lying) {
        awayTill = tick.time + GLANCE_LOOK;
        glancing = true;
        dragon.watch(glanceAt);
        glanceAt = null;
      }
      // the long think: counted only while it lies and looks at the building, the clock moves, nothing grows and the page does not hold the count
      if (musing !== null && !museDone && !musePaused && !tick.still && !tick.growing && lying && awayTill === null) {
        mused += tick.dt;
        if (mused >= THINK_AFTER) {
          museDone = true;
          guest.react("lazy");
        }
      }
      // the block it drew out on a long think is pushed back in by its nose, when its time has come and it lies (a gesture going on is waited for)
      if (backAt !== null && !tick.still && tick.time >= backAt && loose && dragon.state() === "lie") {
        backAt = null;
        pushing = dragon.gesture("poke", "lazy", vec(loose), () => {
          pushing = false;
          out = false;
          tell("in", "poke", "lazy");
        });
      }
      return dragon.advance(tick);
    },
    dispose() {
      dragon.dispose();
    },
  };
  return guest;
}
