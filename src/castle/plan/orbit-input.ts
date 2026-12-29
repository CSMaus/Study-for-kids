import type { CameraCommand } from "./orbit";

/**
 * the hands of the camera of the view of the castle: what a mouse, fingers and keys do on the picture, said as commands of the camera (orbit.ts). this is the one place where a gesture is
 * bound to a command, and it knows nothing of the camera but that it takes commands:
 *
 *   the left button, or one finger, dragged          turns the camera round its point
 *   the right or the middle button, or the left with Shift, or two fingers, dragged   shifts the picture
 *   the wheel, or two fingers brought together or apart   comes nearer or goes farther
 *   the keys of the action "move" (W A S D and the arrows, by their place on the keyboard)   walk the point over the ground; the keys of "turn" turn the camera
 *   a short press that did not move                  is a tap: the page is told where
 *
 * the keys are bound to actions by the page (`axisOf`), not here: the castle does not read the game's list.
 */

export type InputAxis = "forward" | "right" | "turn" | "zoom";

export type OrbitInputOptions = {
  /** where the presses on the picture come by (the place of the world); only those on its canvas are taken */
  surface: HTMLElement;
  /** the camera's own: a command, and the way that is held */
  /** (`at`: for the wheel and two fingers, the place of the picture under them, as of a tap) */
  apply: (command: CameraCommand, at?: { x: number; y: number; aspect: number }) => void;
  hold: (way: { right: number; forward: number } | null) => void;
  /** the axis a key moves along and which way, or null for a key that is not the camera's */
  axisOf: (code: string) => { axis: InputAxis; sign: number } | null;
  /** a short press on the picture: where, from -1 to 1 across and up the picture, and the shape of the picture */
  onTap?: (x: number, y: number, aspect: number) => void;
};

/** a move of less than this many pixels is a tap */
const TAP_PIXELS = 7;
/** a drag across the whole height of the picture turns the camera this far, in radians */
const TURN_FULL = Math.PI * 1.6;
/** the wheel: how much one pixel of it changes the distance, and the most one notch may */
const WHEEL_RATE = 0.0015;
const WHEEL_LINE = 16;
const WHEEL_MOST = 0.35;
/** one press of a key of the turn, in radians */
const KEY_TURN = 0.14;
/** one press of a key of the distance: the power of e the distance is multiplied by */
const KEY_ZOOM = 0.12;

const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.tagName === "INPUT");

type Held = { x: number; y: number; kind: "turn" | "shift"; touch: boolean };

/** the gesture a pointer that goes down begins: a finger turns (two shift and zoom), the left button turns, the others and the left with Shift shift */
export function gestureOf(pointerType: string, button: number, shift: boolean): "turn" | "shift" | null {
  if (pointerType !== "mouse") return "turn";
  if (button === 0) return shift ? "shift" : "turn";
  return button === 1 || button === 2 ? "shift" : null;
}

/** the command of a drag of one pointer by (dx, dy) pixels on a picture `height` pixels high */
export function dragCommand(kind: "turn" | "shift", dx: number, dy: number, height: number): CameraCommand {
  const h = Math.max(1, height);
  // the picture follows the hand: a drag to the right turns the castle to the right (the camera goes left round it), and shifts the point to the left
  return kind === "turn" ? { kind: "turn", yaw: (-dx / h) * TURN_FULL, pitch: (dy / h) * TURN_FULL } : { kind: "shift", right: -dx / h, up: dy / h };
}

/** the command of a turn of the wheel */
export function wheelCommand(deltaY: number, deltaMode: number): CameraCommand {
  const pixels = deltaMode === 1 ? deltaY * WHEEL_LINE : deltaY;
  return { kind: "zoom", by: Math.exp(Math.max(-WHEEL_MOST, Math.min(WHEEL_MOST, pixels * WHEEL_RATE))) };
}

