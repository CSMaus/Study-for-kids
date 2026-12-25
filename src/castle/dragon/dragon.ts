import * as THREE from "three";
import type { Tick } from "@/world/guest";
import { makeRng } from "@/world/rng";
import { Flame } from "./fire";
import { arriveFrame, circleFrame, hopFrame, leaveFrame, SHORTEST, wayTime, type FlightFrame } from "./flight";
import { SOLE_BACK, SOLE_FRONT, TALON_HIDDEN, TALON_ROOT, TALON_TIP, buildRig, type LegRig, type Rig } from "./model";
import { BACK_LINK, FRONT_LINK, NSEG, POSE, frameOf, linkAt, spine, type PoseName } from "./spine";
import { BURN, GESTURES, STATES, followsOf, lastsOf, type Gesture, type StateName, type Wings } from "./states";
import { V, VS } from "./voxel";

/** how hard a gesture is: lazy (a long think: the eyes half shut, slow, once) or strong (after a wrong answer: the head raised, quicker, harder) */
export type Strength = "lazy" | "strong";
/** how long a gesture lasts, in seconds: a reaction is done within a second and a half (.local/sandbox/spec-table-dragon.md, 2.3) */
export const GESTURE_LASTS: Readonly<Record<Strength, number>> = { lazy: 1.45, strong: 1.15 };
/** the share of a gesture at which it touches the building (the nose, the jaw, the claw or the paw on it; the smoke at its thickest) */
export const TOUCH_AT: Readonly<Record<Strength, number>> = { lazy: 0.5, strong: 0.45 };

/**
 * the living dragon: its states of rest and how they follow one another, the flights, the breath of fire, the legs that reach the ground, the wings that lie
 * differently in every state, the breath, the blinking. the time comes only from the frames it is told (`advance`), the chance only from the world's seeded
 * generator, and with less motion or a standing clock the dragon sits in the pose of "alert" and does nothing: no change of state, no fire, no flight, and a flight
 * that was on is done at once (docs/story-pack-k2-cas/30-DRAGON.md, 4). the body is in units of its own size; the size of the place is the scale of `root`.
 */

export type HopPlan = {
  /** the distance along the ground to the target and how much higher it is (below is negative), in the units of the world */
  dist: number;
  dy: number;
  /** the turn about the vertical the flight goes in, as the root's own `rotation.y` has it: the way the body's front points is (cos, 0, -sin) */
  yaw: number;
  /** the turn it takes after the landing, the turn of the flight when left out */
  rest?: number;
  done?: () => void;
};

/** a half circle before the landing: its radius in units of the body and the side of the line of the landing it swings to */
export type Circle = { radius: number; side: 1 | -1 };

/** how a change is begun for a sheet: the state it rests in first, the flight it is to make, the half circle of the way in */
export type RunHow = { from?: StateName; hop?: HopPlan; circle?: Circle };

export type DragonOptions = {
  /** a room's scene writes its colours as they are; the world's converts them */
  raw: boolean;
  seed?: number;
  /** the dragon may fly away of itself (not on the tower of the castle, which is the guest's to say) */
  leaves?: boolean;
  /**
   * the dragon that lies and watches (by the field of a house's page): less motion or a standing clock leave it lying, and not on guard; lying, its head turns to the point it
   * watches as far as `turn` to each side (0.3 on the tower) and tilts up or down to it as far as `tilt`. left out, the dragon of the tower: it sits on guard, and lying its head turns
   * 0.3 and does not tilt
   */
  watcher?: { turn: number; tilt: number };
};

export type Inspect = {
  state: StateName;
  /** the pose of the body now (the one the state or the phase of the flight asks for) */
  pose: PoseName;
  airFront: number;
  airBack: number;
  /** how far the front and the back legs are stretched toward their longest reach; 1 and over is a foot that is not reached */
  reachFront: number;
  reachBack: number;
  wingFold: number;
  pitch: number;
  firing: boolean;
  tau: number;
  /** the lids: 0 open, 0.5 half shut (a lazy gesture), 1 shut (a blink, sleep) */
  lids: number;
  /** how far the one claw is out: 0 hidden, 1 out */
  talon: number;
  /** how far the head is pitched up (below 0 down), in radians */
  headPitch: number;
  /** how far the body has crept forward of its place in a gesture, in units of the body */
  lean: number;
  /** how high the lower sole of the right front paw is over the ground, in units of the body (the paw that reaches for the building) */
  pawUp: number;
  /** where the joint of the head and the tip and the root of the one claw are in the world (for measuring them on the screen) */
  headAt: [number, number, number];
  /** how far the head is raised on its neck to look up (units of the body) */
  lift: number;
  /** the dragon that watches: how far the lowest point of its head and jaw is over the ground under it, in the world (`Infinity` for the tower's, which does not measure it) */
  chinOver: number;
  talonTip: [number, number, number];
  talonRoot: [number, number, number];
};

export type Dragon = {
  readonly root: THREE.Group;
  readonly rig: Rig;
  readonly flame: Flame;
  state(): StateName;
  /** a state of rest by name, or `auto` to let it change by itself again */
  set(name: StateName | "auto"): void;
  /** a flight to a place; false when the dragon is already in the air or is away. from sleep it wakes and stretches first */
  hop(plan: HopPlan): boolean;
  /** the way back after it has gone: straight in from behind, or round a half circle first */
  comeBack(circle?: Circle): boolean;
  /** where it stands, which way it faces, how large it is */
  place(at: THREE.Vector3, yaw: number, scale: number): void;
  /** the turn it settles into at rest */
  face(yaw: number): void;
  /** the point of the world it looks at (the camera) */
  watch(at: THREE.Vector3 | null): void;
  /** one breath of smoke from the nostrils: the smoke that is always there goes thicker for `PUFF` seconds and thin again (with less motion it is held thick in the one frame drawn) */
  puff(): void;
  /**
   * a gesture of the dragon that lies and watches at a point of the world (the block of the building it touches), from lying only: false when it is not lying (it is on its way in) or is
   * no dragon that watches. `touched` is called once, at the moment it touches (the nose, the jaw, the claw or the paw on the building, the smoke at its thickest): the page moves the
   * building then. after it, it lies again. with less motion, or a clock that stands, there is no gesture: the one frame drawn has its head turned to the point and a thick smoke, and
   * `touched` is called at once
   */
  gesture(name: Gesture, strength: Strength, at: THREE.Vector3, touched?: () => void): boolean;
  /**
   * the short fire of the dragon that watches at the blocks it chips, their middle at `at` (`BURN_LASTS` seconds, the flame `BURN_FROM` to `BURN_TO`): it breathes in with its head raised,
   * breathes a short flame at them (its lamp lit for the time, flame.ts), and lies again. `scorched` is called when the flame is on them, `crumbled` when they are to fall. from lying only,
   * as a gesture; with less motion one frame: the head turned to them, a thick smoke, and both called at once
   */
  burn(at: THREE.Vector3, scorched?: () => void, crumbled?: () => void): boolean;
  /** a gesture that is going on is cut short: it eases back to lying, and a touch that has not come does not come */
  calm(): void;
  /** called with each new state */
  onState(call: (name: StateName) => void): void;
  /** the state it is in is held (no change by itself) or goes on by itself */
  stay(on: boolean): void;
  /** whether it is here at all (it is in one place of the world) */
  present(on: boolean): void;
  isPresent(): boolean;
  /** put the pose at once, with no easing */
  snap(): void;
  /**
   * for a sheet that is looked at: runs the state for `tau` seconds by steps (the same chance, the same fire) and holds the dragon there, the pose put at once, until
   * `release`. with `from` the dragon first rests in that state until it is settled and then goes into `name`, so `tau` counts from the beginning of the change; with
   * `hop` the state is a flight to a place, and with `circle` the way in from afar goes by a half circle first
   */
  jump(name: StateName, tau: number, how?: RunHow): void;
  /** the same beginning as `jump`, but the dragon is not held: it goes on from the second `tau` with the time of the frames, as it does in the world */
  play(name: StateName, tau: number, how?: RunHow): void;
  release(): void;
  advance(tick: Tick): boolean;
  inspect(): Inspect;
  dispose(): void;
};

