import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { loadRoom } from "../rooms/registry";
import { nestDragon } from "../rooms/nest/build-live";
import { createSurround } from "../surround/surround";
import { Library } from "./library";
import { PREPARE, createPreparer } from "./prepare";
import { realizeRoom, realizeRoomSteps } from "./realize";

/**
 * the rooms next door made ahead (prepare.ts): never in one long step, and not let go of only because the child stepped into another room for a while. the nest, whose dragon and four deep views
 * were made in one step each, is the fixture.
 */

/** the longest step of the making of a room, in ms: the page's budget for a free moment is 4 ms; the checks run slower than the browser and many at once */
const STEP_MOST_MS = 40;
/** the longest step as a share of the whole making (one step for the whole dragon was more than half of it) */
const STEP_MOST_SHARE = 0.1;
/** the whole making of the nest, in ms, under which the checks are counted quiet enough for the time itself to be checked */
const WHOLE_QUIET_MS = 1500;

/**
 * a step is short when it is short in ms, or a small share of the whole: a pause of the machine (other checks, a browser beside them, the collector of memory) lengthens one step in ms
 * and the whole with it, and a whole made small by a model made once for the page lets one ordinary step be a large share; a step that is long by itself is both
 */
const shortEnough = (longest: number, whole: number): boolean => longest < STEP_MOST_MS || (whole >= WHOLE_QUIET_MS && longest / whole < STEP_MOST_SHARE);

/** a renderer that draws nothing: the sending to the screen is counted done */
const quiet = (): THREE.WebGLRenderer => ({ getRenderTarget: () => null, setRenderTarget: () => {}, render: () => {} }) as unknown as THREE.WebGLRenderer;

