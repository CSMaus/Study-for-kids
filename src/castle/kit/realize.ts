import * as THREE from "three";
import { lookMode } from "@/look/mode";
import { softBoxes } from "@/look/softBox";
import type { Tick } from "@/world/guest";
import { MAP_ALWAYS } from "@/world/topmap";
import type { DoorId } from "../ids";
import { SPECULAR_DIM } from "../palette";
import type { Item, Layer, Layers, Live, MaterialSpec, RoomData, RoomModule, Slot, Wall } from "../types";
import { LAYERS } from "../types";
import { recordRoom, type Builder } from "./builder";
import { makeChest, moveChest, type ChestRig } from "./chest";
import { fogPainter, GLASS, HALO, PATCH, type Painter } from "./effects";
import { GLASS_OFFSET, PATCH_DEPTH, PATCH_HEIGHT, PATCH_REACH, PATCH_SILL } from "./faces";
import { foliage, plantBoxes } from "./foliage";
import { raw, type Library } from "./library";
import { RELEASE, lendOutlook, type Outlook } from "./outlook";
import { archPts } from "./window";

/**
 * a room drawn: the record of its builder made into three.js things. a box is one instance of the batch of its material; a pattern that repeats is one
 * clone of its material; things that hide with a wall, or above a height of the camera, are in a group of their own; the three layers are three groups, so
 * the set and the finds can be shown and taken away. every frame it is given the story's tick and the camera, and it sets the evening, the glow, the fire
 * that breathes, the banners that sway, the fog that drifts and the walls that hide.
 */

/**
 * a point light of the prototype fell off as (1 - d / reach) to the power 1.4, with nothing of the square of the distance in it (three.js r128, sums not
 * physical). this three.js divides by d to the power of the decay and ends the light at its reach. a decay of 0.5 follows the old fall within a tenth of
 * its strength from a tenth of the reach to four fifths of it; the gain is the one that made the evening sheet of the bedroom as bright as the prototype's
 * (a little above the one that makes the two equal at half the reach, 0.43). the lamps do not burn a spot on what is near them.
 */
const POINT_DECAY = 0.5;
const POINT_GAIN = 0.5;
const POINT_MID = 2;
const GROW_TIME = 1.5;
const FOG_LEVELS: readonly number[] = [0.28, 0.56];
const SWAY_RATE = 0.7;
const SWAY_MOST = 0.025;
const EDGE_CUT = 0.2;
const HALO_SIZE = 2.6;
const NIGHT_GLOW = 0.35;
const GROW_FLOOR = 0.0001;
const ease = (a: number): number => a * a * (3 - 2 * a);

/** the strength of a point light in this version of three.js for the strength it had in the prototype (r128, decay 1.4, physical sums off) */
export function pointStrength(base: number, reach: number): number {
  return base * Math.PI * POINT_GAIN * Math.pow(reach / POINT_MID, POINT_DECAY);
}

export type RoomScene = {
  root: THREE.Group;
  data: RoomData;
  items: readonly Item[];
  /** which layers are shown; when `animate`, the set and the finds that were not shown before grow up from the floor, and the chests open */
  setLayers(layers: Layers, animate?: boolean): void;
  /** the seal of a door: shown, or gone and the fog of the open doorway in its place */
  setSealed(door: DoorId, sealed: boolean): void;
  /** one frame; true when a thing of the room's own (a `Live` that gave a `frame`) moved */
  update(tick: Tick, camera: THREE.Camera, o?: { cut?: boolean }): boolean;
  /** how many things the room asks the screen to draw now */
  draws(): number;
  /** a layer is still growing up from the floor (what was given is not yet as it will stand) */
  growing(): boolean;
  /** whether the seal of a door is shown now (a door that has no seal is not sealed) */
  isSealed(door: DoorId): boolean;
  /** the library the room was made with was taken up by another (kit/library.ts, `adopt`): the room reads the glows and what is shared from that one from now on */
  rehome(lib: Library): void;
  /**
   * the room goes: everything that was made for this drawing of it is let go of (its geometries, the materials and textures that are not the library's own and shared, the views of its
   * windows, the things of its own that live). a room drawn again does not add to what the screen holds. it may be called more than once.
   */
  dispose(): void;
};