/* ---------- the numbers of the prototype's tick ---------- */
const BLINK_FIRST = 2500;
const BLINK_HOLD = 140;
const BLINK_GAP = 2500;
const BLINK_SPREAD = 3500;
const TURN_EASE = 4;
const REST_TURN = 1.2;
const FIRE_FROM = 0.9;
const FIRE_TO = 3.7;
const JAW_FIRING = 0.3;
const MOUTH = V(4.7, -0.55, 0);
const MOUTH_AHEAD = V(5.7, -0.58, 0);
const WAKE_STATE: StateName = "stretch";
/** how far in front of the foot joint the toe of a back paw reaches, in the units of the body */
const TOE_LENGTH = 2.35;
/** how near the ground a sole is called on it, and the most that one more solving of a leg moves it */
const CLOSE = 0.005;
const SOLVES = 8;
/** how far the feet are drawn toward each other in sleep (the prototype drew them 1.5 and 1.1, which put the front and back paws, at 0.17 and over, into one another) */
const TUCK_FRONT = 0.4;
/** the seconds after falling asleep that the open wing begins to shrink and the folded one to grow */
const WING_FOLD_AFTER = 0.3;
/** how far the head turns to each side when it looks about (the prototype's) */
const LOOK_SIDE = 0.8;
const TUCK_BACK = 0.3;
/** how far the lying head turns to the camera on the tower */
const LIE_TURN = 0.3;
/** a breath of smoke: how long it lasts, in seconds, and how much thicker the smoke is at its height */
export const PUFF = 2.4;
const PUFF_GAIN = 2.6;
const TUCKS = 6;
const MOST_MISS = 3;
/** the gestures of the dragon that watches: the share of one held at the touch before it goes back */
const TOUCH_HOLD = 0.08;
/** how far the nose is in front of the joint of the head, in units of the body (the head is 3.05 long, at 1.3 times) */
const NOSE = 4;
/** how far the head is put out toward what it touches, in units of the body, at most (the neck stretches over its last links to it), and from which link of the neck */
const LUNGE_MOST = 1.2;
const NECK_FROM = FRONT_LINK + 3;
/** how far the body creeps forward over its paws in a gesture, in units of the body, at most */
const LEAN_MOST = 4;
/** how far the tip of the right front paw, and of its one claw, is in front of its wrist, in units of the body; and how far the paw is drawn back and up before a strike */
const PAW_TIP = 3.4;
const CLAW_TIP = 4.2;
const PAW_BACK = 2.2;
const PAW_UP = 2.6;
/** the share of its longest reach the leg is given to the point (a leg stretched to the last is stiff, and the paw comes to the point with the elbow a little bent) */
const PAW_REACH = 0.85;
/** how the paw is pitched at the touch: the claw comes down onto the block, the paw pushes flat */
const CLAW_PITCH = -0.55;
const PAW_PITCH = -0.1;
/** how fast the parts of a gesture follow its moment (a gesture cut short eases back at this pace) */
const GESTURE_EASE = 14;
const GESTURE_BACK = 6;
/** how much higher a strong gesture raises the head before it strikes, in radians, and how far a smoke raises it */
const RAISE_STRONG = 0.42;
const RAISE_SMOKE = 0.22;
/** how wide the jaw opens to nibble (0.62 is the fire's) */
const BITE_OPEN = 0.5;
/** how far a half shut lid is raised so it covers the upper half of the eye (the lid is a box 2.1 blocks of the model high, made half as high) */
const LID_HALF = VS * 2.1 * 0.25;
/** the dragon that watches, lying, raises its head on the neck by this much for each radian it would tilt beyond its `tilt`, and at most this much (units of the body) */
const LIFT_PER = 30;
const LIFT_MOST = 3;
/**
 * the dragon that watches rests with its neck raised and its head held over the ground, looking at the building (the owner, 26.12.2026: "why is the dragon's head almost always half
 * in the ground?"): its head is lifted by `REST_RISE` units of the body lying and in what it does at the building, and the neck links are pitched up to the slope of the lift so the neck
 * is one line and not steps. and whatever the head does (its tilt to a low block, the lunge of a poke, the short fire), the lowest point of the head and of the jaw is kept at least
 * `CHIN_CLEAR` over the ground: what would go lower is lifted at once, and let down again slowly (`CLEAR_EASE` units a second) when there is room
 */
const REST_RISE = 2.6;
const CHIN_CLEAR = 0.5;
const CLEAR_EASE = 1.5;
/**
 * when it claws or pushes with its right front paw, its head is drawn up, back and to its left, away from the paw, and looks down at where it strikes (as a cat watches what it pats): the
 * paw goes in under it and to its right. units of the body, at the height of the paw's way out
 */
const PAW_HEAD = new THREE.Vector3(-4.6, 3.2, -3);
/** the most the body turns, in radians, to put the point of a gesture of the paw on the paw's line */
const PAW_TURN_MOST = 0.5;
/** how long the neck is from the last link that stays (`NECK_FROM` - 1) to the joint of the head, lying: a lift of the head pitches the neck links up by its slope over this */
const NECK_SPAN = POSE.lie.hp.distanceTo(POSE.lie.p[NECK_FROM - 1]);
/** the box of a part's blocks in the frame of its joint (its eight corners: the lowest of them, turned, is never above the lowest block) */
type PartBox = { min: THREE.Vector3; max: THREE.Vector3 };
const boxCache = new WeakMap<THREE.Object3D, PartBox | null>();
/**
 * the box of the faces of a part (model.ts draws the faces of all parts in a few skinned meshes, each corner on the bone of its part), in the frame of the part's joint; read once a
 * dragon, on its first frame
 */
function partBox(root: THREE.Object3D, bone: THREE.Object3D): PartBox | null {
  const kept = boxCache.get(bone);
  if (kept !== undefined) return kept;
  const min = new THREE.Vector3(Infinity, Infinity, Infinity);
  const max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const n = m.skeleton.bones.indexOf(bone as THREE.Bone);
    if (n < 0) return;
    const pos = m.geometry.getAttribute("position");
    const which = m.geometry.getAttribute("skinIndex");
    const inv = m.skeleton.boneInverses[n];
    for (let c = 0; c < pos.count; c++) {
      if (which.getX(c) !== n) continue;
      v.set(pos.getX(c), pos.getY(c), pos.getZ(c)).applyMatrix4(inv);
      min.min(v);
      max.max(v);
    }
  });
  const box = Number.isFinite(min.x) ? { min, max } : null;
  boxCache.set(bone, box);
  return box;
}
/** the lowest of the eight corners of a part's box, in the world */
const corner = new THREE.Vector3();
function lowestOf(box: PartBox, bone: THREE.Object3D): number {
  let low = Infinity;
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(bone.matrixWorld);
    low = Math.min(low, corner.y);
  }
  return low;
}
/** the measures of `inspect`: the middle of a group, the way from the root of the claw to its tip, and a point of a group in the world */
const ZERO = new THREE.Vector3();
const TALON_REACH = TALON_TIP.clone().sub(TALON_ROOT);
const worldAt = new THREE.Vector3();
const worldOf = (o: THREE.Object3D, p: THREE.Vector3): [number, number, number] => {
  o.updateWorldMatrix(true, false);
  worldAt.copy(p).applyMatrix4(o.matrixWorld);
  return [worldAt.x, worldAt.y, worldAt.z];
};
const probe = new THREE.Vector3();

/** the height in the world of the lower of the two soles of a paw (the matrices of the leg are brought up to date first) */
function soleLow(L: LegRig): number {
  const paw = L.j[L.j.length - 1];
  L.j[0].updateWorldMatrix(true, true);
  let low = Infinity;
  for (const s of L.front ? SOLE_FRONT : SOLE_BACK) {
    probe.set(s[0], s[1], s[2]);
    low = Math.min(low, paw.localToWorld(probe).y);
  }
  return low;
}
/** the least a leg is asked to reach for the ground: below it the body is under the ground, and the legs have no ground to reach up to */
const LEAST_LIFT = -1;
/** the states a child's asking holds until it asks for `auto` again; the others run their time and go on */
const HELD: readonly StateName[] = ["alert", "stand", "look", "lie", "sleep", "gone"];

const isGesture = (s: StateName): s is Gesture => (GESTURES as readonly StateName[]).includes(s);
/** a gesture or the short fire: what the dragon that watches does at the building when it is asked, lying, and ends lying */
const isDeed = (s: StateName): boolean => isGesture(s) || s === BURN;

/**
 * the short fire at the blocks it chips (.local/sandbox/spec-table-dragon.md 2.3, "Подпаливание"): how long it lasts in all (seconds), the flame from and to (0.7 s of fire, the spec
 * asks no more than 1.5), the moments the blocks are scorched (the flame is on them) and fall, how high it may raise or lower its head to them, and how far short of them its nose stops
 * (units of the body: the flame does the rest)
 */
export const BURN_LASTS = 1.6;
export const BURN_FROM = 0.3;
export const BURN_TO = 1.0;
export const BURN_SCORCH = 0.75;
export const BURN_CRUMBLE = 1.25;
const BURN_PITCH = 0.9;
// (lying by a house its head is already near the wall: it hardly creeps, so its head does not go into the wall)
const BURN_GAP = 14;
/**
 * how fast the flame of the short fire flies, as a share of the tower's, for every unit of the body the blocks are away: its blocks then slow to a stop about at the blocks (a flame block
 * goes some 0.46 of its speed in its life, flame.ts), and never slower than the tower's nor more than five times as fast
 */
