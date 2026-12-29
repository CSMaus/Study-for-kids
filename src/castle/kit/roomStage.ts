import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Driver, Stage, Tick } from "@/world/guest";
import * as P from "../palette";
import type { RoomId } from "../ids";
import type { Layers, RoomModule, View, ViewName } from "../types";
import { raw, type Library } from "./library";
import { skyOutlook, type Outlook } from "./outlook";
import { createPreparer, roomsNextTo, type Inside, type Preparer } from "./prepare";
import { realizeRoom, type RoomScene } from "./realize";

/**
 * the scene of a room as a stage of the world's one frame loop (world/guest.ts): its lights, its camera and the controls of the fly-round. it holds one room
 * at a time, made from a module and the library of the page; it flies the camera to the views the room's data names, turns it round the room, and gives
 * the room the evening, as the number of the night the world's loop gives each frame. it starts no loop of its own.
 */

const FOV_WIDE = 45;
const FOV_TALL = 62;
const NEAR_PLANE = 0.2;
const FAR_PLANE = 700;
const FLY_TIME = 0.9;
const SPIN_RATE = 0.2;
const DAMPING = 0.12;
const NEAREST = 3;
const FARTHEST = 140;
const POLAR_MOST = 1.5;
/** the light of a room by day, in parts of π (the hero is lit to these in a room, walk/heroBody.ts HERO_ROOM_GAIN) */
export const AMBIENT_DAY_LEVEL = 0.46;
const AMBIENT_EVE_DROP = 0.14;
export const SUN_DAY_LEVEL = 0.42;
const SUN_EVE_DROP = 0.36;
const MOON_LEVEL = 0.3;
const PIXEL_RATIO = 1.5;
const SUN_AT: readonly [number, number, number] = [6, 20, 12];
const MOON_AT: readonly [number, number, number] = [-4, 9, -14];
/** how often the stage asks which rooms are next door, in seconds of the story */
const WANT_EVERY = 2;

export type RoomStage = Stage & {
  /** the room that is shown now, or null */
  readonly room: RoomScene | null;
  /** shows a room in place of the one before; the camera goes to its main view. `using` is the library the room is made with (the walk gives each room its own, to let go of it when it is far), the stage's by default */
  show(module: RoomModule, using?: Library): RoomScene;
  /** the camera goes to a view of the room, flying or at once */
  goTo(name: ViewName, fly: boolean): void;
  /** the camera goes to a place, flying or at once (a walk, a seat) */
  goToView(view: View, fly: boolean): void;
  setSpin(on: boolean): void;
  setLayers(layers: Layers, animate?: boolean): void;
  /** walls hide when the camera passes them (the fly-round); a walk shows them all */
  setCut(on: boolean): void;
  /**
   * the rooms to be made ahead while the stage is not shown (the walk outside, near the castle's entrance), with the renderer of the page lent for sending them to the screen (the stage has
   * its own only while it is shown); an empty list lets them go as the rooms next door are let go of
   */
  prepare(rooms: readonly RoomId[], renderer: THREE.WebGLRenderer | null): void;
  /**
   * when the room may be shown with `using` without being made in one long step: it is made ahead (begun now when it was not), a little in each free moment and more while this is waited for.
   * at once when the room is kept with that library, or the library has made something already (the room is made as before)
   */
  ready(room: Inside, using: Library, renderer: THREE.WebGLRenderer | null): Promise<void>;
  /** a driver (the walk) leads the camera in place of the controls of the fly-round, with its own planes, and every wall is shown; null gives the camera back */
  lead(driver: Driver | null): void;
  dispose(): void;
};

