/**
 * where the cloud of what a person of the world says stands. its tail is at the head of the one who speaks; the cloud itself keeps inside the picture and off everything the page lays over the
 * picture (the map, the name of the place, the prompt of a key), or on a small screen two texts lie on one another. on every frame, with no drawing of the page.
 */

export type Area = { left: number; top: number; right: number; bottom: number };

const percent = (v: number): string => `${v * 100}%`;
/** the point of the tail: `x` and `y`, each from -1 at the left and the bottom to 1 at the right and the top */
export const bubbleAt = (x: number, y: number) => ({ left: percent((x + 1) / 2), top: percent((1 - y) / 2) });

/** how far the cloud keeps from the edge of the picture and from what lies over it, and how far its foot is over the point of its tail (walk-pad.css) */
const KEEP = 8;
const TAIL = 10;
/** the things over the picture stay where they are, or change seldom: they are measured once in so many milliseconds, not in every frame */
const MEASURED_MS = 250;
/** a thing over more than this part of the picture (a window over all of it) is not gone round */
const WHOLE = 0.5;

/** how far a cloud is moved, across and down, so that it is inside the field and off the things, by the shortest way; with no free place it only keeps inside */
export function clearOf(cloud: Area, field: Area, things: readonly Area[]): [number, number] {
  const [wide, high] = [cloud.right - cloud.left, cloud.bottom - cloud.top];
  const inside = (v: number, from: number, to: number): number => Math.max(from, Math.min(v, Math.max(from, to)));
  const left = inside(cloud.left, field.left + KEEP, field.right - KEEP - wide);
  const top = inside(cloud.top, field.top + KEEP, field.bottom - KEEP - high);
  const free = (x: number, y: number): boolean => things.every((t) => x >= t.right || x + wide <= t.left || y >= t.bottom || y + high <= t.top);
  let best: [number, number] = [left, top];
  if (!free(left, top)) {
    // the nearest free place has its sides at the sides of the things: each of them is tried
    const across = [left, ...things.flatMap((t) => [t.right + KEEP, t.left - KEEP - wide])].filter((x) => x >= field.left && x + wide <= field.right);
    const down = [top, ...things.flatMap((t) => [t.bottom + KEEP, t.top - KEEP - high])].filter((y) => y >= field.top && y + high <= field.bottom);
    let least = Infinity;
    for (const x of across)
      for (const y of down) {
        const far = Math.abs(x - left) + Math.abs(y - top);
        if (far < least && free(x, y)) [best, least] = [[x, y], far];
      }
  }
  return [best[0] - cloud.left, best[1] - cloud.top];
}

type Measured = { at: number; field: Area; things: Area[]; wide: number; high: number };
const measured = new WeakMap<HTMLElement, Measured>();

function measure(el: HTMLElement): Measured {
  const now = performance.now();
  const was = measured.get(el);
  if (was && now - was.at < MEASURED_MS) return was;
  const field = (el.offsetParent ?? el.ownerDocument.documentElement).getBoundingClientRect();
  const whole = field.width * field.height;
  const things = [...el.ownerDocument.querySelectorAll("[data-ui]")].map((t) => t.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0 && r.width * r.height < whole * WHOLE);
  const next = { at: now, field, things, wide: el.offsetWidth, high: el.offsetHeight };
  measured.set(el, next);
  return next;
}

/** the cloud is moved after the one who speaks */
export function moveBubble(el: HTMLElement, x: number, y: number): void {
  Object.assign(el.style, bubbleAt(x, y));
  const { field, things, wide, high } = measure(el);
  const [px, py] = [field.left + ((x + 1) / 2) * (field.right - field.left), field.top + ((1 - y) / 2) * (field.bottom - field.top)];
  const [dx, dy] = wide > 0 ? clearOf({ left: px - wide / 2, right: px + wide / 2, top: py - TAIL - high, bottom: py - TAIL }, field, things) : [0, 0];
  el.style.setProperty("--bubble-x", `${Math.round(dx)}px`);
  el.style.setProperty("--bubble-y", `${Math.round(dy)}px`);
  // the tail stays under the head as long as it is under the cloud
  const most = Math.max(0, wide / 2 - TAIL * 2);
  el.style.setProperty("--bubble-tail", `${Math.round(Math.max(-most, Math.min(most, -dx)))}px`);
}
