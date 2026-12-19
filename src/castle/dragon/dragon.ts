import * as THREE from "three";
import type { Tick } from "@/world/guest";
import { makeRng } from "@/world/rng";
import { Flame } from "./fire";
import { arriveFrame, circleFrame, hopFrame, leaveFrame, SHORTEST, wayTime, type FlightFrame } from "./flight";
import { SOLE_BACK, SOLE_FRONT, buildRig, type LegRig, type Rig } from "./model";
import { BACK_LINK, FRONT_LINK, POSE, frameOf, linkAt, spine, type PoseName } from "./spine";
import { STATES, followsOf, lastsOf, type StateName, type Wings } from "./states";
import { V } from "./voxel";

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
const TUCKS = 6;
const MOST_MISS = 3;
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
 */
export function legIK(L: LegRig, lift: number, dx: number, air: number, pitch: number): number {
  const P = L.P;
  const j = L.j;
  if (L.front) {
    const L1 = L.len[0];
    const L2 = L.len[1];
    let tx = P[2].x - P[0].x + dx;
    let ty = P[2].y - P[0].y - lift;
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
    let tp = -pitch;
    t1 = ease(t1, -2.0, air);
    t2 = ease(t2, -0.6, air);
    tp = ease(tp, -1.1 - pitch, air);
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
  let listener: ((n: StateName) => void) | null = null;
  const tv = new THREE.Vector3();
  const hp = new THREE.Vector3();
  const cl = new THREE.Vector3();
  const mouth = new THREE.Vector3();
  const ahead = new THREE.Vector3();

  const enter = (n: StateName): void => {
    state = n;
    stT = 0;
    stDur = lastsOf(n, rng);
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
      if ((auto || pending) && stT > stDur) {
        if (pending && state === WAKE_STATE) {
          const plan = pending;
          pending = null;
          startHop(plan);
        } else enter(followsOf(state, rng, o.leaves ?? false));
      }
    }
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
    root.position.set(base.x + (fx * Math.cos(yaw) + fz * Math.sin(yaw)) * Sc0, base.y + (fy + bob) * Sc0, base.z + (-fx * Math.sin(yaw) + fz * Math.cos(yaw)) * Sc0);
    root.rotation.y = yaw + extraYaw;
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
    const ta = 0.35 * (state === "sleep" ? 0.15 : state === "lie" ? 1.5 : 1) * (flying ? 0.5 : 1);
    links.forEach((g, i) => {
      tv.copy(PZ.p[i]);
      if (i < 9) tv.z += Math.sin(t * 0.9 - i * 0.5) * ta * (1 - i / 9);
      if (flying && !glide) {
        const dk = Math.abs(i - FRONT_LINK);
        tv.y += 0.3 * Math.sin(Math.PI * 2 * u2 + 2 - dk * 0.33) * Math.min(1, dk / 8);
      }
      g.position.lerp(tv, sp);
      g.quaternion.slerp(PZ.q[i], sp);
    });
    rig.headComp.position.lerp(PZ.hp, sp);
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
      if (L.front) reachF = reach;
      else reachB = reach;
    }
    // where it looks: on guard, standing and lying at the camera, looking about to the sides and the sky in turn, asleep and in flight ahead
    let wantY = 0;
    let wantP = 0;
    let wantJ = 0;
    let camY = 0;
    if (watched) {
      root.updateMatrixWorld(true);
      rig.headComp.getWorldPosition(hp);
      root.worldToLocal(hp);
      cl.copy(watched);
      root.worldToLocal(cl);
      camY = Math.atan2(-(cl.z - hp.z), cl.x - hp.x);
    }
    if (state === "alert" || state === "stand") wantY = Math.max(-0.6, Math.min(0.6, camY));
    else if (state === "lie") wantY = Math.max(-0.3, Math.min(0.3, camY));
    else if (state === "look") {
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
    cur.yaw = ease(cur.yaw, wantY, snap ? 1 : Math.min(1, dt * yr));
    cur.pitch = ease(cur.pitch, wantP, snap ? 1 : Math.min(1, dt * (firing ? 5 : 1.4)));
    cur.jaw = ease(cur.jaw, wantJ, snap ? 1 : Math.min(1, dt * (firing ? 8 : 2.5)));
    rig.headYaw.rotation.y = cur.yaw;
    rig.head.rotation.z = cur.pitch;
    const on = firing && cur.jaw > JAW_FIRING;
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
      }
      flame.step(dt, on, mouth, ahead, root.scale.x);
    }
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
    rig.jaw.rotation.z = -Math.max(0, Math.sin(t * bs)) * 0.03 - cur.jaw;
    let shut = cur.eye > 0.5;
    if (nowMs > blinkAt) {
      shut = true;
      if (nowMs > blinkAt + BLINK_HOLD) blinkAt = nowMs + BLINK_GAP + rng() * BLINK_SPREAD;
    }
    for (const l of rig.lids) l.visible = shut;
    const sk = state === "sleep" ? 0.5 : 1;
    rig.smoke.forEach((s, i) => {
      const p = (t * 0.22 * sk + (s.userData.ph as number)) % 1;
      const side = i % 2 ? 1 : -1;
      s.position.set(4 + p * 0.9, 0.4 + p * 2.6, 0.4 * side + Math.sin(p * 6 + i) * 0.25);
      const sc = 0.8 + p * 1.6;
      s.scale.set(sc, sc, sc);
      (s.material as THREE.MeshBasicMaterial).opacity = 0.16 * (1 - p) * (p < 0.1 ? p * 10 : 1);
    });
    snapNext = false;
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
    // away stays away (it is the guest's to bring it back); anything else that was moving sits down where it is
    if (state !== "alert" && state !== "gone") {
      state = "alert";
      stT = 0;
      listener?.("alert");
    }
    snapNext = true;
    apply(Math.max(1, t * 1000), t, 0, night, true);
    flame.clear();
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
    watch(at) {
      watched = at;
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
        if (calm && (state === "alert" || state === "gone")) return false;
        settle(tick.time, tick.night);
        return true;
      }
      calm = false;
      if (!isPresent) return false;
      apply(Math.max(1, (tick.time + skew) * 1000), tick.time + skew, tick.dt, tick.night, false);
      return true;
    },
    inspect: () => ({ state, pose: poseNow, airFront: cur.airF, airBack: cur.airB, reachFront: reachF, reachBack: reachB, wingFold: wf, pitch: fpitch, firing, tau: stT }),
    dispose() {
      flame.dispose();
      rig.dispose();
      root.removeFromParent();
    },
  };
  return dragon;
}
