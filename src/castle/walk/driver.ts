import type { Driver, DriverFrame } from "@/world/guest";
import { GROUND_TOP } from "@/world/vocabulary";
import { advance, type Session } from "./session";
import { FAR, FOV_TALL, FOV_WIDE, NEAR } from "./tuning";
import { eyeOf, lookOf, type Intent } from "./walker";

/**
 * the camera of the walk, for the world's frame loop and for the stage of a room alike (the same `Driver`): each frame it takes what the child asked for (the keys held, the finger on the pad,
 * the look dragged), moves the child by it, and gives the eye and the point it looks at, with the near plane of the walk (a capsule is wider than that, so the back of a wall is not seen).
 * it keeps what the controls say in a `Control`, which the page's handlers write and the frame reads once.
 */

/** what the page's handlers write: the keys held and the pad as numbers from -1 to 1, the look dragged since the frame took it, the wish to stand up */
export type Control = {
  forward: number;
  right: number;
  turn: number;
  lookX: number;
  lookY: number;
  stand: boolean;
};

export const newControl = (): Control => ({ forward: 0, right: 0, turn: 0, lookX: 0, lookY: 0, stand: false });

/** what the page's handlers call to write a `Control` (they hold these and not the object, which only the driver reads) */
export type Controls = {
  /** the keys held: each axis from -1 to 1 */
  keys(forward: number, right: number, turn: number): void;
  /** the finger in the circle: the same */
  stick(forward: number, right: number): void;
  /** the look dragged, in pixels */
  look(dx: number, dy: number): void;
  stand(): void;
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
    look(dx, dy) {
      c.lookX += dx;
      c.lookY += dy;
    },
    stand() {
      c.stand = true;
    },
  };
}

/** the intent of this frame: what the control says, with the dragged look and the wish to stand taken (they are for one frame) */
export function takeIntent(c: Control): Intent {
  const out: Intent = { forward: c.forward, right: c.right, turn: c.turn, lookX: c.lookX, lookY: c.lookY, stand: c.stand };
  c.lookX = 0;
  c.lookY = 0;
  c.stand = false;
  return out;
}

/** how far ahead of the eye the point looked at is */
const LOOK_REACH = 10;
/** the world's ground is a little above its zero: the eye is lifted by it in the world, and in a room it is not */
const liftOf = (session: Session): number => (session.place.id === "world" ? GROUND_TOP : 0);

export type WalkDriver = Driver & {
  /** the pose of the last frame, for the ray of a touch: the eye, the way it looks, the angle of the camera and the proportion of the picture */
  pose(): { eye: readonly [number, number, number]; yaw: number; pitch: number; fov: number; aspect: number };
};

export function createWalkDriver(session: Session, control: Control, after: (session: Session) => void = () => {}): WalkDriver {
  const shown = { fov: FOV_WIDE, aspect: 1 };
  return {
    frame(tick, aspect): DriverFrame {
      const moved = advance(session, takeIntent(control), tick.dt, tick.still);
      after(session);
      const lift = liftOf(session);
      const eye = eyeOf(session.walker);
      const at = lookOf(session.walker, LOOK_REACH);
      shown.fov = aspect < 1 ? FOV_TALL : FOV_WIDE;
      shown.aspect = aspect;
      return { position: [eye[0], eye[1] + lift, eye[2]], target: [at[0], at[1] + lift, at[2]], near: NEAR, far: FAR, fov: shown.fov, moving: moved || session.phase !== "walk" };
    },
    pose() {
      return { eye: eyeOf(session.walker), yaw: session.walker.yaw, pitch: session.walker.pitch, fov: shown.fov, aspect: shown.aspect };
    },
  };
}