/** lets go of everything under a root that the library does not share: geometries, materials, the textures on those materials, and what asked to be told (`RELEASE`) */
function letGoUnder(root: THREE.Object3D, lib: Library): void {
  const seen = new Set<object>();
  const once = (thing: { dispose(): void } | null | undefined): void => {
    if (!thing || seen.has(thing) || lib.owns(thing)) return;
    seen.add(thing);
    thing.dispose();
  };
  root.traverse((o) => {
    const release = o.userData[RELEASE] as (() => void) | undefined;
    if (typeof release === "function") {
      delete o.userData[RELEASE];
      release();
    }
    const drawn = o as THREE.Mesh;
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    // a sprite's geometry is one for every sprite of the page (three.js makes it once): it is not the room's; nor is one marked shared (the view of a side, the dragon's model), whose owner lets go of it
    if (drawn.geometry && !(o as THREE.Sprite).isSprite && drawn.geometry.userData.shared !== true) once(drawn.geometry);
    const materials = Array.isArray(drawn.material) ? drawn.material : drawn.material ? [drawn.material] : [];
    for (const material of materials) {
      if (lib.owns(material) || material.userData.shared === true) continue;
      for (const value of Object.values(material)) if ((value as THREE.Texture | null)?.isTexture) once(value as THREE.Texture);
      once(material);
    }
  });
}

type Shared = { leaves: THREE.MeshLambertMaterial; glass: THREE.MeshBasicMaterial; patch: THREE.MeshBasicMaterial; halo: THREE.PointsMaterial };
const shared = new WeakMap<Library, Shared>();

/** the glass, the daylight patch and the halo material, one of each for a page */
function sharedOf(lib: Library): Shared {
  const known = shared.get(lib);
  if (known) return known;
  const tex = (p: Painter, smooth: boolean) => lib.picture(p.id, p.width, p.height, p.paint, { smooth });
  const made: Shared = {
    leaves: lib.hold(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })),
    glass: lib.hold(new THREE.MeshBasicMaterial({ map: tex(GLASS, false), transparent: true, depthWrite: false })),
    patch: lib.hold(new THREE.MeshBasicMaterial({ map: tex(PATCH, true), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 })),
    halo: lib.hold(new THREE.PointsMaterial({ map: tex(HALO, true), size: HALO_SIZE, sizeAttenuation: true, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.2 })),
  };
  shared.set(lib, made);
  return made;
}