const BURN_SPEED_PER = 0.11;
const BURN_SPEED_MOST = 5;
/**
 * the flame is aimed this far over the middle of the blocks, units of the body (its blocks slow and rise as they fly), and its blocks grow this much bigger than the tower's: the dragon
 * lies far from the camera. the walls stand between it and the blocks, so its flame is drawn over them (flame.ts, `over`)
 */
const BURN_ARC = 2;
const BURN_BIG = 2.2;

const smo = (x: number): number => {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
};
const ease = (a: number, b: number, k: number): number => a + (b - a) * k;
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const wrap = (a: number): number => {
  let d = a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/**
 * a leg reaches the ground by itself: two bones are solved with the law of cosines (the elbow back, the knee forward) and the foot lies flat. a leg that cannot
 * reach the ground is drawn up: the front ones to the chest, the back ones folded under the belly like a Z, the sole down. `lift` is how far the body is above
 * its rest, `dx` how far the foot is moved along, `air` how far the leg is drawn up (0 to 1), `pitch` the pitch of the body. it returns how far the leg
 * is stretched toward its longest reach: 1 and over is a foot the leg no longer reaches (it is held off the ground, and `air` is on its way to drawing the leg up).
 * a front leg may be given a `goal` instead: the wrist at x and y from the shoulder in the plane of the leg, and the paw pitched by `paw` (the paw that reaches for the building, which is
 * not put on the ground: `lift`, `dx` and `air` are not looked at then)
 */
export type LegGoal = { x: number; y: number; paw: number };
export function legIK(L: LegRig, lift: number, dx: number, air: number, pitch: number, goal?: LegGoal): number {
  const P = L.P;
  const j = L.j;
  if (L.front) {
    const L1 = L.len[0];
    const L2 = L.len[1];
    let tx = goal ? goal.x : P[2].x - P[0].x + dx;
    let ty = goal ? goal.y : P[2].y - P[0].y - lift;
    let d = Math.hypot(tx, ty);
    const dm = L1 + L2 - 0.03;
    const stretch = d / dm;
    if (d > dm) {
      tx *= dm / d;
      ty *= dm / d;
      d = dm;
    }
    const ph = Math.atan2(ty, tx);
    const a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
    let t1 = ph - a;
    let t2 = Math.atan2(ty - L1 * Math.sin(t1), tx - L1 * Math.cos(t1));
    let tp = goal ? goal.paw - pitch : -pitch;
    const drawn = goal ? 0 : air;
    t1 = ease(t1, -2.0, drawn);
    t2 = ease(t2, -0.6, drawn);
    tp = ease(tp, -1.1 - pitch, drawn);
    const d1 = t1 - L.r[0];
    const d2 = t2 - L.r[1];
    j[0].rotation.z = d1;
    j[1].rotation.z = d2 - d1;
    j[2].rotation.z = tp - d2;
    return stretch;
  }
  const Lt = L.len[0];
  const Ls = L.len[1];
  const Lm = L.len[2];
  let mu = L.r[2] - 0.85 * clamp01(lift / 2.6) - 0.55 * clamp01((lift - 2.6) / 1.6);
  // in the push of the take-off the back foot rises onto its toes (the paw turns by `toeUp`): the foot is held higher by what the toe has sunk, so the toe stays on the ground
  const toeUp = 0.5 * clamp01((lift - 2.6) / 1.6);
  const fx = P[3].x - P[0].x + dx;
  const fy = P[3].y - P[0].y - lift + TOE_LENGTH * Math.sin(toeUp);
  let ax = fx - Lm * Math.cos(mu);
  let ay = fy - Lm * Math.sin(mu);
  let d = Math.hypot(ax, ay);
  const dm = Lt + Ls - 0.03;
  const dn = Math.abs(Lt - Ls) + 0.08;
  const stretch = d / dm;
  if (d > dm) {
    ax *= dm / d;
    ay *= dm / d;
    d = dm;
  }
  if (d < dn) {
    ax *= dn / d;
    ay *= dn / d;
    d = dn;
  }
  const ph = Math.atan2(ay, ax);
  const a = Math.acos(Math.max(-1, Math.min(1, (Lt * Lt + d * d - Ls * Ls) / (2 * Lt * d))));
  let t1 = ph + a;
  let t2 = Math.atan2(ay - Lt * Math.sin(t1), ax - Lt * Math.cos(t1));
  let tp = -pitch - toeUp;
  if (t2 > 0) t2 -= Math.PI * 2;
  t1 = ease(t1, -0.8, air);
  t2 = ease(t2, -2.95, air);
  mu = ease(mu, -0.75, air);
  tp = ease(tp, -1.0 - pitch, air);
  const d1 = t1 - L.r[0];
  const d2 = t2 - L.r[1];
  const d3 = mu - L.r[2];
  j[0].rotation.z = d1;
  j[1].rotation.z = d2 - d1;
  j[2].rotation.z = d3 - d2;
  j[3].rotation.z = tp - d3;
  return stretch;
}

export function createDragon(o: DragonOptions): Dragon {
  const rig = buildRig(o.raw);
  const root = rig.root;
  const rng = makeRng(o.seed ?? 7);
  const flame = new Flame(rng, o.raw);
  root.add(flame.mesh, flame.light);
  const links = rig.links;
  const linkRest = links.map((_, k) => frameOf(spine, linkAt(k)).p);
  const SF = links[FRONT_LINK];
  const SB = links[BACK_LINK];
  const sfRest = linkRest[FRONT_LINK];
  const sbRest = linkRest[BACK_LINK];

  const cur = { w: [0, 0, 0] as [number, number, number], eye: 0, yaw: 0, pitch: 0, jaw: 0, tuck: 0, airF: 0, airB: 0 };
  let state: StateName = "alert";
  let auto = true;
  let stT = 0;
  let stDur = 10;
  let snapNext = true;
  const base = new THREE.Vector3();
  let wf = 0;
  let fpitch = 0;
  let fph = 0;
  let hopC: { D: number; H: number; yaw: number; rest: number; Tc: number; done: (() => void) | undefined } | null = null;
  let pending: HopPlan | null = null;
  let circleC: Circle = { radius: 0, side: 1 };
  let flapT = -1;
  let blinkAt = BLINK_FIRST;
  let yaw = 0;
  let restYaw = 0;
  let isPresent = true;
  let calm = false;
  let held = false;
  const seen = { time: 0, night: 0 };
  /** the seconds a sheet ran ahead of the clock of the frames, so that the time of the dragon goes on from where the sheet left it */
  let skew = 0;
  let firing = false;
  let reachF = 0;
  let reachB = 0;
  let poseNow: PoseName = "up";
  let watched: THREE.Vector3 | null = null;
  /** the second of the dragon's clock its breath of smoke began, or below 0 for none */
  let puffAt = -1;
  /** the gesture going on (the dragon that watches): what it is, how hard, the call at its touch and whether the touch has come, how long it lasts */
  let gest: { name: Gesture | typeof BURN; strength: Strength; touches: { at: number; call: (() => void) | undefined; done: boolean }[]; len: number } | null = null;
  /** whether the flame alight is of the short fire (drawn over the walls) */
  let burnFlame = false;
  /** how fast the flame of the short fire going on flies, as a share of the tower's */
  let burnSpeed = 1;
  const flameTo = new THREE.Vector3();
  /** the parts of a gesture as they are now, each following what the moment of the gesture asks (so one cut short eases back) */
  const gp = { lean: 0, lunge: 0, raise: 0, talon: 0, paw: 0, strike: 0, jaw: 0, half: 0 };
  let lidsNow = 0;
  /** with less motion a gesture is its cause in one frame: the head turned to the point it would touch, until the dragon is told to watch another */
  let stillAim: THREE.Vector3 | null = null;
  /** what the gesture added to the place of each link of the neck and of the head on the last frame (taken off before the links ease on, put on again after) */
  const linkAdd = links.map(() => new THREE.Vector3());
  const headAdd = new THREE.Vector3();
  /** how far the head is raised on the neck to look up at something high (body units), and how far it is to be (set by the turn of the head, used the next frame) */
  let lift = 0;
  let liftWant = 0;
  /** the dragon that watches: how far its head is risen to rest over the ground (`REST_RISE`), and how far more it was lifted to keep its lowest point over the ground (`CHIN_CLEAR`) */
  let rise = 0;
  let clear = 0;
  /** how far the lowest point of the head and the jaw is over the ground now, in the world (the dragon that watches; `Infinity` until measured) */
  let chinOver = Infinity;
  /** the turn that pitches the neck links up to the slope of the lift of the head, and what it added to each link last frame */
  const neckTilt = new THREE.Quaternion();
  const linkTilt = links.map(() => new THREE.Quaternion());
  const untilt = new THREE.Quaternion();
  const ZED = new THREE.Vector3(0, 0, 1);
  const restHead = new THREE.Vector3();
  /** the joint of the head as the dragon that watches rests, lying with it risen (what it reaches from to touch) */
  const restLie = (): THREE.Vector3 => restHead.set(POSE.lie.hp.x, POSE.lie.hp.y + REST_RISE, POSE.lie.hp.z);
  const lungeDir = new THREE.Vector3();
  /** the point the last gesture touched and how far its head and body went out (kept when it ends or is cut short, so the parts ease back from there) */
  const aimAt = new THREE.Vector3();
  const outTo: { lunge: number; lean: number; name: Gesture; turn: number } = { lunge: 0, lean: 0, name: "poke", turn: 0 };
  /** the turn the body has now on top of its own, in a gesture of the paw (`outTo.turn` as far as the paw is out) */
  let turnNow = 0;
  const goalW = new THREE.Vector3();
  const goalUp = new THREE.Vector3();
  const lidRest = rig.lids.map((l) => l.position.y);
  let groundNow = 0;
  /** the states the stillness leaves as they are: on guard and away, and lying for the dragon that watches */
  const keeps = (s: StateName): boolean => s === "alert" || s === "gone" || (o.watcher !== undefined && s === "lie");
  let listener: ((n: StateName) => void) | null = null;
  const tv = new THREE.Vector3();
  const hp = new THREE.Vector3();
  const cl = new THREE.Vector3();
  const mouth = new THREE.Vector3();
  const ahead = new THREE.Vector3();

  const enter = (n: StateName): void => {
    state = n;
    stT = 0;
    // a gesture lasts its own time; any other state ends the gesture there was
    if (gest && n === gest.name) stDur = gest.len;
    else {
      gest = null;
      stDur = lastsOf(n, rng);
    }
    if (n === "stretch") flapT = -2;
    listener?.(n);
  };

  /** the flight of a state, as a frame; `null` when the state is not a flight */
  const flightOf = (tau: number): { frame: FlightFrame; yaw: number } | null => {
    if (state === "leave") return { frame: leaveFrame(tau), yaw: 0 };
    if (state === "arrive") return { frame: arriveFrame(tau), yaw: 0 };
    if (state === "circle") {
      const c = circleFrame(tau, circleC.radius, circleC.side);
      return { frame: c, yaw: c.yaw };
    }
    if (state === "hop" && hopC) return { frame: hopFrame(tau, hopC.D, hopC.H, hopC.Tc), yaw: 0 };
    return null;
  };

  const finishHop = (): void => {
    if (!hopC) return;
    const Sc = root.scale.x;
    const c = hopC;
    base.x += c.D * Sc * Math.cos(yaw);
    base.y += c.H * Sc;
    base.z -= c.D * Sc * Math.sin(yaw);
    restYaw = c.rest;
    hopC = null;
    c.done?.();
  };

  const startHop = (plan: HopPlan): void => {
    const Sc = root.scale.x;
    const D = Math.max(SHORTEST, plan.dist / Sc);
    hopC = { D, H: plan.dy / Sc, yaw: plan.yaw, rest: plan.rest ?? plan.yaw, Tc: wayTime(D), done: plan.done };
    enter("hop");
  };

  /**
   * what the moment of the gesture going on asks of each of its parts (all 0 with none): out toward the point by the touch, a short hold, back by the end. the strike is the last part of
   * the way out; a strong gesture raises the head first and is the quicker for it, a lazy one is slow and has the eyes half shut
   */
  const gestureGoals = (): typeof gp => {
    const w = { lean: 0, lunge: 0, raise: 0, talon: 0, paw: 0, strike: 0, jaw: 0, half: 0 };
    if (!gest) return w;
    if (gest.name === BURN) {
      // the short fire: the head raised as it breathes in, then put out a little toward the blocks while the flame lasts, and back by the end
      const out = smo(stT / BURN_FROM) * (1 - smo((stT - BURN_TO) / (BURN_LASTS - BURN_TO)));
      w.lunge = out;
      w.lean = out;
      w.raise = RAISE_SMOKE * smo(stT / BURN_FROM) * (1 - smo((stT - BURN_FROM) / 0.2));
      return w;
    }
    const p = clamp01(stT / gest.len);
    const hit = TOUCH_AT[gest.strength];
    const strong = gest.strength === "strong";
    const back = smo((p - hit - TOUCH_HOLD) / (1 - hit - TOUCH_HOLD));
    const out = p < hit ? smo(p / hit) : 1 - back;
    const from = strong ? 0.55 : 0.25;
    const strike = p < hit ? smo((p / hit - from) / (1 - from)) : 1 - back;
    const wind = strong ? smo(p / (hit * from)) * (1 - strike) : 0;
    w.half = strong ? 0 : 1 - smo((p - 0.88) / 0.12);
    w.raise = RAISE_STRONG * wind;
    switch (gest.name) {
      case "poke":
        w.lunge = strike;
        w.lean = out;
        break;
      case "bite": {
        // a nibble at the edge: the jaw opens on the way and shuts at the touch; a strong one snaps a second time
        w.lunge = strike;
        w.lean = out;
        const second = strong && p > hit + 0.08 && p < hit + 0.24 ? Math.sin(((p - hit - 0.08) / 0.16) * Math.PI) : 0;
        w.jaw = p < hit ? BITE_OPEN * smo(p / (hit * 0.8)) : BITE_OPEN * second;
        break;
      }
      case "nudge":
        // it takes the edge of a block in its teeth and draws it half out as the head goes back
        w.lunge = strike;
        w.lean = out;
        w.jaw = p < hit ? BITE_OPEN * 0.8 * smo(p / (hit * 0.8)) : 0;
        break;
      case "smoke":
        // the head raised at the building, and a thick smoke from the nostrils at the touch
        w.raise += RAISE_SMOKE * out;
        break;
      case "claw":
        // the paw lifted with its one claw put out, and the claw brought down onto the building
        w.talon = p < hit ? smo(p / (hit * 0.6)) : 1 - back;
        w.paw = out;
        w.strike = strike;
        w.lean = out;
        break;
      case "paw":
        // the paw drawn back and up, and pushed flat against the building as if to push it over
        w.paw = out;
        w.strike = strike;
        w.lean = out;
        break;
    }
    return w;
  };

  /**
   * the right front paw reaching for the point of a gesture (the paw is not put on the ground then): the leg as it stood on the ground eased into the leg solved for the goal, and turned
   * to it about the shoulder. the tip (of the paw, or of its one claw) goes to the point in the strike; before it, it is drawn back toward the body and up
   */
  const reachPaw = (L: LegRig): void => {
    const w = gp.paw;
    if (w < 1e-3) {
      L.j[0].rotation.y = 0;
      return;
    }
    const was = [L.j[0].rotation.z, L.j[1].rotation.z, L.j[2].rotation.z];
    const par = L.j[0].parent as THREE.Object3D;
    par.updateWorldMatrix(true, false);
    const Sc = root.scale.x;
    goalUp.set(-Math.cos(yaw + turnNow) * PAW_BACK * Sc, PAW_UP * Sc, Math.sin(yaw + turnNow) * PAW_BACK * Sc);
    goalW.copy(aimAt).addScaledVector(goalUp, 1 - gp.strike);
    par.worldToLocal(goalW);
    const S = L.P[0];
    const rx = goalW.x - S.x;
    const ry = goalW.y - S.y;
    const rz = goalW.z - S.z;
    // the leg lies in a plane a little out from the shoulder (the wrist is further out than the shoulder): it turns about the vertical so that plane passes through the goal
    const z0 = L.P[2].z - S.z;
    const xp = Math.sqrt(Math.max(rx * rx + rz * rz - z0 * z0, 0.01));
    const turn = Math.atan2(z0, xp) - Math.atan2(rz, rx);
    const claw = outTo.name === "claw";
    const pitch = claw ? CLAW_PITCH : PAW_PITCH;
    const tip = claw ? CLAW_TIP : PAW_TIP;
    legIK(L, 0, 0, 0, fpitch, { x: xp - tip * Math.cos(pitch), y: ry - tip * Math.sin(pitch), paw: pitch });
    L.j.forEach((j, i) => {
      if (i < 3) j.rotation.z = was[i] + (j.rotation.z - was[i]) * w;
    });
    L.j[0].rotation.y = turn * w;
  };

  const apply = (nowMs: number, t: number, dt: number, night: number, quiet: boolean): void => {
    const snap = snapNext;
    const k = (0.8 + 0.2 * Math.sin(t * 1.7)) * (1 + 1.3 * night);
    for (const m of rig.look.glows) m.emissiveIntensity = (m.userData.base as number) * k;
    rig.look.body.emissiveIntensity = night * (0.2 + 0.05 * Math.sin(t * 1.25));
    for (const h of rig.halos) {
      const s = (h.userData.s as number) * (0.7 + 0.5 * night) * (0.9 + 0.1 * Math.sin(t * 1.7));
      h.scale.set(s, s, s);
    }
    rig.look.haloMaterial.opacity = 0.28 + 0.55 * night;
    if (!quiet) {
      stT += dt;
      // the touch of a gesture comes once, at its moment (the smoke of a smoke is let out then)
      // (the short fire has two: the flame on the blocks, and their fall)
      for (const touch of gest?.touches ?? []) {
        if (touch.done || stT < touch.at) continue;
        touch.done = true;
        if (gest?.name === "smoke") puffAt = t;
        touch.call?.();
      }
      // a gesture ends lying, and the dragon lies on, held
      if (isDeed(state) && stT > stDur) {
        enter("lie");
        auto = false;
      } else if ((auto || pending) && stT > stDur) {
        if (pending && state === WAKE_STATE) {
          const plan = pending;
          pending = null;
          startHop(plan);
        } else enter(followsOf(state, rng, o.leaves ?? false));
      }
    }
    // the parts of a gesture follow its moment (put at once with the pose)
    const gw = gestureGoals();
    // with no gesture (it ended, or an answer cut it short) the parts go back more slowly, so a cut is no jump
    const gk = snap ? 1 : Math.min(1, dt * (gest ? GESTURE_EASE : GESTURE_BACK));
    for (const key of Object.keys(gp) as (keyof typeof gp)[]) gp[key] = ease(gp[key], gw[key], gk);
    let fx = 0;
    let fy = 0;
    let fz = 0;
    let fp = 0;
    let flying = false;
    let glide = false;
    let per = 0.95;
    let amp = 1;
    let pose: PoseName = STATES[state].pose;
    let wOver: Wings | null = null;
    let extraYaw = 0;
    const tau = stT;
    const fl = flightOf(tau);
    if (fl) {
      const f = fl.frame;
      pose = f.pose;
      fx = f.fx;
      fy = f.fy;
      fz = f.fz;
      fp = f.fp;
      flying = f.flying;
      glide = f.glide;
      per = f.per;
      amp = f.amp;
      wOver = f.wOver;
      extraYaw = fl.yaw;
      if (state === "hop" && hopC) yaw += wrap(hopC.yaw - yaw) * Math.min(1, dt * TURN_EASE);
      if (f.end === "gone") enter("gone");
      else if (f.end === "arrive") enter("arrive");
      else if (f.end === "alert") {
        if (state === "hop") {
          fx = 0;
          fy = 0;
          fz = 0;
          fp = 0;
          finishHop();
        }
        pose = "up";
        enter("alert");
      }
    } else if (state === "stretch") pose = tau > 0.2 && tau < 6.4 ? "stand" : "up";
    // in a gesture the body creeps forward over its paws to what it touches (the paws stay where they stood, as on the ground of a flight), and back
    if (!fl) fx += outTo.lean * gp.lean;
    if (state !== "hop" && !fl) yaw += wrap(restYaw - yaw) * (snap ? 1 : Math.min(1, dt * REST_TURN));
    if (snap && state !== "hop") yaw = restYaw;
    let gy = 0;
    let gx = 0;
    if (state === "hop" && hopC && tau > 3.8 + hopC.Tc * 0.5) {
      gy = hopC.H;
      gx = hopC.D;
    }
    const fyG = fy - gy;
    const fxG = fx - gx;
    // the beat of the wings: down with the wing open and carried forward, up with the hand bent
    let u2 = 0;
    let a2 = 0;
    let fo2 = 0;
    let bob = 0;
    if (flying && !glide) {
      fph += dt / per;
      u2 = fph % 1;
      if (u2 < 0.6) {
        const q2 = smo(u2 / 0.6);
        a2 = -0.5 + q2;
        fo2 = Math.sin((Math.PI * u2) / 0.6) * 0.6;
      } else {
        const q2 = smo((u2 - 0.6) / 0.4);
        a2 = 0.5 - q2;
        fo2 = -Math.sin(Math.PI * q2) * 0.2;
      }
      a2 *= amp;
      bob = 0.4 * Math.sin(Math.PI * 2 * u2 + 2);
    }
    root.visible = isPresent && state !== "gone";
    fpitch = snap ? fp : ease(fpitch, fp, Math.min(1, dt * TURN_EASE));
    const Sc0 = root.scale.x;
    // a gesture of the paw turns the body a little to put the point on the line of its right front paw (the dragon that watches: the head then stays clear of the paw)
    turnNow = outTo.turn * gp.paw;
    const yawT = yaw + turnNow;
    root.position.set(base.x + (fx * Math.cos(yawT) + fz * Math.sin(yawT)) * Sc0, base.y + (fy + bob) * Sc0, base.z + (-fx * Math.sin(yawT) + fz * Math.cos(yawT)) * Sc0);
    root.rotation.y = yawT + extraYaw;
    root.rotation.z = fpitch;
    const S = STATES[state];
    const PZ = POSE[pose];
    poseNow = pose;
    const quick = pose === "crouch" || pose === "fly" || pose === "flare";
    const sp = snap ? 1 : Math.min(1, dt * (quick ? 3.4 : 1.5));
    const wt = wOver ?? S.w;
    const wsp = snap ? 1 : Math.min(1, dt * (wOver || flying ? 7 : 1.5));
    cur.eye = ease(cur.eye, S.eye, snap ? 1 : Math.min(1, dt * 1.2));
    for (let i = 0; i < 3; i++) cur.w[i] = ease(cur.w[i], wt[i], wsp);
    // the body: the links go to their places in the pose; the tail sways in a wave, and in flight a wave runs along the back from the chest to the tail and the head
    const ta = 0.35 * (state === "sleep" ? 0.15 : state === "lie" || isDeed(state) ? 1.5 : 1) * (flying ? 0.5 : 1);
    // a gesture puts the head out toward what it touches, the neck stretching over its last links: what it added last frame is taken off before the links ease on, and put on again
    // the dragon that watches rests with its head risen over the ground, lying and in all it does at the building (the tower's lies with its chin down)
    const resting = o.watcher !== undefined && (state === "lie" || isDeed(state));
    rise = ease(rise, resting ? REST_RISE : 0, snap ? 1 : Math.min(1, dt * 2));
    const lunge = outTo.lunge * gp.lunge;
    if (lunge > 1e-4) {
      root.updateMatrixWorld(true);
      lungeDir.copy(aimAt);
      restHead.copy(POSE.lie.hp);
      restHead.y += rise;
      root.worldToLocal(lungeDir).sub(restHead).normalize().multiplyScalar(lunge);
    } else lungeDir.set(0, 0, 0);
    // lying, the dragon that watches something higher than its head tilts up to raises its head on its neck as well (the tall house at the end: the head clears the fence of the yard)
    lift = ease(lift, liftWant, snap ? 1 : Math.min(1, dt * 2));
    lungeDir.y += lift + rise + clear;
    // the paw out: the head drawn up, back and aside from it
    if (o.watcher) lungeDir.addScaledVector(PAW_HEAD, gp.paw);
    // the neck links pitched up to the slope of the lift, so the raised neck is one line (only the dragon that watches lifts its head)
    if (o.watcher) neckTilt.setFromAxisAngle(ZED, Math.atan2(lungeDir.y, NECK_SPAN));
    links.forEach((g, i) => {
      tv.copy(PZ.p[i]);
      if (i < 9) tv.z += Math.sin(t * 0.9 - i * 0.5) * ta * (1 - i / 9);
      if (flying && !glide) {
        const dk = Math.abs(i - FRONT_LINK);
        tv.y += 0.3 * Math.sin(Math.PI * 2 * u2 + 2 - dk * 0.33) * Math.min(1, dk / 8);
      }
      g.position.sub(linkAdd[i]).lerp(tv, sp);
      linkAdd[i].copy(lungeDir).multiplyScalar(i < NECK_FROM ? 0 : (i - NECK_FROM + 1) / (NSEG - NECK_FROM + 1));
      g.position.add(linkAdd[i]);
      // the tilt it added last frame is taken off before the link eases on to the pose, and the new one put on
      g.quaternion.premultiply(untilt.copy(linkTilt[i]).invert());
      g.quaternion.slerp(PZ.q[i], sp);
      if (o.watcher && i >= NECK_FROM) linkTilt[i].copy(neckTilt);
      g.quaternion.premultiply(linkTilt[i]);
    });
    rig.headComp.position.sub(headAdd).lerp(PZ.hp, sp);
    headAdd.copy(lungeDir);
    rig.headComp.position.add(headAdd);
    rig.headComp.quaternion.slerp(PZ.hq, sp);
    // the legs
    cur.tuck = ease(cur.tuck, state === "sleep" ? 1 : 0, snap ? 1 : Math.min(1, dt * 1.3));
    const lf = SF.position.y - sfRest.y;
    const lb = SB.position.y - sbRest.y;
    const sn = Math.sin(fpitch);
    const slide = Math.abs(fxG) < 9 ? -fxG : 0;
    const LF = lf + fyG + bob + 3.6 * sn;
    const LB = lb + fyG + bob - 3.3 * sn;
    // below the ground it has left, the legs are drawn up and do not reach for ground that is higher than the dragon
    const below = smo((-fyG - 0.4) / 1.2);
    cur.airF = ease(cur.airF, Math.max(below, smo((LF - 2.5) / 1.6)), snap ? 1 : Math.min(1, dt * 9));
    cur.airB = ease(cur.airB, Math.max(below, smo((LB - 4.1) / 1.8)), snap ? 1 : Math.min(1, dt * 9));
    // the foot is put on the ground by where it is: the pitch of the body lifts or lowers the foot by its distance along the body, not only the hip's
    // (the prototype counted the hip's, and a foot 1.5 units from its hip sank 0.3 into the ground in the push of the take-off)
    const dxF = -4.2 * clamp01(lf / 2.3) - TUCK_FRONT * cur.tuck + slide;
    const dxB = -0.6 * clamp01(lb / 2.6) + TUCK_BACK * cur.tuck + slide;
    // a leg is given no ground that is up above its hip: when the body has gone below the ground, the legs hang as they are and are drawn up
    // (and the body lifts with each beat of the wings, `rig.body.position.y`, which the legs follow)
    const lifted = fyG + bob + rig.body.position.y;
    // the trunk is turned a little about the vertical by the pose, so the left foot and the right are not the same distance along the body: each is put by its own
    const yawF = 2 * Math.atan2(SF.quaternion.y, SF.quaternion.w);
    const yawB = 2 * Math.atan2(SB.quaternion.y, SB.quaternion.w);
    const groundWorld = base.y + gy * root.scale.x;
    for (const L of rig.legs) {
      const foot = L.P[L.P.length - 1];
      const turn = L.front ? yawF : yawB;
      const along = ((foot.x + (L.front ? dxF : dxB)) * Math.cos(turn) + foot.z * Math.sin(turn)) * sn;
      const dx = L.front ? dxF : dxB;
      const air = L.front ? cur.airF : cur.airB;
      const lift = Math.max((L.front ? lf : lb) + lifted + along, LEAST_LIFT);
      let reach = legIK(L, lift, dx, air, fpitch);
      // a paw that is reached and not drawn up is put on the ground by where its sole is: the sole is measured and the leg is solved again with the error taken out,
      // a few times (a paw that is in the ground is always taken out of it, whatever the leg's reach)
      let given = lift;
      for (let n = 0; n < SOLVES && air < 0.5; n++) {
        const miss = (soleLow(L) - groundWorld) / root.scale.x;
        if (Math.abs(miss) <= CLOSE || (reach > 1 && miss > 0)) break;
        given = Math.max(given + Math.max(-MOST_MISS, Math.min(MOST_MISS, miss)), LEAST_LIFT);
        reach = legIK(L, given, dx, air, fpitch);
      }
      // a paw that is still in the ground (the leg is on its way up and not far enough) is drawn up further until it is out
      let drawn = air;
      for (let n = 0; n < TUCKS && drawn < 1 && soleLow(L) < groundWorld - CLOSE * root.scale.x; n++) {
        drawn += (1 - drawn) * 0.5;
        reach = legIK(L, given, dx, drawn, fpitch);
      }
      if (L === rig.legs[0]) reachPaw(L);
      if (L.front) reachF = reach;
      else reachB = reach;
    }
    groundNow = groundWorld;
    // where it looks: on guard, standing and lying at the camera, looking about to the sides and the sky in turn, asleep and in flight ahead
    let wantY = 0;
    let wantP = 0;
    let wantJ = 0;
    let camY = 0;
    let camP = 0;
    let camLow = 0;
    // a gesture looks at the point it touches; with less motion the one frame of a gesture has the head turned to it
    const aim = gest ? aimAt : (stillAim ?? watched);
    if (aim) {
      root.updateMatrixWorld(true);
      rig.headComp.getWorldPosition(hp);
      root.worldToLocal(hp);
      cl.copy(aim);
      root.worldToLocal(cl);
      camY = Math.atan2(-(cl.z - hp.z), cl.x - hp.x);
      camP = Math.atan2(cl.y - hp.y, Math.hypot(cl.x - hp.x, cl.z - hp.z));
      // the lift is wanted by the head where it is without the lift (raised, it would want less and sink again)
      camLow = Math.atan2(cl.y - hp.y + lift, Math.hypot(cl.x - hp.x, cl.z - hp.z));
    }
    const gesturing = isDeed(state);
    liftWant = 0;
    if (state === "alert" || state === "stand") wantY = Math.max(-0.6, Math.min(0.6, camY));
    else if (state === "lie" || gesturing) {
      const turn = o.watcher?.turn ?? LIE_TURN;
      wantY = Math.max(-turn, Math.min(turn, camY));
      // the dragon that watches tilts its head to what it watches too (the tower's lies with its head level)
      if (o.watcher && aim) wantP = Math.max(-o.watcher.tilt, Math.min(o.watcher.tilt, camP));
      // the wind-up of a strong gesture of the head raises it: it does not look down at its point meanwhile (its risen head would look down, and the raise would not be seen). in a
      // gesture of the paw the head is drawn up and away already, and looks down at the paw (its horns, raised, would come down at the paw drawn back)
      if (o.watcher && gest && gest.name !== "claw" && gest.name !== "paw") wantP *= 1 - Math.min(1, gp.raise / RAISE_STRONG);
      if (o.watcher && aim && !gesturing) liftWant = Math.min(LIFT_MOST, Math.max(0, camLow - o.watcher.tilt) * LIFT_PER);
    } else if (state === "look") {
      const ph = stT % 11;
      if (ph < 3) wantY = -LOOK_SIDE;
      else if (ph < 6) wantY = LOOK_SIDE;
      else if (ph < 9) {
        wantY = 0.25;
        wantP = 0.45;
      } else wantY = 0;
    } else if (state === "stretch") {
      wantP = 0.3;
      wantJ = stT > 2.2 && stT < 5 ? 0.5 : 0;
    } else if (state === "arrive" && pose === "flare") wantP = -0.3;
    // the fire: a breath in with the head raised, then out, straight or with the head swept from side to side
    firing = false;
    let yr = 1.6;
    if (state === "fire" || state === "fire2") {
      firing = !quiet && stT > FIRE_FROM && stT < FIRE_TO;
      wantP = stT < FIRE_FROM ? 0.32 : stT < FIRE_TO ? -0.1 : 0;
      wantJ = stT < FIRE_FROM ? 0.18 : stT < FIRE_TO + 0.1 ? 0.62 : 0;
      if (state === "fire2") {
        yr = 5;
        wantY = stT < FIRE_FROM ? -0.7 : stT < FIRE_TO ? -0.7 * Math.cos(((stT - FIRE_FROM) / 2.8) * Math.PI * 2) : 0;
      }
    }
    // the short fire: the jaw a little open as it breathes in, wide in the flame, and the head up or down to the blocks further than it tilts to watch
    const burning = state === BURN && gest !== null;
    if (burning) {
      firing = !quiet && stT > BURN_FROM && stT < BURN_TO;
      wantJ = stT < BURN_FROM ? 0.18 : stT < BURN_TO + 0.1 ? 0.62 : 0;
      if (aim) wantP = Math.max(-BURN_PITCH, Math.min(BURN_PITCH, camP));
    }
    // a gesture turns the head to its point quickly, a strong one the quicker
    const turnPace = gesturing ? (gest?.strength === "strong" ? 9 : 5) : 0;
    cur.yaw = ease(cur.yaw, wantY, snap ? 1 : Math.min(1, dt * Math.max(yr, turnPace)));
    cur.pitch = ease(cur.pitch, wantP, snap ? 1 : Math.min(1, dt * (firing ? 5 : Math.max(1.4, turnPace))));
    cur.jaw = ease(cur.jaw, wantJ, snap ? 1 : Math.min(1, dt * (firing ? 8 : 2.5)));
    rig.headYaw.rotation.y = cur.yaw;
    rig.head.rotation.z = cur.pitch + gp.raise;
    const on = firing && cur.jaw > JAW_FIRING;
    // the flame of the short fire is drawn over the walls it goes through, bigger, till its last block is out
    if (burning) burnFlame = true;
    else if (burnFlame && flame.alive() === 0) burnFlame = false;
    flame.over(burnFlame);
    if (on || flame.alive() > 0 || flame.light.intensity > 0) {
      if (on) {
        root.updateMatrixWorld(true);
        mouth.copy(MOUTH);
        rig.head.localToWorld(mouth);
        root.worldToLocal(mouth);
        ahead.copy(MOUTH_AHEAD);
        rig.head.localToWorld(ahead);
        root.worldToLocal(ahead);
        ahead.sub(mouth).normalize();
        if (burning) {
          // the short fire goes straight at the blocks it chips, as fast as brings its blocks to a stop about there
          flameTo.copy(aimAt);
          root.worldToLocal(flameTo);
          flameTo.y += BURN_ARC;
          burnSpeed = Math.max(1, Math.min(BURN_SPEED_MOST, flameTo.distanceTo(mouth) * BURN_SPEED_PER));
          ahead.copy(flameTo).sub(mouth).normalize();
        }
      }
      flame.step(dt, on, mouth, ahead, root.scale.x, burning ? burnSpeed : 1, burnFlame ? BURN_BIG : 1);
    }
    // the lamp of the fire of the dragon that watches is in the world only while it burns (else it is counted in the shader of every thing and lights every pixel though it is dark);
    // the world made the shaders with it lit ahead (guest.ts, `lamps`)
    if (o.watcher) flame.light.visible = on || flame.alive() > 0;
    // the breath: slower and deeper in sleep
    const bs = state === "sleep" ? 0.7 : 1.25;
    const br = Math.sin(t * bs);
    const ba = state === "sleep" ? 1.6 : 1;
    rig.body.scale.set(1, 1 + br * 0.012 * ba, 1 + br * 0.02 * ba);
    rig.tailTip.rotation.z = Math.sin(t * 1.1) * 0.3;
    // the wings: each state has its own place for them; in flight, down with the wing open and carried forward, up with the hand bent; the stretch has three beats
    const live = (1 - Math.min(1, cur.w[2] / 2)) * (flying ? 0 : 1);
    let sh = Math.sin(t * 0.9) * 0.045 * live + cur.w[0];
    let fold = Math.sin(t * 0.9 - 1.1) * 0.06 * live + cur.w[2];
    let sweep = 0;
    let gb = 0;
    if (flying) {
      if (glide) sh += 0.12;
      else {
        sh += a2;
        fold += fo2;
        sweep = -a2 * 0.22;
      }
      flapT = -1;
    }
    if (flapT === -2 && Math.abs(cur.w[0]) < 0.08 && cur.w[2] < 0.15 && stT > 1.4) flapT = nowMs;
    if (flapT > 0 && nowMs < flapT) flapT = -1;
    if (flapT > 0) {
      const ft = (nowMs - flapT) / 1000;
      const Pp = 1.15;
      const N = 3;
      if (ft > Pp * N + 0.7) flapT = -1;
      else {
        let env = Math.min(1, ft / 0.35) * Math.min(1, Math.max(0, (Pp * N + 0.7 - ft) / 0.7));
        env = env * env * (3 - 2 * env);
        const u = (ft / Pp) % 1;
        let a: number;
        let fo: number;
        if (ft >= Pp * N) {
          a = 0;
          fo = 0.1;
        } else if (u < 0.62) {
          let q = u / 0.62;
          q = q * q * (3 - 2 * q);
          a = -0.42 + q * 0.84;
          fo = Math.sin(Math.PI * Math.min(1, u / 0.62)) * 0.62;
        } else {
          let q = (u - 0.62) / 0.38;
          q = q * q * (3 - 2 * q);
          a = 0.42 - q * 0.84;
          fo = -Math.sin(Math.PI * q) * 0.2;
        }
        sh += a * env;
        fold += fo * env;
        gb = -a * env * 0.35;
      }
    }
    // in sleep the open wing sinks and is replaced by the one folded along the side, under the shrinking of the open one
    // (the open wing stays where it lay, so its tip does not swing out through the logs of the rim on its way down; it is shrunk away in place)
    const wfT = state === "sleep" && stT > WING_FOLD_AFTER ? 1 : 0;
    wf = snap ? wfT : ease(wf, wfT, Math.min(1, dt * 1.6));
    const os = 1 - 0.62 * smo(wf * 2);
    const fs = 0.45 + 0.55 * smo(wf * 2 - 1);
    for (const w of rig.wings) {
      w.g.rotation.x = -w.s * sh;
      w.g.rotation.y = w.s * (sh * 0.22 * live + cur.w[1] + sweep);
      w.hand.quaternion.setFromAxisAngle(w.axis, w.sg * fold);
      w.g.visible = wf < 0.5;
      w.g.scale.setScalar(os);
      w.f.visible = wf >= 0.5;
      w.f.scale.setScalar(fs);
    }
    rig.body.position.y += (gb - rig.body.position.y) * Math.min(1, dt * 6);
    rig.jaw.rotation.z = -Math.max(0, Math.sin(t * bs)) * 0.03 - cur.jaw - gp.jaw;
    let shut = cur.eye > 0.5;
    if (nowMs > blinkAt) {
      shut = true;
      if (nowMs > blinkAt + BLINK_HOLD) blinkAt = nowMs + BLINK_GAP + rng() * BLINK_SPREAD;
    }
    // a lazy gesture has the eyes half shut: the lids cover the upper half of the eyes
    const half = !shut && gp.half > 0.5;
    rig.lids.forEach((l, i) => {
      l.visible = shut || half;
      l.scale.y = half ? 0.5 : 1;
      l.position.y = lidRest[i] + (half ? LID_HALF : 0);
    });
    lidsNow = shut ? 1 : half ? 0.5 : 0;
    // the one claw is put out from its root for a gesture of the claw, and else hidden in it
    rig.talon.scale.setScalar(Math.max(TALON_HIDDEN, gp.talon));
    const sk = state === "sleep" ? 0.5 : 1;
    // a breath of smoke: thicker and back, over its seconds; a frame of stillness holds it at its thickest, so the one frame drawn shows it
    const pt = t - puffAt;
    const gain = puffAt < 0 ? 1 : quiet ? 1 + PUFF_GAIN : pt < 0 || pt >= PUFF ? 1 : 1 + PUFF_GAIN * Math.sin((Math.PI * pt) / PUFF);
    if (puffAt >= 0 && !quiet && (pt < 0 || pt >= PUFF)) puffAt = -1;
    rig.smoke.forEach((s, i) => {
      const p = (t * 0.22 * sk + (s.userData.ph as number)) % 1;
      const side = i % 2 ? 1 : -1;
      s.position.set(4 + p * 0.9, 0.4 + p * 2.6, 0.4 * side + Math.sin(p * 6 + i) * 0.25);
      const sc = (0.8 + p * 1.6) * (1 + 0.35 * (gain - 1));
      s.scale.set(sc, sc, sc);
      (s.material as THREE.MeshBasicMaterial).opacity = Math.min(1, 0.16 * gain * (1 - p) * (p < 0.1 ? p * 10 : 1));
    });
    if (o.watcher && root.visible) keepChinUp(dt, snap);
    snapNext = false;
  };

  /**
   * the dragon that watches never puts its head in the ground: the lowest corner of the boxes of the head and the jaw is measured, and what is under `CHIN_CLEAR` over the ground is
   * lifted at once (the head and the neck, as the lift of the head does), and kept in `clear`; with room under it, `clear` is let down slowly, so the head sinks back smoothly
   */
  const keepChinUp = (dt: number, snap: boolean): void => {
    const hb = partBox(root, rig.head);
    const jb = partBox(root, rig.jaw);
    if (!hb || !jb) return;
    const Sc = root.scale.x;
    root.updateMatrixWorld(true);
    const low = Math.min(lowestOf(hb, rig.head), lowestOf(jb, rig.jaw));
    const miss = (groundNow + CHIN_CLEAR * Sc - low) / Sc;
    if (miss > 0) {
      clear += miss;
      rig.headComp.position.y += miss;
      headAdd.y += miss;
      links.forEach((g, i) => {
        if (i < NECK_FROM) return;
        const k = (i - NECK_FROM + 1) / (NSEG - NECK_FROM + 1);
        g.position.y += miss * k;
        linkAdd[i].y += miss * k;
      });
      chinOver = low + miss * Sc - groundNow;
    } else {
      clear = snap ? Math.max(0, clear + miss) : Math.max(0, clear - Math.min(-miss, dt * CLEAR_EASE));
      chinOver = low - groundNow;
    }
  };

  /** with less motion, or a clock that stands: the dragon sits on guard, and what was in the air is down at once */
  const settle = (t: number, night: number): void => {
    if (hopC) {
      // the flight is done in one move along the way it was to go
      yaw = hopC.yaw;
      finishHop();
    }
    pending = null;
    flapT = -1;
    fph = 0;
    // away stays away (it is the guest's to bring it back), and the dragon that watches lies on; anything else that was moving sits down where it is
    if (!keeps(state)) {
      state = "alert";
      stT = 0;
      listener?.("alert");
    }
    snapNext = true;
    apply(Math.max(1, t * 1000), t, 0, night, true);
    flame.clear();
    burnFlame = false;
    flame.over(false);
    if (o.watcher) flame.light.visible = false;
    calm = true;
  };

  /** the steps of a sheet, 60 a second, the clock that of the frames and what has been run already */
  const STEP = 1 / 60;
  const REST_SETTLE = 8;
  const steps = (span: number, offset: number): void => {
    let at = 0;
    while (at < span) {
      const dt = Math.min(STEP, span - at);
      at += dt;
      const time = seen.time + offset + at;
      apply(Math.max(1, time * 1000), time, dt, seen.night, false);
    }
  };
  /** runs the change, and says how many seconds of the clock it ran */
  const run = (name: StateName, tau: number, how: RunHow): number => {
    hopC = null;
    pending = null;
    auto = false;
    held = false;
    flapT = -1;
    snapNext = true;
    skew = 0;
    let used = 0;
    // the state it comes from is rested in until the pose, the wings and the legs have settled in it: the change then begins from a dragon that was already so
    if (how.from) {
      enter(how.from);
      steps(REST_SETTLE, 0);
      used = REST_SETTLE;
    }
    if (how.hop) startHop(how.hop);
    else {
      if (how.circle) circleC = how.circle;
      enter(name);
    }
    steps(tau, used);
    return used + tau;
  };

  const dragon: Dragon = {
    root,
    rig,
    flame,
    state: () => state,
    set(name) {
      if (name === "auto") {
        auto = true;
        listener?.(state);
        return;
      }
      if (state === "gone" && name !== "arrive") name = "arrive";
      else if (name === "arrive" && state !== "gone") return;
      if (name === "leave" && state === "leave") return;
      auto = !HELD.includes(name);
      enter(name);
    },
    hop(plan) {
      if (state === "hop" || state === "leave" || state === "arrive" || state === "gone" || state === "circle") return false;
      if (state === "sleep") {
        pending = plan;
        auto = true;
        enter(WAKE_STATE);
        return true;
      }
      startHop(plan);
      return true;
    },
    comeBack(circle) {
      if (state !== "gone") return false;
      auto = true;
      if (circle) {
        circleC = circle;
        enter("circle");
      } else enter("arrive");
      return true;
    },
    place(at, turn, scale) {
      base.copy(at);
      root.position.copy(at);
      yaw = turn;
      restYaw = turn;
      root.rotation.y = turn;
      root.scale.setScalar(scale);
      snapNext = true;
    },
    face(turn) {
      restYaw = turn;
    },
    gesture(name, strength, at, touched) {
      if (!o.watcher || (state !== "lie" && !isDeed(state))) return false;
      if (calm) {
        // less motion, or a clock that stands: no gesture, its cause in the one frame drawn (the head turned to the point, a thick smoke), and its touch at once
        stillAim = at.clone();
        puffAt = seen.time + skew;
        calm = false;
        touched?.();
        return true;
      }
      // how far the head (from its joint as it lies, with the nose in front of it) or the paw (from the shoulder, the leg and the paw at their longest) is from the point, and so how far
      // the neck stretches and the body creeps forward to it
      root.updateMatrixWorld(true);
      cl.copy(at);
      root.worldToLocal(cl);
      cl.x -= outTo.lean * gp.lean;
      let lunge = 0;
      let lean = 0;
      let turn = 0;
      if (name === "claw" || name === "paw") {
        const L = rig.legs[0];
        const most = L.len[0] + L.len[1] + (name === "claw" ? CLAW_TIP : PAW_TIP);
        // the body turns about its middle so the point comes onto the line of the paw (as far out to the side as its wrist), not in front of the nose: the head keeps clear of it
        const far = Math.hypot(cl.x, cl.z);
        const side = L.P[2].z;
        if (far > side + 1) {
          turn = Math.max(-PAW_TURN_MOST, Math.min(PAW_TURN_MOST, Math.asin(side / far) - (Math.atan2(cl.z, cl.x) - turnNow)));
          cl.set(Math.sqrt(far * far - side * side), cl.y, side);
        }
        lean = Math.min(LEAN_MOST, Math.max(0, cl.distanceTo(L.P[0]) - most * PAW_REACH));
      } else if (name !== "smoke") {
        const need = Math.max(0, cl.distanceTo(restLie()) - NOSE);
        lunge = Math.min(LUNGE_MOST, need);
        lean = Math.min(LEAN_MOST, need - lunge);
      }
      aimAt.copy(at);
      outTo.lunge = lunge;
      outTo.lean = lean;
      outTo.name = name;
      // (another gesture leaves the turn of the last paw as it was: it eases back with the paw, with no jump)
      if (name === "claw" || name === "paw") outTo.turn = turn;
      gest = { name, strength, touches: [{ at: GESTURE_LASTS[strength] * TOUCH_AT[strength], call: touched, done: false }], len: GESTURE_LASTS[strength] };
      stillAim = null;
      auto = false;
      enter(name);
      return true;
    },
    burn(at, scorched, crumbled) {
      if (!o.watcher || (state !== "lie" && !isDeed(state))) return false;
      if (calm) {
        // less motion: no fire, its cause in the one frame drawn (the head turned to the blocks, a thick smoke), and the blocks scorched and fallen at once
        stillAim = at.clone();
        puffAt = seen.time + skew;
        calm = false;
        scorched?.();
        crumbled?.();
        return true;
      }
      // the neck put out toward the blocks, and the body crept forward, only so far as leaves the rest to the flame
      root.updateMatrixWorld(true);
      cl.copy(at);
      root.worldToLocal(cl);
      cl.x -= outTo.lean * gp.lean;
      const need = Math.max(0, cl.distanceTo(restLie()) - NOSE - BURN_GAP);
      aimAt.copy(at);
      outTo.lunge = Math.min(LUNGE_MOST, need);
      outTo.lean = Math.min(LEAN_MOST / 2, need - outTo.lunge);
      outTo.name = "smoke";
      burnSpeed = 1;
      gest = {
        name: BURN,
        strength: "strong",
        touches: [
          { at: BURN_SCORCH, call: scorched, done: false },
          { at: BURN_CRUMBLE, call: crumbled, done: false },
        ],
        len: BURN_LASTS,
      };
      stillAim = null;
      auto = false;
      enter(BURN);
      return true;
    },
    calm() {
      if (!isDeed(state)) return;
      enter("lie");
      auto = false;
    },
    watch(at) {
      watched = at;
      stillAim = null;
      // a still dragon that watches turns its head to the new point in the one frame drawn next (the tower's is told the camera every frame and stays as it sat)
      if (o.watcher) calm = false;
    },
    puff() {
      puffAt = seen.time + skew;
      calm = false;
    },
    onState(call) {
      listener = call;
    },
    stay(on) {
      auto = !on;
    },
    present(on) {
      isPresent = on;
      root.visible = on && state !== "gone";
    },
    isPresent: () => isPresent,
    snap() {
      snapNext = true;
    },
    jump(name, tau, how) {
      run(name, tau, how ?? {});
      held = true;
    },
    play(name, tau, how) {
      // the clock of the dragon goes on from where the run left it, so that its wing beats and its breath do not start again
      skew = run(name, tau, how ?? {});
      held = false;
    },
    release() {
      held = false;
      auto = true;
    },
    advance(tick) {
      seen.time = tick.time;
      seen.night = tick.night;
      if (held) {
        // a held dragon keeps its pose and its fire: time does not pass in it, the pose is put at once each frame
        snapNext = true;
        apply(Math.max(1, (tick.time + skew) * 1000), tick.time + skew, 0, tick.night, false);
        return true;
      }
      if (tick.still) {
        // the first frame of the stillness (and each that finds it moved) is drawn, the rest are not
        if (calm && keeps(state)) return false;
        settle(tick.time, tick.night);
        return true;
      }
      calm = false;
      if (!isPresent) return false;
      apply(Math.max(1, (tick.time + skew) * 1000), tick.time + skew, tick.dt, tick.night, false);
      return true;
    },
    inspect: () => ({
      state,
      pose: poseNow,
      airFront: cur.airF,
      airBack: cur.airB,
      reachFront: reachF,
      reachBack: reachB,
      wingFold: wf,
      pitch: fpitch,
      firing,
      tau: stT,
      lids: lidsNow,
      talon: gp.talon,
      headPitch: rig.head.rotation.z,
      lean: outTo.lean * gp.lean,
      pawUp: (soleLow(rig.legs[0]) - groundNow) / root.scale.x,
      headAt: worldOf(rig.head, ZERO),
      lift,
      chinOver,
      // the group of the claw has its root at its middle (model.ts, `part`): the tip is the root's way to it
      talonTip: worldOf(rig.talon, TALON_REACH),
      talonRoot: worldOf(rig.talon, ZERO),
    }),
    dispose() {
      flame.dispose();
      rig.dispose();
      root.removeFromParent();
    },
  };
  return dragon;
}