describe("A room made ahead", () => {
  it("makes the vestibule (the room one comes into from outside, with the statuette of the dragon) in steps none of which is long, and tells the walk when it is ready", async () => {
    const module = await loadRoom("vestibule");
    const lib = new Library();
    const surround = createSurround(lib);
    const steps = realizeRoomSteps(module, lib, surround.outlook);
    let longest = 0;
    let whole = 0;
    for (;;) {
      const began = performance.now();
      const step = steps.next();
      const took = performance.now() - began;
      longest = Math.max(longest, took);
      whole += took;
      if (step.done) {
        step.value.dispose();
        break;
      }
    }
    expect(shortEnough(longest, whole), `the longest step ${longest.toFixed(1)} ms of ${whole.toFixed(0)} ms`).toBe(true);
    surround.dispose();
    lib.dispose();

    // the walk outside asks for it and waits for it under the screen of the passage: it is told when the room is made and sent, and the room is then taken whole
    const lib2 = new Library();
    const surround2 = createSurround(lib2);
    const preparer = createPreparer({ outlook: surround2.outlook, anisotropy: 1, renderer: quiet, lights: () => [], load: loadRoom });
    preparer.add("vestibule");
    let told = false;
    const waiting = preparer.ready("vestibule").then(() => {
      told = true;
    });
    expect(told).toBe(false);
    await vi.waitFor(() => expect(told).toBe(true), { timeout: 20000, interval: 50 });
    await waiting;
    expect(preparer.held()).toEqual([{ room: "vestibule", ready: true }]);
    const taken = preparer.take("vestibule");
    expect(taken).not.toBeNull();
    taken?.scene.dispose();
    taken?.lib.dispose();
    preparer.dispose();
    surround2.dispose();
    lib2.dispose();
  });

  it("is made on a page that has no free moments (each comes late, with no time left in it), and by the walk that waits for it is asked for sooner", async () => {
    const waits: number[] = [];
    vi.stubGlobal("requestIdleCallback", (run: (d: { timeRemaining(): number; didTimeout: boolean }) => void, asked: { timeout: number }) => {
      waits.push(asked.timeout);
      return setTimeout(() => run({ timeRemaining: () => 0, didTimeout: true }), 1);
    });
    vi.stubGlobal("cancelIdleCallback", (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
    const lib = new Library();
    const surround = createSurround(lib);
    const preparer = createPreparer({ outlook: surround.outlook, anisotropy: 1, renderer: quiet, lights: () => [], load: loadRoom });
    preparer.add("music");
    expect(waits.at(-1) ?? PREPARE.late).toBe(PREPARE.late);
    let told = false;
    void preparer.ready("music").then(() => {
      told = true;
    });
    await vi.waitFor(() => expect(told).toBe(true), { timeout: 20000, interval: 20 });
    expect(waits.at(-1)).toBe(PREPARE.lateHurry);
    preparer.dispose();
    surround.dispose();
    lib.dispose();
    vi.unstubAllGlobals();
  });

  it("makes the nest with its dragon and its deep views in steps none of which is long", async () => {
    const module = await loadRoom("nest");
    const lib = new Library();
    const surround = createSurround(lib);
    const steps = realizeRoomSteps(module, lib, surround.outlook);
    let longest = 0;
    let whole = 0;
    let count = 0;
    for (;;) {
      const began = performance.now();
      const step = steps.next();
      const took = performance.now() - began;
      longest = Math.max(longest, took);
      whole += took;
      count++;
      if (step.done) {
        step.value.dispose();
        break;
      }
    }
    expect(count).toBeGreaterThan(50);
    // the share holds when the machine is slow or busy with other checks; the time, when it is not (the dragon's model is made once for the page: made by a check before, the whole is small)
    expect(shortEnough(longest, whole), `the longest step ${longest.toFixed(1)} ms of ${whole.toFixed(0)} ms`).toBe(true);
    surround.dispose();
    lib.dispose();
  });

  it("is kept a while when it is no longer next door, and is there at once when it is next door again; only the last few are kept", async () => {
    const lib = new Library();
    const surround = createSurround(lib);
    const preparer = createPreparer({ outlook: surround.outlook, anisotropy: 1, renderer: quiet, lights: () => [], load: loadRoom });
    const ready = (room: string) => preparer.held().some((h) => h.room === room && h.ready);
    preparer.want(["library", "kitchen"]);
    await vi.waitFor(() => expect(ready("library") && ready("kitchen")).toBe(true), { timeout: 20000, interval: 50 });
    // the child went on: the two are no longer next door, and are kept
    preparer.want(["music"]);
    expect(preparer.held().map((h) => h.room).sort()).toEqual(["kitchen", "library", "music"]);
    await vi.waitFor(() => expect(ready("music")).toBe(true), { timeout: 20000, interval: 50 });
    // back: the library is made already
    preparer.want(["library"]);
    expect(ready("library")).toBe(true);
    preparer.want(["bedroom"]);
    const kept = preparer.held().filter((h) => h.room !== "bedroom");
    expect(kept.length).toBeLessThanOrEqual(PREPARE.spare);
    preparer.dispose();
    surround.dispose();
    lib.dispose();
  }, 30000);

  it("does not take the place of the nest that is shown, nor let go of its dragon, when another nest is made ahead", async () => {
    const module = await loadRoom("nest");
    const surround = createSurround(new Library());
    const shown = realizeRoom(module, new Library(), surround.outlook);
    const camera = new THREE.PerspectiveCamera();
    shown.update({ time: 0, dt: 0.016, still: false, night: 0 }, camera);
    const first = nestDragon();
    expect(first).not.toBeNull();
    const ahead = realizeRoom(module, new Library(), surround.outlook);
    expect(nestDragon()).toBe(first);
    shown.update({ time: 0.1, dt: 0.016, still: false, night: 0 }, camera);
    expect(nestDragon()).toBe(first);
    // the one made ahead goes: the one shown keeps its dragon
    ahead.dispose();
    expect(nestDragon()).toBe(first);
    expect(first?.root.children.length).toBeGreaterThan(0);
    shown.dispose();
    surround.dispose();
  });
});