/** the little panes of glint, laid by the leaves of the lattice and not in a grid of blocks (the prototype's paneGlass) */
function paneGlass(rects: readonly (readonly [number, number, number, number])[], extra: readonly (readonly [number, number, number])[]): THREE.BufferGeometry {
  const ps: number[] = [];
  const uv: number[] = [];
  const ix: number[] = [];
  const q = (x0: number, y0: number, x1: number, y1: number, k: number) => {
    const n = ps.length / 3;
    const ua = k === 2 ? 0.75 : k / 3;
    const ub = k === 2 ? 0.9 : (k + 1) / 3;
    ps.push(x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0);
    uv.push(ua, k === 2 ? 0.4 : 0, ub, k === 2 ? 0.4 : 0, ub, k === 2 ? 0.6 : 1, ua, k === 2 ? 0.6 : 1);
    ix.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  for (const [xa, ya, xb, yb] of rects) {
    const s = Math.min(0.8, (xb - xa) * 0.5, (yb - ya) * 0.5);
    q(xa + 0.1, yb - 0.1 - s, xa + 0.1 + s, yb - 0.1, 0);
    if (yb - ya > 2 * s + 0.3) q(xb - 0.1 - s, ya + 0.1, xb - 0.1, ya + 0.1 + s, 1);
    q(xa, yb - 0.05, xb, yb, 2);
    q(xa, ya, xa + 0.05, yb - 0.05, 2);
  }
  for (const e of extra) q(e[0] - e[2] / 2, e[1] - e[2] / 2, e[0] + e[2] / 2, e[1] + e[2] / 2, 0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(ix);
  return geo;
}

export function realizeRoom(module: RoomModule, lib: Library, outlook: Outlook, record: Builder = recordRoom(module)): RoomScene {
  const steps = realizeRoomSteps(module, lib, outlook, record);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/**
 * the same room drawn a thing at a time: each `next` makes one thing of the record (or one batch of boxes) and the last gives the room. a room that is made ahead of time, while the child
 * walks in the room next door, is made by a few of these in each free moment and never in one long frame (kit/prepare.ts); `realizeRoom` runs them all at once.
 */
export function* realizeRoomSteps(module: RoomModule, first: Library, outlook: Outlook, record: Builder = recordRoom(module)): Generator<void, RoomScene, void> {
  let lib = first;
  let gone = false;
  const data = module.data;
  const items = record.items;
  const fx = sharedOf(lib);
  // what is made for this drawing of the room is the room's own: it is let go of when the room goes (`dispose`), and the library keeps only what it shares between rooms
  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const root = new THREE.Group();
  const layerGroup = {} as Record<Layer, THREE.Group>;
  for (const l of LAYERS) {
    layerGroup[l] = new THREE.Group();
    root.add(layerGroup[l]);
  }

  /* ---------- the groups: one for each layer, the wall it hides with, the height it hides above, and the door whose seal or open doorway it is ---------- */
  type Bucket = { group: THREE.Group; slot: Slot };
  const buckets = new Map<string, Bucket>();
  const bucketOf = (s: Slot): THREE.Group => {
    const own = s.part.startsWith("seal.") || s.part.startsWith("open.") ? s.part : "";
    const key = `${s.layer}|${s.wall ?? ""}|${s.above ?? ""}|${own}`;
    let b = buckets.get(key);
    if (!b) {
      const group = new THREE.Group();
      // a group that hides only for where the camera is (a wall it is beyond, what is over its height) is on the small map all the same: the map does not hang on the camera
      if (!own && (s.wall !== undefined || s.above !== undefined)) group.userData[MAP_ALWAYS] = true;
      layerGroup[s.layer].add(group);
      b = { group, slot: s };
      buckets.set(key, b);
    }
    return b.group;
  };

  /* ---------- the things of the record ---------- */
  const batches = new Map<THREE.Group, Map<THREE.Material, { at: readonly [number, number, number]; size: readonly [number, number, number] }[]>>();
  const halos = new Map<THREE.Group, number[]>();
  const rigs: { rig: ChestRig; layer: Layer }[] = [];
  const lights: { light: THREE.PointLight; layer: Layer; weight: number; reach: number }[] = [];
  const sways: { pivot: THREE.Object3D; phase: number; axis: "x" | "z" }[] = [];
  const drifts: { map: THREE.Texture; phase: number; sign: number }[] = [];
  const spins: { object: THREE.Object3D; rate: number }[] = [];
  const lives: Live[] = [];
  const grown = new Set<Item>();
  const own = <T extends { dispose(): void }>(thing: T): T => thing;

  const materialOf = (spec: MaterialSpec, repeat?: readonly [number, number]): THREE.Material => (repeat ? lib.repeated(spec, repeat[0], repeat[1]) : lib.material(spec));

  // (the new look: the green boxes of the pots and vases are leaves, and the small blocks on them flowers; each group has one shape of them, kit/foliage.ts)
  if (lookMode() === "new") {
    const plants = plantBoxes(items);
    [...plants.leaves, ...plants.blooms, ...plants.grains].forEach((b) => grown.add(b));
    for (const g of new Set(plants.leaves.map(bucketOf))) {
      g.add(new THREE.Mesh(own(foliage(plants.leaves.filter((b) => bucketOf(b) === g), plants.blooms.filter((b) => bucketOf(b) === g))), fx.leaves));
      yield;
    }
  }

  for (const it of items) {
    if (it.kind === "box") {
      if (grown.has(it)) continue;
      const g = bucketOf(it);
      const per = batches.get(g) ?? new Map();
      batches.set(g, per);
      const m = materialOf(it.mat, it.repeat);
      per.set(m, [...(per.get(m) ?? []), { at: it.at, size: it.size }]);
    } else if (it.kind === "halo") {
      const g = bucketOf(it);
      halos.set(g, [...(halos.get(g) ?? []), ...it.at]);
    } else if (it.kind === "bar") {
      const d = new THREE.Vector3(...it.to).sub(new THREE.Vector3(...it.from));
      const mesh = new THREE.Mesh(BOX, lib.material(it.mat));
      mesh.scale.set(it.thick, d.length(), it.thick);
      mesh.position.set(...it.from).addScaledVector(d, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      bucketOf(it).add(mesh);
    } else if (it.kind === "carpet") {
      const mesh = new THREE.Mesh(own(new THREE.PlaneGeometry(it.size[0], it.size[1])), lib.carpet(it.texture, it.size[1] / it.size[0], it.offset));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(...it.at);
      bucketOf(it).add(mesh);
    } else if (it.kind === "picture") {
      const map = lib.picture(`picture.${it.id}`, it.canvas[0], it.canvas[1], it.paint);
      const shines = it.glow ? { emissive: new THREE.Color().setRGB(1, 1, 1, THREE.LinearSRGBColorSpace), emissiveMap: map, emissiveIntensity: it.glow } : {};
      const mesh = new THREE.Mesh(own(new THREE.PlaneGeometry(it.size[0], it.size[1])), own(new THREE.MeshPhongMaterial({ map, shininess: 4, specular: raw(SPECULAR_DIM), ...shines })));
      mesh.rotation.y = it.turn;
      mesh.position.set(...it.at);
      bucketOf(it).add(mesh);
    } else if (it.kind === "fog") {
      const p = fogPainter(it.tint);
      const map = lib.picture(p.id, p.width, p.height, p.paint, { clamp: false, smooth: true });
      const g = bucketOf(it);
      const [x, y, z] = it.at;
      const back = new THREE.Mesh(own(new THREE.PlaneGeometry(it.size[0], it.size[1])), own(new THREE.MeshBasicMaterial({ map })));
      back.rotation.y = it.turn;
      back.position.set(x, y, z);
      g.add(back);
      FOG_LEVELS.forEach((o, i) => {
        const t2 = own(map.clone());
        t2.needsUpdate = true;
        t2.wrapS = t2.wrapT = THREE.RepeatWrapping;
        t2.repeat.set(0.7, 0.7);
        const m = own(new THREE.MeshBasicMaterial({ map: t2, transparent: true, opacity: 0.34, depthWrite: false }));
        const mesh = new THREE.Mesh(back.geometry, m);
        mesh.rotation.y = it.turn;
        mesh.position.set(x + Math.sin(it.turn) * o, y, z + Math.cos(it.turn) * o);
        g.add(mesh);
        drifts.push({ map: t2, phase: i * 2.1 + x + z, sign: i ? -1 : 1 });
      });
    } else if (it.kind === "window") {
      const g = bucketOf(it);
      const [w, h] = it.size;
      const spot = data.windows.find((s) => s.id === it.spot);
      const faces: Wall = spot?.faces ?? "n";
      // the view of the side is made ahead a part at a time, when the outlook can (a room made ahead never makes a whole view in one step)
      if (outlook.warm) yield* outlook.warm(data.id, faces, data.grid);
      g.add(outlook.view({ axis: it.axis, pos: it.pos, dir: it.dir, centre: it.centre, sill: it.sill, size: it.size, shift: it.shift, faces, room: data.id, grid: data.grid }, archPts(w, h)));
      const ys = h - w * 0.8;
      const sq = Math.min(0.8, w * 0.21);
      const top = ys + 0.15 + sq * 0.5 + (h - ys) * 0.08;
      const geo = own(
        paneGlass(
          [
            [-w / 2 + 0.09, 0, -0.05, ys * 0.5],
            [0.05, 0, w / 2 - 0.09, ys * 0.5],
            [-w / 2 + 0.09, ys * 0.5 + 0.08, -0.05, ys],
            [0.05, ys * 0.5 + 0.08, w / 2 - 0.09, ys],
          ],
          [
            [-w * 0.2, top, sq],
            [w * 0.2, top, sq],
          ],
        ),
      );
      const glass = new THREE.Mesh(geo, fx.glass);
      if (it.axis === "z") {
        if (it.dir < 0) glass.rotation.y = Math.PI;
        glass.position.set(it.centre, it.sill, it.pos + it.dir * GLASS_OFFSET);
      } else {
        glass.rotation.y = (it.dir * Math.PI) / 2;
        glass.position.set(it.pos + it.dir * GLASS_OFFSET, it.sill, it.centre);
      }
      g.add(glass);
      if (it.sill < PATCH_SILL) {
        const patch = new THREE.Mesh(own(new THREE.PlaneGeometry(w, PATCH_DEPTH)), fx.patch);
        patch.rotation.x = -Math.PI / 2;
        if (it.axis === "z") {
          patch.rotation.z = it.dir > 0 ? Math.PI : 0;
          patch.position.set(it.centre, PATCH_HEIGHT, it.pos + it.dir * PATCH_REACH);
        } else {
          patch.rotation.z = it.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
          patch.position.set(it.pos + it.dir * PATCH_REACH, PATCH_HEIGHT, it.centre);
        }
        g.add(patch);
      }
    } else if (it.kind === "cloth") {
      const g = bucketOf(it);
      const pivot = new THREE.Group();
      pivot.position.set(...it.at);
      pivot.rotation.y = it.turn;
      const cloth = new THREE.Mesh(own(new THREE.PlaneGeometry(it.size[0], it.size[1])), lib.material(it.mat));
      cloth.position.y = -it.size[1] / 2;
      pivot.add(cloth);
      g.add(pivot);
      sways.push({ pivot, phase: it.at[0] + it.at[2], axis: it.turn ? "z" : "x" });
    } else if (it.kind === "chest") {
      const rig = makeChest(lib, it);
      bucketOf(it).add(rig.group);
      rigs.push({ rig, layer: it.layer });
    } else if (it.kind === "light") {
      const light = new THREE.PointLight(raw(it.color), 0, it.reach, POINT_DECAY);
      light.position.set(...it.at);
      root.add(light);
      lights.push({ light, layer: it.layer, weight: it.weight, reach: it.reach });
    } else if (it.kind === "custom") {
      // what the thing may make ahead is made a part at each step, with the room's outlook lent as while it is made (a dragon's model, the views of the glass)
      if (it.warm) {
        const ahead = it.warm();
        for (;;) {
          lendOutlook(outlook);
          let step: IteratorResult<void, void>;
          try {
            step = ahead.next();
          } finally {
            lendOutlook(null);
          }
          if (step.done) break;
          yield;
        }
      }
      // a thing of the room that shows the outside takes the room's outlook while it is made (kit/outlook.ts, `lendOutlook`)
      lendOutlook(outlook);
      let made: ReturnType<typeof it.make>;
      try {
        made = it.make(THREE);
      } finally {
        lendOutlook(null);
      }
      const object = made instanceof THREE.Object3D ? made : made.object;
      bucketOf(it).add(object);
      if (it.spin !== undefined) spins.push({ object, rate: it.spin });
      if (!(made instanceof THREE.Object3D)) lives.push(made);
    }
    yield;
  }
  // the boxes of a group, one instanced mesh to a material
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const ps = new THREE.Vector3();
  for (const [g, per] of batches) {
    for (const [mat, list] of per) {
      if (lookMode() === "new") {
        // (the new look: the boxes of a stuff are one shape with soft edges, look/softBox.ts; it is made a stuff at a time, so a room made ahead has no long step)
        g.add(new THREE.Mesh(own(softBoxes(list)), mat));
        yield;
        continue;
      }
      const mesh = new THREE.InstancedMesh(BOX, mat, list.length);
      list.forEach((o, i) => {
        ps.set(o.at[0], o.at[1] + o.size[1] / 2, o.at[2]);
        sc.set(o.size[0], o.size[1], o.size[2]);
        m4.compose(ps, q, sc);
        mesh.setMatrixAt(i, m4);
      });
      // the boxes stand still: three.js counts the bounds of the batch from them once, and leaves the batch out when they are behind the camera
      g.add(mesh);
    }
    yield;
  }
  for (const [g, list] of halos) {
    const geo = own(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.Float32BufferAttribute(list, 3));
    // a halo is a glow larger than its point: the bounds the halos are culled by reach as far as the glow does, so none goes at the edge of the screen while its light is still seen
    geo.computeBoundingSphere();
    if (geo.boundingSphere) geo.boundingSphere.radius += HALO_SIZE / 2;
    g.add(new THREE.Points(geo, fx.halo));
  }

  /* ---------- the layers and the frame ---------- */
  let shown: Layers = { always: true, set: true, finds: true };
  const growth: Record<Layer, number> = { always: 1, set: 1, finds: 1 };
  const growing: Record<Layer, boolean> = { always: false, set: false, finds: false };
  const sealed = new Map<DoorId, boolean>();
  const doorGroups = (id: DoorId, prefix: string): THREE.Group[] => [...buckets.values()].filter((b) => b.slot.part === `${prefix}.${id}`).map((b) => b.group);
  /** the doors that have a seal among the groups, counted once (the groups are all made by now) */
  let sealable: Set<string> | null = null;
  const hasSeal = (id: DoorId): boolean => {
    sealable ??= new Set([...buckets.values()].filter((b) => b.slot.part.startsWith("seal.")).map((b) => b.slot.part.slice(b.slot.part.indexOf(".") + 1)));
    return sealable.has(id);
  };
  const wallShown: Record<Wall, boolean> = { n: true, s: true, w: true, e: true };
  /** the time of the story at the last frame, for the chests that are told to open between two frames */
  let pulseNow = 0;
  const { w: gw, h: gh } = data.grid;
  const cuts = { s: gh / 2 - EDGE_CUT, n: -gh / 2 + EDGE_CUT, w: -gw / 2 + EDGE_CUT, e: gw / 2 - EDGE_CUT, ...data.cuts };

  const scene: RoomScene = {
    root,
    data,
    items,
    setLayers(layers, animate = false) {
      for (const l of LAYERS) {
        if (animate && !shown[l] && layers[l]) {
          growth[l] = 0;
          growing[l] = true;
        } else if (!layers[l] || !animate) {
          growth[l] = 1;
          growing[l] = false;
        }
        layerGroup[l].visible = layers[l];
        layerGroup[l].scale.y = growth[l] || GROW_FLOOR;
      }
      if (animate && !shown.set && layers.set) rigs.forEach((r) => (r.rig.pulse = pulseNow));
      shown = layers;
    },
    setSealed(door, on) {
      sealed.set(door, on);
      doorGroups(door, "seal").forEach((g) => (g.visible = on));
      doorGroups(door, "open").forEach((g) => (g.visible = !on));
    },
    update(tick, camera, o = {}) {
      const eve = tick.night;
      const t = tick.time;
      pulseNow = t;
      const fl = 1 + 0.035 * Math.sin(t * 1.3) + 0.02 * Math.sin(t * 2.7 + 1);
      const cam = camera.position;
      const cut = o.cut ?? true;
      wallShown.s = !cut || cam.z < cuts.s;
      wallShown.n = !cut || cam.z > cuts.n;
      wallShown.w = !cut || cam.x > cuts.w;
      wallShown.e = !cut || cam.x < cuts.e;
      for (const b of buckets.values()) {
        const side = b.slot.wall;
        const own3 = b.slot.part.startsWith("seal.") || b.slot.part.startsWith("open.");
        const above = b.slot.above;
        const hidden = (side !== undefined && !wallShown[side]) || (above !== undefined && cam.y >= above);
        // the seal or the doorway of a door keeps the state `setSealed` gave it
        if (own3) {
          const id = b.slot.part.slice(b.slot.part.indexOf(".") + 1) as DoorId;
          // a door that was never told anything is sealed when it has a seal, as `isSealed` says of it: its seal is shown and what stands in its open doorway is not (the two were
          // shown together: the frame of the nest's door and the emblem beside it on a wall that is still whole)
          const isSealed = sealed.get(id) ?? hasSeal(id);
          b.group.visible = !hidden && (b.slot.part.startsWith("seal.") ? isSealed : !isSealed);
        } else b.group.visible = !hidden;
      }
      for (const l of LAYERS) {
        if (!growing[l]) continue;
        growth[l] = tick.still ? 1 : Math.min(1, growth[l] + tick.dt / GROW_TIME);
        layerGroup[l].scale.y = ease(growth[l]) || GROW_FLOOR;
        if (growth[l] >= 1) growing[l] = false;
      }
      for (const g of lib.glows) g.material.emissiveIntensity = g.base * (1 + NIGHT_GLOW * eve);
      for (const l of lights) l.light.intensity = shown[l.layer] ? pointStrength((0.1 + 0.5 * eve) * l.weight * fl, l.reach) : 0;
      fx.patch.opacity = 0.5 * (1 - eve);
      fx.glass.opacity = 1 - 0.6 * eve;
      fx.halo.opacity = (0.14 + 0.5 * eve) * fl;
      for (const r of rigs) moveChest(r.rig, t, tick.dt, !shown.set, eve, tick.still);
      for (const s of spins) if (!tick.still) s.object.rotation.y += tick.dt * s.rate;
      for (const d of drifts) d.map.offset.set(0.15 + 0.12 * Math.sin(t * 0.18 + d.phase) * d.sign, 0.15 + 0.1 * Math.sin(t * 0.13 + d.phase * 1.7));
      for (const s of sways) s.pivot.rotation[s.axis] = Math.sin(t * SWAY_RATE + s.phase) * SWAY_MOST;
      outlook.update(tick, camera, eve);
      // the things of the room's own that move: each is given the tick, and says whether it moved
      let moved = false;
      for (const l of lives) if (l.frame?.(tick, camera)) moved = true;
      return moved;
    },
    draws() {
      let n = 0;
      root.traverseVisible((o) => {
        if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite) n++;
      });
      return n;
    },
    growing: () => LAYERS.some((l) => growing[l]),
    isSealed(door) {
      // a seal that was never told anything is shown, as the frame shows it
      return sealed.get(door) ?? doorGroups(door, "seal").length > 0;
    },
    rehome(next) {
      shared.set(next, fx);
      lib = next;
    },
    dispose() {
      if (gone) return;
      gone = true;
      root.removeFromParent();
      // the things of the room's own that live free what they made themselves; whatever else stands under the root and is not shared by the library is let go of here
      lives.forEach((l) => l.release?.());
      letGoUnder(root, lib);
      lights.forEach((l) => l.light.dispose());
    },
  };
  return scene;
}
