import * as THREE from "three";
import { isBurrow, type BurrowId } from "../burrow/ids";
import { asRoom } from "../burrow/types";
import { LINKS, type DoorId, type RoomId } from "../ids";
import type { RoomModule } from "../types";
import { recordRoom, type Builder } from "./builder";
import { pageClock } from "./clock";
import { Library } from "./library";
import type { Outlook } from "./outlook";
import { realizeRoomSteps, type RoomScene } from "./realize";

/**
 * the rooms next door, made ahead of time. going into a room for the first time made everything of it in the one frame of the door: its record, some forty textures painted point by point,
 * its geometry, some twenty shaders, and all of it sent to the screen. here the rooms one open door away from the room the child is in are made while the child walks: a little in each free
 * moment of the page (the record, then a thing of the room at a time, then a few things at a time drawn once into a picture nobody sees, which sends their textures, shaders and geometry to
 * the screen), and never much in one frame. when the door is gone through the room is there. a room that is no longer next door is let go of; a room the child went into is kept by the rule
 * of the walk (kit/roomStage.ts). the numbers are here, in one place.
 */
export const PREPARE = {
  /** how long one free moment may be worked in, in milliseconds */
  budget: 4,
  /** how long to wait for the next free moment when the browser has no call for one, in milliseconds */
  wait: 40,
  /**
   * how long the work waits for a free moment at most, in milliseconds, while the child walks and while the walk waits for a room. a page that hardly draws its frames in time has no free
   * moments at all: its moment comes late, with no time of its own left, and is worked in by the clock. before, nothing was made in it, and the hero stood in the fog of the door for good
   */
  late: 250,
  lateHurry: 30,
  /** the side of the picture nobody sees, in pixels */
  target: 8,
  /** the layer of three.js the things that are being sent are put in for the one drawing */
  layer: 31,
  /** how far from the middle of a room the camera of that drawing sees, in blocks, and how high it stands */
  span: 700,
  height: 2000,
  /** how many rooms made ahead that are no longer next door are kept (the oldest goes first): one who steps into a room and back finds the room beyond still made */
  spare: 2,
  /** how long one free moment may be worked in while the walk waits for a room under the screen of a passage, in milliseconds (no frame of the screen's own motion is held longer) */
  hurry: 14,
  /**
   * how many new shaders are asked of the screen at one time while the child walks, and while the walk waits for the room under the screen of a passage. the screen makes them one after
   * another, and whatever the page asks it next (the drawing of the frame asks) waits for all of them: forty asked for at once by the door of the castle held a frame for 120 ms
   */
  shaders: 2,
  shadersHurry: 8,
  /** how long new shaders rest before the first drawing with them, in milliseconds */
  rest: 150,
  /**
   * how long the screen is given to make them beside the page at most, in milliseconds, while the child walks and while the walk waits for the room. a screen that is busy in every frame puts
   * the making off for some eight seconds each (measured 29.12.2026), and a room has tens of them; after this they are drawn with, and the screen makes them at once
   */
  shaderMost: 4000,
  shaderMostHurry: 120,
} as const;

/** the rooms one door away from a room, by the castle's doors, the doors whose seal is shown left out */
export function roomsNextTo(room: RoomId, isSealed: (door: DoorId) => boolean): RoomId[] {
  const out: RoomId[] = [];
  for (const [door, link] of Object.entries(LINKS) as [DoorId, (typeof LINKS)[DoorId]][]) {
    if (isSealed(door)) continue;
    const other = link.from === room ? link.to : link.to === room && link.from !== "outside" ? link.from : null;
    if (other && other !== room && !out.includes(other)) out.push(other);
  }
  return out;
}

/** what is made ahead: a room of the castle, or a place of the burrow */
export type Inside = RoomId | BurrowId;

export type Prepared = { lib: Library; scene: RoomScene };