export function createRoomStage(lib: Library, outlook: Outlook = skyOutlook(lib)): RoomStage {
  const scene = new THREE.Scene();
  const background = new THREE.Color();
  const dayBackground = raw(P.BACKGROUND_DAY);
  const eveBackground = raw(P.BACKGROUND_EVE);
  scene.background = background;
  const camera = new THREE.PerspectiveCamera(FOV_WIDE, 1, NEAR_PLANE, FAR_PLANE);
  const ambient = new THREE.AmbientLight(raw(P.AMBIENT_DAY), AMBIENT_DAY_LEVEL * Math.PI);
  const sun = new THREE.DirectionalLight(raw(P.SUN), SUN_DAY_LEVEL * Math.PI);
  sun.position.set(...SUN_AT);
  const moon = new THREE.DirectionalLight(raw(P.MOON), 0);
  moon.position.set(...MOON_AT);
  scene.add(ambient, sun, moon);
  const ambientDay = raw(P.AMBIENT_DAY);
  const ambientEve = raw(P.AMBIENT_EVE);

  let controls: OrbitControls | null = null;
  let redraw: () => void = () => {};
  let room: RoomScene | null = null;
  let spin = false;
  let cut = true;
  /** whoever leads the camera now (the walk), and whether the walls hid before it did */
  let leader: Driver | null = null;
  let cutBefore = true;
  let fly: { from: View; to: View; t: number } | null = null;
  /** where the camera looks, kept here when there are no controls yet */
  const look = new THREE.Vector3();

  /**
   * the rooms made with a library of their own (the walk gives each room one, and lets go of it when the room is farther than two doors): each is kept whole, by its library, and goes when
   * its library goes. coming back into such a room makes nothing again: not its geometry, not the dragon of the nest. the rooms one open door away from the room that is shown are made
   * ahead of time, a little in each free moment (kit/prepare.ts), and a room made so is given to the library the walk brings for it.
   */
  const kept = new Map<Library, RoomScene>();
  const keptOf = (shown: RoomScene): boolean => [...kept.values()].includes(shown);
  let renderer: THREE.WebGLRenderer | null = null;
  /** the renderer of the page lent while the stage is not shown, for the rooms made ahead from outside */
  let lent: THREE.WebGLRenderer | null = null;
  let preparer: Preparer | null = null;
  let sinceWanted = 0;
  const preparerFor = (anisotropy: number): Preparer => (preparer ??= createPreparer({ outlook, anisotropy, renderer: () => renderer ?? lent, lights: () => [ambient, sun, moon] }));
  const roomWith = (module: RoomModule, using: Library): RoomScene => {
    const known = kept.get(using);
    if (known && known.data.id === module.data.id) return known;
    const prep = preparerFor(using.anisotropy);
    // the room made ahead is taken only by a library that made nothing yet (it takes all of the other's); else the room is made now, as before
    const ahead = using.fresh ? prep.take(module.data.id) : null;
    let made: RoomScene;
    if (ahead && using.adopt(ahead.lib)) {
      ahead.scene.rehome(using);
      made = ahead.scene;
    } else {
      if (ahead) {
        ahead.scene.dispose();
        ahead.lib.dispose();
      }
      made = realizeRoom(module, using, outlook);
    }
    kept.set(using, made);
    // the library goes (the room is far, or the walk is left): the room goes with it
    using.keep({
      dispose() {
        if (kept.get(using) === made) kept.delete(using);
        if (room === made) room = null;
        made.dispose();
      },
    });
    return made;
  };
  /** the rooms that are to be ready: one open door from the room shown, those that are kept already left out */
  const wantNear = (): void => {
    if (!preparer || !room || !keptOf(room)) return;
    const here = room;
    const have = new Set([...kept.values()].map((r) => r.data.id));
    preparer.want(roomsNextTo(here.data.id, (door) => here.isSealed(door)).filter((id) => !have.has(id)));
  };

  const pose = (): View => ({ position: [camera.position.x, camera.position.y, camera.position.z], target: [(controls?.target ?? look).x, (controls?.target ?? look).y, (controls?.target ?? look).z] });
  const place = (v: View) => {
    camera.position.set(...v.position);
    look.set(...v.target);
    controls?.target.set(...v.target);
    camera.lookAt(look);
    controls?.update();
    redraw();
  };

  const stage: RoomStage = {
    scene,
    camera,
    pixelRatioMax: PIXEL_RATIO,
    raw: true,
    get room() {
      return room;
    },
    attach(canvas, ask, gl) {
      redraw = ask;
      renderer = gl ?? null;
      controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.dampingFactor = DAMPING;
      controls.minDistance = NEAREST;
      controls.maxDistance = FARTHEST;
      controls.maxPolarAngle = POLAR_MOST;
      controls.target.copy(look);
      controls.enabled = leader === null;
      controls.addEventListener("change", ask);
      controls.update();
    },
    detach() {
      controls?.dispose();
      controls = null;
      redraw = () => {};
      renderer = null;
    },
    resize(width, height, right = 0, bottom = 0) {
      const w = Math.max(1, width - right);
      const h = Math.max(1, height - bottom);
      camera.aspect = w / h;
      camera.fov = w < h ? FOV_TALL : FOV_WIDE;
      // a dialogue covers a part of the picture: the room is framed for the part left free, and drawn over the whole
      if (right > 0 || bottom > 0) camera.setViewOffset(w, h, 0, 0, width, height);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    },
    beforeDraw: (r) => leader?.beforeDraw?.(r),
    advance(tick: Tick) {
      let led = false;
      if (leader) {
        const f = leader.frame(tick, camera.aspect);
        camera.near = f.near;
        camera.far = f.far;
        if (f.fov !== undefined) camera.fov = f.fov;
        camera.position.set(...f.position);
        look.set(...f.target);
        camera.lookAt(look);
        camera.updateProjectionMatrix();
        led = f.moving;
      }
      // the walk has the camera while it leads: no flight, no turning round the room, no controls
      if (!leader && fly) {
        fly.t = tick.still ? 1 : Math.min(1, fly.t + tick.dt / FLY_TIME);
        const a = fly.t * fly.t * (3 - 2 * fly.t);
        const p = fly.from.position.map((v, i) => v + (fly!.to.position[i] - v) * a);
        const q = fly.from.target.map((v, i) => v + (fly!.to.target[i] - v) * a);
        camera.position.set(p[0], p[1], p[2]);
        (controls?.target ?? look).set(q[0], q[1], q[2]);
        if (fly.t >= 1) fly = null;
      }
      const aim = controls?.target ?? look;
      if (!leader && spin && !tick.still) {
        const dx = camera.position.x - aim.x;
        const dz = camera.position.z - aim.z;
        const an = tick.dt * SPIN_RATE;
        const c = Math.cos(an);
        const s = Math.sin(an);
        camera.position.x = aim.x + dx * c - dz * s;
        camera.position.z = aim.z + dx * s + dz * c;
      }
      if (!leader && controls) {
        // the controls coast only while the story is in motion, so a still picture is drawn once for each move
        controls.enableDamping = !tick.still;
        controls.update();
      } else if (!leader) camera.lookAt(aim);
      const eve = tick.night;
      // (a place with all its light of its own, the hall of the burrow, has none of the three lamps of the stage: it is dark but for what glows in it)
      const lamps = room?.data.ownLight ? 0 : 1;
      ambient.intensity = (AMBIENT_DAY_LEVEL - AMBIENT_EVE_DROP * eve) * Math.PI * lamps;
      ambient.color.copy(ambientDay).lerp(ambientEve, eve);
      sun.intensity = (SUN_DAY_LEVEL - SUN_EVE_DROP * eve) * Math.PI * lamps;
      moon.intensity = MOON_LEVEL * eve * Math.PI * lamps;
      background.copy(dayBackground).lerp(eveBackground, eve);
      const moved = room?.update(tick, camera, { cut }) ?? false;
      // which rooms are next door is asked again now and then: a seal comes off a door while the child stands in the room
      sinceWanted += tick.dt;
      if (sinceWanted >= WANT_EVERY) {
        sinceWanted = 0;
        wantNear();
      }
      // the room breathes (fire, banners, fog) whenever the story is in motion; with less motion it stands, and is drawn when something asks
      return !tick.still || moved || led;
    },
    lead(driver) {
      if (driver === leader) return;
      if (driver && !leader) cutBefore = cut;
      leader = driver;
      cut = driver ? false : cutBefore;
      if (controls) controls.enabled = driver === null;
      // the camera of the fly-round has its own planes and angle again
      if (!driver) {
        camera.near = NEAR_PLANE;
        camera.far = FAR_PLANE;
        camera.updateProjectionMatrix();
      }
      redraw();
    },
    show(module, using = lib) {
      // the room before: one made with the stage's own library goes; one made with a library of its own stays whole with that library, out of the scene
      if (room) {
        if (keptOf(room)) room.root.removeFromParent();
        else room.dispose();
      }
      room = using === lib ? realizeRoom(module, using, outlook) : roomWith(module, using);
      scene.add(room.root);
      place(module.data.views.main);
      fly = null;
      sinceWanted = WANT_EVERY;
      return room;
    },
    goTo(name, animate) {
      if (room) stage.goToView(room.data.views[name], animate);
    },
    goToView(view, animate) {
      spin = false;
      if (animate) fly = { from: pose(), to: view, t: 0 };
      else {
        fly = null;
        place(view);
      }
      redraw();
    },
    setSpin(on) {
      spin = on;
      redraw();
    },
    setLayers(layers, animate = false) {
      room?.setLayers(layers, animate);
      redraw();
    },
    setCut(on) {
      cut = on;
      redraw();
    },
    prepare(rooms, gl) {
      lent = gl;
      if (rooms.length === 0 && !preparer) return;
      preparerFor(lib.anisotropy).want(rooms);
    },
    ready(id, using, gl) {
      if (gl) lent = gl;
      const known = kept.get(using);
      if ((known && known.data.id === id) || !using.fresh) return Promise.resolve();
      const prep = preparerFor(using.anisotropy);
      prep.add(id);
      return prep.ready(id);
    },
    dispose() {
      stage.detach();
      preparer?.dispose();
      preparer = null;
      room?.dispose();
      room = null;
      for (const made of [...kept.values()]) made.dispose();
      kept.clear();
      outlook.dispose();
    },
  };
  return stage;
}
