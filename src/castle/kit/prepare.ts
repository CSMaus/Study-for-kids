import * as THREE from "three";
import { LINKS, type DoorId, type RoomId } from "../ids";
import type { RoomModule } from "../types";
import { recordRoom, type Builder } from "./builder";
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
  /** the side of the picture nobody sees, in pixels */
  target: 8,
  /** the layer of three.js the things that are being sent are put in for the one drawing */
  layer: 31,
  /** how far from the middle of a room the camera of that drawing sees, in blocks, and how high it stands */
  span: 700,
  height: 2000,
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

export type Prepared = { lib: Library; scene: RoomScene };

export type Preparer = {
  /** the rooms that are to be ready now: those not named are let go of, those named and not begun are begun */
  want(rooms: readonly RoomId[]): void;
  /** the room made ahead, with its library, given to whoever shows it (and no longer held here); what was not made yet of it is made at once. null when it was not begun or its code has not come */
  take(room: RoomId): Prepared | null;
  /** the rooms that are held ready or are being made, for the checks */
  held(): { room: RoomId; ready: boolean }[];
  dispose(): void;
};

type Job = {
  room: RoomId;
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
};

type Idle = { timeRemaining(): number };
const now = (): number => performance.now();

/**
 * `renderer` gives the renderer of the page while the stage is shown (the sending to the screen waits for it); `lights` are the lights of the stage's own scene, whose copies stand in the
 * picture nobody sees so that the shaders made there are the ones the stage asks for; `load` brings the code of a room.
 */
export function createPreparer(o: { outlook: Outlook; anisotropy: number; renderer: () => THREE.WebGLRenderer | null; lights: () => readonly THREE.Light[]; load?: (room: RoomId) => Promise<RoomModule> }): Preparer {
  const load = o.load ?? ((room: RoomId) => import("../rooms/registry").then((m) => m.loadRoom(room)));
  const jobs = new Map<RoomId, Job>();
  let timer: number | null = null;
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

  const drop = (job: Job): void => {
    job.gone = true;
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
  const send = (job: Job, renderer: THREE.WebGLRenderer): void => {
    const scene = job.scene as RoomScene;
    const list = job.toSend as THREE.Object3D[];
    const some = list.splice(0, job.batch);
    target ??= new THREE.WebGLRenderTarget(PREPARE.target, PREPARE.target, { depthBuffer: true, stencilBuffer: true });
    if (!stand) {
      stand = new THREE.Scene();
      for (const light of o.lights()) {
        const copy = light.clone();
        copy.layers.enable(PREPARE.layer);
        stand.add(copy);
      }
    }
    const place = stand;
    const parent = scene.root.parent;
    place.add(scene.root);
    for (const thing of some) thing.layers.enable(PREPARE.layer);
    const before = renderer.getRenderTarget();
    const began = now();
    try {
      renderer.setRenderTarget(target);
      renderer.render(place, camera);
    } finally {
      renderer.setRenderTarget(before);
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
        if (job.unwanted) drop(job);
      }
      return true;
    }
    const renderer = o.renderer();
    if (!renderer) return false;
    if (job.toSend && job.toSend.length > 0) {
      send(job, renderer);
      return true;
    }
    job.done = true;
    job.toSend = null;
    return false;
  };

  const turn = (deadline?: Idle): void => {
    timer = null;
    idle = null;
    if (disposed) return;
    const began = now();
    const left = (): number => Math.min(PREPARE.budget - (now() - began), deadline ? deadline.timeRemaining() : PREPARE.budget);
    let worked = true;
    // one job at a time, in the order they were asked for: the first room is whole before the second is begun
    while (worked && left() > 0) {
      worked = false;
      for (const job of jobs.values()) {
        if (work(job)) {
          worked = true;
          break;
        }
      }
    }
    if ([...jobs.values()].some((job) => !job.done && job.module && (job.scene === null || o.renderer() !== null))) schedule();
  };

  const schedule = (): void => {
    if (disposed || timer !== null || idle !== null) return;
    const asks = globalThis as unknown as { requestIdleCallback?: (run: (deadline: Idle) => void, o?: { timeout: number }) => number };
    if (typeof asks.requestIdleCallback === "function") idle = asks.requestIdleCallback(turn, { timeout: 1000 });
    else timer = setTimeout(turn, PREPARE.wait) as unknown as number;
  };

  return {
    want(rooms) {
      if (disposed) return;
      for (const job of [...jobs.values()]) {
        job.unwanted = !rooms.includes(job.room);
        if (job.unwanted && !halfMade(job)) drop(job);
      }
      for (const room of rooms) {
        if (jobs.has(room)) continue;
        const job: Job = { room, lib: new Library(o.anisotropy), module: null, record: null, steps: null, scene: null, toSend: null, batch: 1, done: false, gone: false, unwanted: false };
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
      }
      schedule();
    },
    take(room) {
      const job = jobs.get(room);
      if (!job || !job.module) return null;
      jobs.delete(room);
      job.gone = true;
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
      if (timer !== null) clearTimeout(timer);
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
