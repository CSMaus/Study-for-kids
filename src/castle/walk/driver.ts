import type * as THREE from "three";
import type { Driver, DriverFrame } from "@/world/guest";
import { GROUND_TOP } from "@/world/vocabulary";
import { cameraOf, followBehind, glided, inside, newGlide, newRig, type Blocker, type CameraMode, type CameraView } from "./camera";
import { advance, type Session } from "./session";
import { CAMERA_DISTANCE, CAMERA_FARTHEST, CAMERA_NEAREST, CAMERA_NOTCH, FAR, FOV_TALL, FOV_WIDE, NEAR, THIRD_PERSON } from "./tuning";
import { type Intent } from "./walker";

/**
 * the camera of the walk, for the world's frame loop and for the stage of a room alike (the same `Driver`): each frame it takes what the child asked for (the keys held, the finger on the pad,
 * the look dragged, the run, the jump, the wheel), moves the child by it, and gives the camera of the frame (camera.ts): behind the hero, or in its head, with the near plane of the walk.
 * it keeps what the controls say in a `Control`, which the page's handlers write and the frame reads once.
 */

/** what the page's handlers write: the keys held and the pad as numbers from -1 to 1, the look dragged since the frame took it, the wish to stand up, to run, to jump, the wheel, the view asked for */
export type Control = {
  forward: number;
  right: number;
  turn: number;
  lookX: number;
  lookY: number;
  stand: boolean;
  /** the key of the run is held; the circle under the thumb is pushed to its edge */
  runKey: boolean;
  runStick: boolean;
  jump: boolean;
  jumped: boolean;
  /** the notches of the wheel since the frame took them: more is farther */
  zoom: number;
  view: CameraMode;
};

export const newControl = (): Control => ({ forward: 0, right: 0, turn: 0, lookX: 0, lookY: 0, stand: false, runKey: false, runStick: false, jump: false, jumped: false, zoom: 0, view: "first" });

/** what the page's handlers call to write a `Control` (they hold these and not the object, which only the driver reads) */
export type Controls = {
  /** the keys held: each axis from -1 to 1 */
  keys(forward: number, right: number, turn: number): void;
  /** the finger in the circle: the same */
  stick(forward: number, right: number): void;
  /** the hero runs while it is asked to: by the key of the run held, or by the circle pushed to its edge */
  run(on: boolean, by: "key" | "stick"): void;
  /** the look dragged, in pixels */
  look(dx: number, dy: number): void;
  stand(): void;
  /** the key or the button of the jump is held, or let go: while it is held the hero jumps again as it lands */
  jump(on?: boolean): void;
  /** the wheel or two fingers: notches, more is farther from the hero */
  zoom(notches: number): void;
  /** the view asked for: behind the hero or in its head */
  view(mode: CameraMode): void;
};

export function controlsOf(c: Control): Controls {
  return {
    keys(forward, right, turn) {
      c.forward = forward;
      c.right = right;
      c.turn = turn;
    },
    stick(forward, right) {
      c.forward = forward;
      c.right = right;
    },
    run(on, by) {
      if (by === "key") c.runKey = on;
      else c.runStick = on;
    },
    look(dx, dy) {
      c.lookX += dx;
      c.lookY += dy;
    },
    stand() {
      c.stand = true;
    },
    jump(on = true) {
      c.jump = on;
      // a press shorter than a frame is still a jump
      if (on) c.jumped = true;
    },
    zoom(notches) {
      c.zoom += notches;
    },
    view(mode) {
      c.view = THIRD_PERSON ? mode : "first";
    },
  };
}

/** the intent of this frame: what the control says, with the dragged look and the wish to stand taken (they are for one frame) */
export function takeIntent(c: Control): Intent {
  const out: Intent = { forward: c.forward, right: c.right, turn: c.turn, lookX: c.lookX, lookY: c.lookY, stand: c.stand, run: c.runKey || c.runStick, jump: c.jump || c.jumped };
  c.jumped = false;
  c.lookX = 0;
  c.lookY = 0;
  c.stand = false;
  return out;
}

/** the world's ground is a little above its zero: the eye is lifted by it in the world, and in a room it is not */
export const liftOf = (session: Session): number => (session.place.id === "world" ? GROUND_TOP : 0);