export type Preparer = {
  /** the rooms that are to be ready now: those not named are let go of, those named and not begun are begun */
  want(rooms: readonly Inside[]): void;
  /** a room is to be ready too, the others asked for staying asked for */
  add(room: Inside): void;
  /**
   * when the room is made and sent to the screen (made only, when there is no renderer to send it with), or is no longer held: the walk waits for it under the screen of a passage, and the
   * free moments are longer while it waits (PREPARE.hurry)
   */
  ready(room: Inside): Promise<void>;
  /** the room made ahead, with its library, given to whoever shows it (and no longer held here); what was not made yet of it is made at once. null when it was not begun or its code has not come */
  take(room: Inside): Prepared | null;
  /** the rooms that are held ready or are being made, for the checks */
  held(): { room: Inside; ready: boolean }[];
  dispose(): void;
};

type Job = {
  room: Inside;
  lib: Library;
  module: RoomModule | null;
  record: Builder | null;
  steps: Generator<void, RoomScene, void> | null;
  scene: RoomScene | null;
  /** the things of the room that are still to be sent to the screen, and how many are sent in one drawing */
  toSend: THREE.Object3D[] | null;
  batch: number;
  done: boolean;
  gone: boolean;
  /** the room is no longer next door, and its making was in the middle: it is finished in the free moments, as it was being made, and let go of then (never in the frame of a door) */
  unwanted: boolean;
  /** who waits for the room to be ready (`ready`) */
  waiters: (() => void)[];
  /** the shaders of the next few things are being made by the screen beside the page (`compileAsync`), and those things, when they are made, are to be drawn */
  compiling: boolean;
  compiled: THREE.Object3D[] | null;
  /** the shaders that are being made are waited for no longer than the walk can wait */
  hasten: (() => void) | null;
};

/** a few things given to the renderer in the place of a scene, so the shaders of these alone are asked for */
export const only = (things: readonly THREE.Object3D[]): THREE.Object3D => ({ traverse: (visit: (thing: THREE.Object3D) => void) => things.forEach(visit), traverseVisible: () => {} }) as unknown as THREE.Object3D;

/** a renderer that makes shaders without the page waiting for them (three.js with the extension KHR_parallel_shader_compile; a check's stand-in has none) */
type Compiles = { compileAsync(scene: THREE.Object3D, camera: THREE.Camera, target?: THREE.Scene | null): Promise<unknown> };

