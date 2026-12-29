import type { Driver, DriverFrame } from "@/world/guest";
import type { Vec3 } from "@/world/vocabulary";

/**
 * the camera led away from the hero for a time, to stand over a place of the world (the plot of sand the child builds on): the walk's own driver goes on being asked each frame (the hero
 * stands meanwhile, the walk is told so), and its camera is eased into the one asked for, and back to the hero when that is let go. with less motion it is there at once
 */

/** where the camera stands over a place: its point, what it looks at, its angle in degrees */
export type AboveView = { position: Vec3; target: Vec3; fov: number };

/** the camera takes this long to go up and to come back, in seconds */
const ABOVE_TIME = 0.7;
/** the easing of the way: slow at both ends (the smooth step, its two numbers) */
const EASE_A = 3;
const EASE_B = 2;
/** when another place is asked for while the camera is led (the other side of the plot, the next animal) it goes there at this rate (a second), and is there within this many blocks */
const SETTLE = 14;
const THERE = 0.002;
const ease = (k: number): number => k * k * (EASE_A - EASE_B * k);
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const mix3 = (a: Vec3, b: Vec3, k: number): Vec3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const apart = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** the place the camera is led to, on its way from the last one to the one asked for now: never a leap */
function toward(last: AboveView, want: AboveView, dt: number): AboveView {
  if (apart(last.position, want.position) + apart(last.target, want.target) < THERE) return want;
  const k = 1 - Math.exp(-dt * SETTLE);
  return { position: mix3(last.position, want.position, k), target: mix3(last.target, want.target, k), fov: mix(last.fov, want.fov, k) };
}

/** (`seconds` is how long the way there and back takes when it is not the building's: the near look at an animal that is stroked has its own) */
export function leadAbove<D extends Driver>(inner: D, above: () => AboveView | null, seconds: number = ABOVE_TIME): D {
  const at = { k: 0, last: null as AboveView | null };
  return {
    ...inner,
    frame(tick, aspect): DriverFrame {
      const own = inner.frame(tick, aspect);
      const want = above();
      const led = at.last;
      if (want) at.last = led && at.k > 0 && !tick.still ? toward(led, want, tick.dt) : want;
      const goal = want ? 1 : 0;
      const from = at.k;
      // (a camera that has come stands: a step back on every other frame made it shiver)
      const step = tick.dt / seconds;
      at.k = tick.still ? goal : Math.max(at.k - step, Math.min(at.k + step, goal));
      if (at.k === 0 || !at.last) return from === 0 ? own : { ...own, moving: true };
      const k = ease(at.k);
      return { ...own, position: mix3(own.position, at.last.position, k), target: mix3(own.target, at.last.target, k), fov: mix(own.fov ?? at.last.fov, at.last.fov, k), moving: own.moving || from !== at.k || led !== at.last };
    },
  };
}