export type WalkDriver = Driver & {
  /** the pose of the last frame, for the ray of a touch: where the camera is (in the place's own heights), the way it looks, the angle of the camera and the proportion of the picture */
  pose(): { eye: readonly [number, number, number]; yaw: number; pitch: number; fov: number; aspect: number };
  /** the camera of the last frame: the view shown, the view asked for, the distance now and the distance asked for, and whether it keeps its rule (camera.ts, `inside`) */
  camera(): { mode: CameraMode; wanted: CameraMode; distance: number; asked: number; position: readonly [number, number, number]; inside: boolean };
};

export type DriverHooks = {
  /** called when the child was moved, before the camera is placed (the dragon pushes the child out of its body here) */
  after?: (session: Session) => void;
  paused?: () => boolean;
  /** the bodies that move and that the camera does not enter, in the place's own heights */
  blockers?: (session: Session) => readonly Blocker[];
  /** called with the camera of the frame, when it is placed (the body of the hero is drawn or not by it), and the night of the place (0 to 1) */
  shown?: (session: Session, view: CameraView, dt: number, still: boolean, night: number) => void;
  /** something of the walk is to be drawn though nothing moves (the small map makes its picture): the frame is drawn */
  busy?: () => boolean;
  /** just before the frame's one drawing, with the renderer of the page (world/guest.ts, `Driver.beforeDraw`) */
  beforeDraw?: (renderer: THREE.WebGLRenderer) => void;
};

export function createWalkDriver(session: Session, control: Control, hooks: DriverHooks = {}): WalkDriver {
  const shown = { fov: FOV_WIDE, aspect: 1 };
  const rig = newRig(CAMERA_DISTANCE);
  const glide = newGlide();
  let view: CameraView | null = null;
  let blockers: readonly Blocker[] = [];
  const paused = hooks.paused ?? (() => false);
  const place = (dt: number): CameraView => {
    blockers = hooks.blockers?.(session) ?? [];
    view = cameraOf(session.place, session.walker, control.view, rig, dt, blockers);
    return view;
  };
  return {
    frame(tick, aspect): DriverFrame {
      // under the pause the walk stands: what the controls say meanwhile is taken and dropped, so nothing of it moves the child when the pause ends
      const intent = takeIntent(control);
      const zoom = control.zoom;
      control.zoom = 0;
      const stands = paused();
      if (!stands && zoom !== 0) rig.asked = Math.max(CAMERA_NEAREST, Math.min(CAMERA_FARTHEST, rig.asked + zoom * CAMERA_NOTCH));
      const before = view;
      const moved = stands ? false : advance(session, intent, tick.dt, tick.still);
      // behind the hero, the camera comes round to its back as it goes (not while the eye is in the head for want of room, and not under the pause)
      if (!stands && control.view === "third" && !rig.close && session.phase === "walk") followBehind(session.walker, rig, intent.lookX !== 0 || intent.lookY !== 0 || intent.turn !== 0, tick.dt, tick.still);
      hooks.after?.(session);
      const now = place(stands ? 0 : tick.dt);
      hooks.shown?.(session, now, stands ? 0 : tick.dt, tick.still, tick.night);
      const lift = liftOf(session);
      // (what is drawn glides where the camera leapt; the ray of a touch and the rule of the camera go by the camera itself)
      const drawn = tick.still ? now : glided(now, glide, tick.dt);
      shown.fov = aspect < 1 ? FOV_TALL : FOV_WIDE;
      shown.aspect = aspect;
      const turned = before === null || before.mode !== now.mode || before.position.some((v, i) => v !== now.position[i]);
      return {
        position: [drawn.position[0], drawn.position[1] + lift, drawn.position[2]],
        target: [drawn.target[0], drawn.target[1] + lift, drawn.target[2]],
        near: NEAR,
        far: FAR,
        fov: shown.fov,
        moving: moved || turned || drawn !== now || (session.phase !== "walk" && !stands) || (!stands && session.walker.gait !== "stand") || hooks.busy?.() === true,
      };
    },
    beforeDraw: (renderer) => hooks.beforeDraw?.(renderer),
    pose() {
      const at = view ?? place(0);
      return { eye: at.position, yaw: session.walker.yaw, pitch: session.walker.pitch, fov: shown.fov, aspect: shown.aspect };
    },
    camera() {
      const at = view ?? place(0);
      const { place: here } = session;
      const bodies = blockers;
      return {
        mode: at.mode,
        wanted: control.view,
        distance: at.distance,
        asked: rig.asked,
        position: at.position,
        // the rule is weighed only when it is asked for: it goes along the whole line of sight past every solid of the place, and the game asks for the position on every frame (by the
        // castle it took a third of each frame)
        get inside() {
          return inside(here, at, bodies);
        },
      };
    },
  };
}