type Idle = { timeRemaining(): number; didTimeout?: boolean };
type AsksIdle = { requestIdleCallback?: (run: (deadline: Idle) => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
/** the page's clock (kit/clock.ts: the castle reads none of its own) */
const now = (): number => pageClock().now();

/**
 * `renderer` gives the renderer of the page while the stage is shown (the sending to the screen waits for it); `lights` are the lights of the stage's own scene, whose copies stand in the
 * picture nobody sees so that the shaders made there are the ones the stage asks for; `load` brings the code of a room.
 */
export function createPreparer(o: { outlook: Outlook; anisotropy: number; renderer: () => THREE.WebGLRenderer | null; lights: () => readonly THREE.Light[]; load?: (room: RoomId) => Promise<RoomModule> }): Preparer {
  // (a place of the burrow is a room for all this: made in one step it held the frame of the way down for 0.7 s)
  const load =
    (o.load as ((room: Inside) => Promise<RoomModule>) | undefined) ??
    ((room: Inside): Promise<RoomModule> => (isBurrow(room) ? import("../burrow/registry").then((m) => m.loadBurrow(room)).then(asRoom) : import("../rooms/registry").then((m) => m.loadRoom(room))));
  const jobs = new Map<Inside, Job>();
  /** the later call asked of the page when the browser has no free moments to give (its calling off), or the free moment asked for */
  let timer: (() => void) | null = null;
  let idle: number | null = null;
  let disposed = false;
  let target: THREE.WebGLRenderTarget | null = null;
  /** the scene of the picture nobody sees: copies of the stage's lights, and the room that is being sent while it is drawn */
  let stand: THREE.Scene | null = null;
  const camera = new THREE.OrthographicCamera(-PREPARE.span, PREPARE.span, PREPARE.span, -PREPARE.span, 1, PREPARE.height * 2);
  camera.position.set(0, PREPARE.height, 0);
  camera.lookAt(0, 0, 0);
  camera.layers.set(PREPARE.layer);
  camera.updateMatrixWorld();

  /** whether a job is in the middle of the making of its room: some of its things are made and the room that lets go of them is not there yet */
  const halfMade = (job: Job): boolean => job.steps !== null && job.scene === null;

  /** the rooms no longer next door whose making was begun are kept, the last PREPARE.spare of them; the older ones go (one half made is finished first, in the free moments) */
  const trim = (): void => {
    const spare = [...jobs.values()].filter((job) => job.unwanted);
    for (const job of spare.slice(0, Math.max(0, spare.length - PREPARE.spare))) if (!halfMade(job)) drop(job);
  };
  /** the jobs in the order they are worked on: a room the walk waits for, the rooms next door, then the kept ones */
  const ordered = (): Job[] => {
    const all = [...jobs.values()];
    const first = all.filter((job) => job.waiters.length > 0);
    return [...first, ...all.filter((job) => !job.unwanted && !first.includes(job)), ...all.filter((job) => job.unwanted && !first.includes(job))];
  };

  /** whether the walk waits for any room */
  const awaited = (): boolean => [...jobs.values()].some((job) => job.waiters.length > 0);
  /** whoever waits for a job is told it is ready (or gone) */
  const settle = (job: Job): void => {
    const waiting = job.waiters;
    job.waiters = [];
    waiting.forEach((tell) => tell());
  };
  /** a job is ready when its room is made and sent, or made with no renderer to send it with */
  const isReady = (job: Job): boolean => job.done || (job.scene !== null && o.renderer() === null);

  const drop = (job: Job): void => {
    job.gone = true;
    settle(job);
    jobs.delete(job.room);
    if (halfMade(job)) {
      // a room half made is finished and let go of as a whole: its things that live (a dragon, a library a room borrows) are freed only by the room they were made for
      try {
        let step = (job.steps as Generator<void, RoomScene, void>).next();
        while (!step.done) step = (job.steps as Generator<void, RoomScene, void>).next();
        job.scene = step.value;
      } catch {
        job.scene = null;
      }
    }
    job.scene?.dispose();
    job.lib.dispose();
  };

  /** one drawing into the picture nobody sees: the next few things of the room, with the lights the stage has */
  const standOf = (): THREE.Scene => {
    if (!stand) {
      stand = new THREE.Scene();
      for (const light of o.lights()) {
        const copy = light.clone();
        copy.layers.enable(PREPARE.layer);
        stand.add(copy);
      }
    }
    return stand;
  };

  /**
   * the renderer is set as it is when a room is shown (a room is raw, world/view.ts `setStage`), and drawing goes into the picture nobody sees; the function given back sets it as it was. the
   * colours the screen is given are a part of what a shader is made for: a room made ready from the world, with the world's, had every one of its shaders made again in its first frame
   */
  const asRooms = (renderer: THREE.WebGLRenderer): (() => void) => {
    target ??= new THREE.WebGLRenderTarget(PREPARE.target, PREPARE.target, { depthBuffer: true, stencilBuffer: true });
    const [before, colours] = [renderer.getRenderTarget(), renderer.outputColorSpace];
    renderer.setRenderTarget(target);
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    return () => {
      renderer.setRenderTarget(before);
      renderer.outputColorSpace = colours;
    };
  };

  /**
   * the shaders of the next few things are asked of the screen, to be made beside the page (the drawing that follows then waits for none of them: a shader made in the drawing held a frame
   * some 20 to 40 ms). the room stands in the scene of the picture nobody sees meanwhile, so its lights are counted; only the things named are made
   */
  const compile = (job: Job, renderer: THREE.WebGLRenderer & Compiles): void => {
    const scene = job.scene as RoomScene;
    const list = job.toSend as THREE.Object3D[];
    const some: THREE.Object3D[] = [];
    const place = standOf();
    const parent = scene.root.parent;
    place.add(scene.root);
    const count = (): number => renderer.info?.programs?.length ?? 0;
    const most = job.waiters.length > 0 ? PREPARE.shadersHurry : PREPARE.shaders;
    let asked: Promise<unknown>;
    /** how many new shaders this asking made */
    let fresh = 0;
    // the shaders are asked for as the drawing into the picture nobody sees asks for them, which is as a room is shown (raw colours, no tone of the sun). asked for with the settings of the
    // screen, the walk outside had each of them made twice by the door of the castle: once for the world, which never draws a room, and once more in the frame of the sending
    const back = asRooms(renderer);
    const began = now();
    try {
      // a thing at a time, till enough new shaders are asked for; a thing whose shaders are there already asks for none
      const had = count();
      while (list.length > 0 && some.length < job.batch && count() - had < most && now() - began <= PREPARE.budget) {
        const thing = list.shift() as THREE.Object3D;
        some.push(thing);
        renderer.compile?.(only([thing]), camera, place);
      }
      asked = renderer.compileAsync(only(some), camera, place);
      fresh = count() - had;
    } finally {
      back();
      place.remove(scene.root);
      if (parent) parent.add(scene.root);
    }
    // the asking is long when many shaders are new: fewer things are asked for next time
    if (now() - began > PREPARE.budget) job.batch = Math.max(1, Math.floor(job.batch / 2));
    job.compiling = true;
    const made = (): void => {
      if (!job.compiling || job.hasten !== hasten) return;
      job.compiling = false;
      job.hasten = null;
      if (job.gone) return;
      job.compiled = some;
      schedule();
    };
    // (new shaders rest a little before they are drawn with, while nobody waits for the room: the screen says they are made before it has done with them)
    const rest = (): void => {
      if (fresh > 0 && job.waiters.length === 0) pageClock().later(made, PREPARE.rest);
      else made();
    };
    const hasten = (): void => void pageClock().later(made, PREPARE.shaderMostHurry);
    job.hasten = hasten;
    if (job.waiters.length > 0) hasten();
    else pageClock().later(made, PREPARE.shaderMost);
    asked.then(rest, rest);
  };

  const send = (job: Job, renderer: THREE.WebGLRenderer, made?: THREE.Object3D[]): void => {
    const scene = job.scene as RoomScene;
    const list = job.toSend as THREE.Object3D[];
    const some = made ?? list.splice(0, job.batch);
    const place = standOf();
    const parent = scene.root.parent;
    place.add(scene.root);
    for (const thing of some) thing.layers.enable(PREPARE.layer);
    const back = asRooms(renderer);
    const began = now();
    try {
      renderer.render(place, camera);
    } finally {
      back();
      for (const thing of some) thing.layers.disable(PREPARE.layer);
      place.remove(scene.root);
      if (parent) parent.add(scene.root);
    }
    // the next drawing sends more things when this one was quick, and fewer when it was long (a shader made for the first time is long)
    const took = now() - began;
    job.batch = took < PREPARE.budget / 2 ? Math.min(64, job.batch * 2) : took > PREPARE.budget ? Math.max(1, Math.floor(job.batch / 2)) : job.batch;
  };

  /** one piece of work on a job; false when the job has nothing to do now (it is done, or waits for its code or for the renderer) */
  const work = (job: Job): boolean => {
    if (job.done || !job.module) return false;
    if (!job.record) {
      job.record = recordRoom(job.module);
      return true;
    }
    if (!job.scene) {
      job.steps ??= realizeRoomSteps(job.module, job.lib, o.outlook, job.record);
      const step = job.steps.next();
      if (step.done) {
        job.scene = step.value;
        job.toSend = [];
        job.scene.root.traverse((thing) => {
          // the lights of the room stand in every one of the drawings, so the shaders are made for the number of lights the room has
          if ((thing as THREE.Light).isLight) thing.layers.enable(PREPARE.layer);
          else if ((thing as THREE.Mesh).isMesh || (thing as THREE.Points).isPoints || (thing as THREE.Sprite).isSprite) job.toSend?.push(thing);
        });
        if (job.unwanted) trim();
        if (isReady(job)) settle(job);
      }
      return true;
    }
    const renderer = o.renderer();
    if (!renderer || job.compiling) return false;
    if (job.compiled) {
      const made = job.compiled;
      job.compiled = null;
      send(job, renderer, made);
      return true;
    }
    if (job.toSend && job.toSend.length > 0) {
      if (typeof (renderer as Partial<Compiles>).compileAsync === "function") compile(job, renderer as THREE.WebGLRenderer & Compiles);
      else send(job, renderer);
      return true;
    }
    job.done = true;
    job.toSend = null;
    settle(job);
    return false;
  };

  const turn = (deadline?: Idle): void => {
    timer = null;
    idle = null;
    if (disposed) return;
    const began = now();
    // while the walk waits for a room the moments are longer: the screen of the passage hides the room, and it is wanted soon
    const budget = awaited() ? PREPARE.hurry : PREPARE.budget;
    const free = deadline && !deadline.didTimeout ? deadline : null;
    const left = (): number => Math.min(budget - (now() - began), free ? free.timeRemaining() : budget);
    let worked = true;
    // one job at a time, in the order they were asked for: the first room is whole before the second is begun
    while (worked && left() > 0) {
      worked = false;
      for (const job of ordered()) {
        if (work(job)) {
          worked = true;
          break;
        }
      }
    }
    // a job whose shaders are being made waits for them, and is worked on again when they are made (`compile`)
    if ([...jobs.values()].some((job) => !job.done && !job.compiling && job.module && (job.scene === null || o.renderer() !== null))) schedule();
  };

  const schedule = (): void => {
    if (disposed || timer !== null || idle !== null) return;
    const asks = globalThis as unknown as AsksIdle;
    if (typeof asks.requestIdleCallback === "function") idle = asks.requestIdleCallback(turn, { timeout: awaited() ? PREPARE.lateHurry : PREPARE.late });
    else timer = pageClock().later(() => turn(), PREPARE.wait);
  };
  /** the moment asked for before anybody waited may be far: it is asked for again, sooner */
  const sooner = (): void => {
    const asks = globalThis as unknown as AsksIdle;
    if (idle !== null && typeof asks.cancelIdleCallback === "function") {
      asks.cancelIdleCallback(idle);
      idle = null;
    }
    schedule();
  };

  /** a room is begun: its library, and its code asked for */
  const begin = (room: Inside): void => {
    if (jobs.has(room)) return;
    const job: Job = { room, lib: new Library(o.anisotropy), module: null, record: null, steps: null, scene: null, toSend: null, batch: 1, done: false, gone: false, unwanted: false, waiters: [], compiling: false, compiled: null, hasten: null };
    jobs.set(room, job);
    load(room).then(
      (module) => {
        if (job.gone) return;
        job.module = module;
        schedule();
      },
      () => {
        if (!job.gone) drop(job);
      },
    );
  };

  return {
    want(rooms) {
      if (disposed) return;
      for (const job of [...jobs.values()]) {
        job.unwanted = !rooms.includes(job.room);
        // a room whose making was not begun is let go of now; one begun is kept a while (trim)
        if (job.unwanted && job.steps === null) drop(job);
      }
      trim();
      for (const room of rooms) begin(room);
      schedule();
    },
    add(room) {
      if (disposed) return;
      const known = jobs.get(room);
      if (known) known.unwanted = false;
      else begin(room);
      schedule();
    },
    ready(room) {
      const job = jobs.get(room);
      if (!job || isReady(job)) return Promise.resolve();
      return new Promise<void>((tell) => {
        job.waiters.push(tell);
        job.hasten?.();
        sooner();
      });
    },
    take(room) {
      const job = jobs.get(room);
      if (!job || !job.module) return null;
      jobs.delete(room);
      job.gone = true;
      settle(job);
      if (!job.scene) {
        job.steps ??= realizeRoomSteps(job.module, job.lib, o.outlook, job.record ?? recordRoom(job.module));
        let step = job.steps.next();
        while (!step.done) step = job.steps.next();
        job.scene = step.value;
      }
      return { lib: job.lib, scene: job.scene };
    },
    held: () => [...jobs.values()].map((job) => ({ room: job.room, ready: job.done })),
    dispose() {
      disposed = true;
      timer?.();
      const asks = globalThis as unknown as { cancelIdleCallback?: (id: number) => void };
      if (idle !== null) asks.cancelIdleCallback?.(idle);
      timer = null;
      idle = null;
      for (const job of [...jobs.values()]) drop(job);
      target?.dispose();
      target = null;
    },
  };
}