export function attachOrbitInput(options: OrbitInputOptions): () => void {
  const { surface } = options;
  const pointers = new Map<number, Held>();
  let tap: { id: number; x: number; y: number } | null = null;
  /** the middle of two fingers and how far apart they were, when last looked at */
  let pair: { x: number; y: number; apart: number } | null = null;
  const keys = new Set<string>();

  const onCanvas = (e: Event): HTMLCanvasElement | null => (e.target instanceof HTMLCanvasElement && surface.contains(e.target) ? e.target : null);
  const pairNow = (): { x: number; y: number; apart: number } | null => {
    const [a, b] = [...pointers.values()];
    return a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y) } : null;
  };

  /** a point of the page as a place of the picture: from -1 to 1 across and up it */
  const spot = (canvas: HTMLCanvasElement | null, x: number, y: number): { x: number; y: number; aspect: number } | undefined => {
    const box = canvas?.getBoundingClientRect();
    return box && box.width > 0 && box.height > 0 ? { x: ((x - box.left) / box.width) * 2 - 1, y: 1 - ((y - box.top) / box.height) * 2, aspect: box.width / box.height } : undefined;
  };

  const down = (e: PointerEvent) => {
    const canvas = onCanvas(e);
    if (!canvas) return;
    const kind = gestureOf(e.pointerType, e.button, e.shiftKey);
    if (!kind) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, kind, touch: e.pointerType !== "mouse" });
    canvas.setPointerCapture?.(e.pointerId);
    tap = pointers.size === 1 && kind === "turn" ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    pair = pointers.size === 2 ? pairNow() : null;
  };
  const move = (e: PointerEvent) => {
    const held = pointers.get(e.pointerId);
    if (!held) return;
    const canvas = onCanvas(e);
    const height = canvas?.clientHeight || surface.clientHeight || 1;
    const dx = e.clientX - held.x;
    const dy = e.clientY - held.y;
    held.x = e.clientX;
    held.y = e.clientY;
    if (tap && tap.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) >= TAP_PIXELS) tap = null;
    if (pointers.size >= 2) {
      const now = pairNow();
      if (now && pair) {
        if (now.x !== pair.x || now.y !== pair.y) options.apply(dragCommand("shift", now.x - pair.x, now.y - pair.y, height));
        if (now.apart > 0 && pair.apart > 0 && now.apart !== pair.apart) options.apply({ kind: "zoom", by: pair.apart / now.apart }, spot(canvas, now.x, now.y));
      }
      pair = now;
      return;
    }
    // a press that has not left its place yet is still a tap, and moves nothing
    if (tap) return;
    if (dx !== 0 || dy !== 0) options.apply(dragCommand(held.kind, dx, dy, height));
  };
  const up = (e: PointerEvent) => {
    const held = pointers.get(e.pointerId);
    if (!held) return;
    pointers.delete(e.pointerId);
    pair = null;
    const start = tap;
    if (start && start.id === e.pointerId) {
      tap = null;
      const canvas = surface.querySelector("canvas");
      const box = canvas?.getBoundingClientRect();
      if (box && box.width > 0 && box.height > 0 && Math.hypot(e.clientX - start.x, e.clientY - start.y) < TAP_PIXELS) {
        options.onTap?.(((e.clientX - box.left) / box.width) * 2 - 1, -(((e.clientY - box.top) / box.height) * 2 - 1), box.width / box.height);
      }
    }
  };
  const cancel = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    pair = null;
    tap = null;
  };
  const wheel = (e: WheelEvent) => {
    const canvas = onCanvas(e);
    if (!canvas) return;
    e.preventDefault();
    options.apply(wheelCommand(e.deltaY, e.deltaMode), spot(canvas, e.clientX, e.clientY));
  };

  const holdNow = () => {
    let right = 0;
    let forward = 0;
    for (const code of keys) {
      const found = options.axisOf(code);
      if (found?.axis === "right") right += found.sign;
      if (found?.axis === "forward") forward += found.sign;
    }
    options.hold(right !== 0 || forward !== 0 ? { right: Math.sign(right), forward: Math.sign(forward) } : null);
  };
  const keyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    const found = options.axisOf(e.code);
    if (!found) return;
    e.preventDefault();
    if (found.axis === "turn") {
      options.apply({ kind: "turn", yaw: found.sign * KEY_TURN, pitch: 0 });
      return;
    }
    if (found.axis === "zoom") {
      options.apply({ kind: "zoom", by: Math.exp(found.sign * KEY_ZOOM) });
      return;
    }
    keys.add(e.code);
    holdNow();
  };
  const keyUp = (e: KeyboardEvent) => {
    if (!keys.delete(e.code)) return;
    holdNow();
  };
  const letGo = () => {
    if (keys.size === 0) return;
    keys.clear();
    holdNow();
  };

  surface.addEventListener("pointerdown", down);
  surface.addEventListener("pointermove", move);
  surface.addEventListener("pointerup", up);
  surface.addEventListener("pointercancel", cancel);
  surface.addEventListener("wheel", wheel, { passive: false });
  window.addEventListener("keydown", keyDown);
  window.addEventListener("keyup", keyUp);
  window.addEventListener("blur", letGo);
  return () => {
    surface.removeEventListener("pointerdown", down);
    surface.removeEventListener("pointermove", move);
    surface.removeEventListener("pointerup", up);
    surface.removeEventListener("pointercancel", cancel);
    surface.removeEventListener("wheel", wheel);
    window.removeEventListener("keydown", keyDown);
    window.removeEventListener("keyup", keyUp);
    window.removeEventListener("blur", letGo);
    letGo();
  };
}
