import type { Driver, DriverFrame } from "@/world/guest";
import type { Pose } from "./frame";
import { between, limited, orbitOfPose, poseOfOrbit, step, type CameraCommand, type Orbit, type OrbitLimits } from "./orbit";

/**
 * the camera of the view of the castle as a driver of the world (world/guest.ts): the player moves it as in an editor (orbit.ts), and between whiles it can be led: by another driver (the
 * fly-round that shows a part as it is built) or by a glide of its own to a place. whatever the player does takes the camera from whoever leads it, there and then, from the place it is in.
 * it knows no mouse and no key: it is told commands and which way is held (orbit-input.ts hears the page), so a mode that moves things about can tell it the same. it has no clock: the time
 * is the world's tick.
 */

export type CameraMode = "free" | "led" | "glide";

/** (`moved`: the player has moved it since it was last led or sent somewhere) */
export type CameraState = { moved: boolean; mode: CameraMode; orbit: Orbit | null; pose: Pose | null; moves: number; aspect: number };

export type EditorCamera = Driver & {
  /** what the camera is doing, where it is, and how many times the player has moved it */
  state(): CameraState;
  pose(): Pose | null;
  /** the player moves the camera; false when it could not move (a wall, a limit) */
  apply(command: CameraCommand): boolean;
  /** the way that is held (keys): the point of interest walks that way each frame; null and it stands */
  hold(way: { right: number; forward: number } | null): void;
  /** another driver leads until the player moves the camera; null gives it back at once */
  lead(driver: Driver | null): void;
  /** the camera goes to a place, gliding or at once (at once also when it has been nowhere yet) */
  glideTo(pose: Pose, now?: boolean): void;
  setLimits(limits: OrbitLimits): void;
  /** told each time the camera is moved by the player or sent somewhere: a picture that stands is drawn again */
  onChange(call: () => void): void;
  /** told when `moved` of its state changes: the page shows the button that brings the view back by it */
  onMoved(call: () => void): void;
};

export type EditorCameraOptions = {
  limits: OrbitLimits;
  near: number;
  far: number;
  /** the field of view across the height of the picture, in degrees; `fixed` false leaves the field of the picture to whoever draws it (a room chooses it by the shape of the screen) */
  fov: number;
  fixed?: boolean;
  /** the blocks a second the point of interest walks while a way is held, as a share of the distance of the camera */
  pace?: number;
  glideSeconds?: number;
  /** the camera may go high over the world: from this far off its planes and the haze go back with it, so the world under it is seen clear and whole */
  high?: number;
};

const PACE = 0.6;
const GLIDE_SECONDS = 0.9;
/** how high a camera that was told nothing looks from, in radians */
const FIRST_PITCH = 0.5;

export function createEditorCamera(options: EditorCameraOptions): EditorCamera {
  let limits = options.limits;
  const pace = options.pace ?? PACE;
  const seconds = options.glideSeconds ?? GLIDE_SECONDS;
  let orbit: Orbit | null = null;
  let pose: Pose | null = null;
  let leader: Driver | null = null;
  let glide: { from: Pose; to: Pose; t: number } | null = null;
  let held: { right: number; forward: number } | null = null;
  let moves = 0;
  let changed: () => void = () => {};
  let stirred = false;
  let moved = false;
  let movedTold: () => void = () => {};
  const setMoved = (next: boolean) => {
    if (moved === next) return;
    moved = next;
    movedTold();
  };
  /** the shape of the picture, as the last frame said it */
  let shape = 1;

  /** the camera is the player's from where it is now */
  const take = (): Orbit | null => {
    if (leader || glide) {
      leader = null;
      glide = null;
      orbit = pose ? orbitOfPose(pose) : orbit;
    }
    return orbit;
  };
  const put = (next: Orbit) => {
    orbit = next;
    pose = poseOfOrbit(next);
  };

  /** a frame seen from high over the world: how many times farther than `high` the camera is, that many times farther are its planes and the haze */
  const fromHigh = (f: DriverFrame): DriverFrame => {
    if (options.high === undefined) return f;
    const off = Math.hypot(f.position[0] - f.target[0], f.position[1] - f.target[1], f.position[2] - f.target[2]) / options.high;
    return off <= 1 ? f : { ...f, near: f.near * off, far: f.far * off, haze: off };
  };

  return {
    state: () => ({ moved, mode: leader ? "led" : glide ? "glide" : "free", orbit: leader || glide || !orbit ? (pose ? orbitOfPose(pose) : null) : orbit, pose, moves, aspect: shape }),
    pose: () => pose,
    apply(command) {
      const from = take();
      if (!from) return false;
      // a camera that was led may stand outside the limits of the player: it is moved from where it is, and comes within them as it is moved
      const next = step(from, command, limits, options.fov);
      if (next === from) return false;
      put(next);
      moves++;
      setMoved(true);
      stirred = true;
      changed();
      return true;
    },
    hold(way) {
      held = way && (way.right !== 0 || way.forward !== 0) ? way : null;
      if (held) {
        stirred = true;
        changed();
      }
    },
    lead(driver) {
      if (!driver) take();
      else {
        glide = null;
        leader = driver;
        setMoved(false);
      }
      stirred = true;
      changed();
    },
    glideTo(to, now = false) {
      setMoved(false);
      leader = null;
      if (pose && !now) glide = { from: pose, to, t: 0 };
      else {
        glide = null;
        put(orbitOfPose(to));
      }
      stirred = true;
      changed();
    },
    setLimits(next) {
      limits = next;
    },
    onChange(call) {
      changed = call;
    },
    onMoved(call) {
      movedTold = call;
    },
    frame(tick, aspect): DriverFrame {
      let moving = stirred;
      stirred = false;
      shape = aspect;
      const fov = options.fixed === false ? undefined : options.fov;
      if (leader) {
        const f = leader.frame(tick, aspect);
        pose = { position: f.position, target: f.target };
        return fromHigh({ ...f, moving: f.moving || moving });
      }
      if (glide) {
        glide.t = tick.still ? 1 : Math.min(1, glide.t + tick.dt / seconds);
        pose = between(glide.from, glide.to, glide.t);
        if (glide.t >= 1) {
          put(orbitOfPose(glide.to));
          glide = null;
        }
        moving = true;
      } else if (held && orbit && tick.dt > 0) {
        const far = orbit.distance * pace * tick.dt;
        const next = step(orbit, { kind: "walk", right: held.right * far, forward: held.forward * far }, limits, options.fov);
        if (next !== orbit) {
          put(next);
          moves++;
          setMoved(true);
        }
        moving = true;
      }
      if (!pose) {
        // nobody has said where to look yet: the middle of what the limits hold, from the south
        put(limited({ target: [(limits.low[0] + limits.high[0]) / 2, limits.low[1], (limits.low[2] + limits.high[2]) / 2], yaw: 0, pitch: FIRST_PITCH, distance: limits.distance[1] / 2 }, limits));
      }
      const at = pose as Pose;
      return fromHigh({ position: at.position, target: at.target, near: options.near, far: options.far, fov, moving });
    },
  };
}

