import * as THREE from "three";
import type { Tick } from "@/world/guest";
import type { Picture } from "@/world/vocabulary";
import type { Library } from "../kit/library";
import { OUTSIDE_VIEW, RELEASE, type Outlook } from "../kit/outlook";
import type { RoomId } from "../ids";
import type { Wall } from "../types";
import { NIGHT_COLOUR } from "./mesher";
import { backdropOf, backdropSteps, type SurroundWorld } from "./scenes";

/**
 * the view out of the windows of every room, as the one `Outlook` a room is given (kit/outlook.ts): for each room and each side a window looks to, one geometry of real layers (scenes.ts), made
 * when the first window of that side is made (or ahead of it, a part at a time, `warm`) and shared by the rest, in one material that no light touches. the night is a number the material's shader
 * is given: it mixes the day and night colours of the corners on the screen, and nothing is coloured again on the page. it is told the world (the village the child has built, the annexes that
 * stand) and makes the views again when that changes; a view no window shows any more is kept a while for the room that comes back.
 *
 * the windows of one side of a room share one number of the stencil and the view is drawn once for all of them: each window marks the stencil where it is seen, and the view is drawn where the
 * stencil has that number, in the first window's turn. a window that is not drawn (out of the camera's sight) or is seen from behind marks nothing, and when no window of a side was marked in a
 * drawing, its view is not drawn at all in it.
 */

/** how far in front of the wall the opening lies (the stub's offset), and the numbers of the stencil the sides of the rooms have between them */
const PANE_FROM = 0.02;
const STENCIL_MOST = 250;
/** the order the three are drawn in, after what is opaque and before the glints of the glass: the mask, the clearing of the depth, the view */
const ORDER = { mark: -30, clear: -20, view: -10 } as const;
/** a vertex shader that puts every point of the opening at the far plane, and a fragment shader that writes no colour */
const FAR_VERTEX = "void main() { vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); p.z = p.w; gl_Position = p; }";
const NO_COLOUR = "void main() { gl_FragColor = vec4(0.0); }";
/** the night colour of each corner and the depth of the night, mixed into the colour of the corner where three.js sets it */
const NIGHT_DECLARE = `attribute vec3 ${NIGHT_COLOUR};\nuniform float night;\n`;
const NIGHT_MIX = `#include <color_vertex>\nvColor.rgb = mix( color.rgb, ${NIGHT_COLOUR}, night );`;
const DEFAULT_GRID = { w: 20, h: 20 } as const;
/** how many views no window shows any more (or made ahead) are kept for a room that comes back */
export const SPARE_VIEWS = 8;
/** the count of the range of a geometry that makes three.js draw nothing of it (a range that ends before it begins), and the whole range */
const DRAW_NONE = -1;
const DRAW_ALL = Infinity;

export type Surround = {
  outlook: Outlook;
  /** the village and the annexes the views are made for; the views that exist are made again when it changes */
  setWorld(world: SurroundWorld): void;
  /** the views that are made now, by room and side, for the tests and the sheets */
  views(): { room: RoomId; dir: Wall; geometry: THREE.BufferGeometry; material: THREE.Material }[];
  /** the views kept with no window that shows them (or made ahead), by room and side */
  spares(): { room: RoomId; dir: Wall }[];
  dispose(): void;
};

type Grid = { w: number; h: number };
type Backdrop = {
  room: RoomId;
  dir: Wall;
  grid: Grid;
  /** the world the geometry was made for */
  world: string;
  geometry: THREE.BufferGeometry;
  /** the number of the stencil of the side, and the three materials every window of the side shares */
  ref: number;
  mark: THREE.MeshBasicMaterial;
  clear: THREE.ShaderMaterial;
  seen: THREE.MeshBasicMaterial;
  meshes: THREE.Mesh[];
  /** the drawing (three.js counts them, `info.render.frame`) in which a window of the side was last marked, and the one in which the view was last drawn */
  marked: number;
  drawn: number;
};

/** a number for each picture of the village that was given, so a world is told by a word */
const pictures = new WeakMap<object, number>();
let pictureCount = 0;
function worldKey(world: SurroundWorld): string {
  const picture = world.picture as Picture & object;
  let n = pictures.get(picture);
  if (n === undefined) {
    n = ++pictureCount;
    pictures.set(picture, n);
  }
  return `${n}|${[...world.annexes].sort().join(",")}`;
}

/** whether the camera is on the side of the opening the room is on (its front looks into the room, as its local +z) */
function facing(pane: THREE.Object3D, camera: THREE.Camera): boolean {
  const e = pane.matrixWorld.elements;
  const c = camera.matrixWorld.elements;
  return (c[12] - e[12]) * e[8] + (c[13] - e[13]) * e[9] + (c[14] - e[14]) * e[10] > 0;
}

export function createSurround(_lib: Library, first: SurroundWorld = { picture: [], annexes: [] }): Surround {
  let world = first;
  let key = worldKey(first);
  const night = { value: 0 };
  /** the views some window shows, by room and side */
  const backdrops = new Map<string, Backdrop>();
  /** the views kept with no window, and those made ahead, by room, side, grid and world; the oldest first */
  const spare = new Map<string, Backdrop>();
  /** the views that are being made ahead, a part at a time */
  const making = new Map<string, Generator<void, { geometry: THREE.BufferGeometry }, void>>();
  let refs = 0;

  const sideOf = (room: RoomId, dir: Wall): string => `${room}|${dir}`;
  const fullOf = (room: RoomId, dir: Wall, grid: Grid, w: string): string => `${room}|${dir}|${grid.w}x${grid.h}|${w}`;

  const free = (b: Backdrop): void => {
    b.geometry.dispose();
    for (const m of [b.mark, b.clear, b.seen]) m.dispose();
  };
  const trim = (): void => {
    for (const [k, b] of spare) {
      if (spare.size <= SPARE_VIEWS) break;
      spare.delete(k);
      free(b);
    }
  };

  /** a view for a geometry: its number of the stencil and its three materials, which belong to it and not to a room */
  const adopt = (room: RoomId, dir: Wall, grid: Grid, geometry: THREE.BufferGeometry, w: string): Backdrop => {
    refs = (refs % STENCIL_MOST) + 1;
    const ref = refs;
    const mark = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, side: THREE.FrontSide, stencilWrite: true, stencilRef: ref, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
    const clear = new THREE.ShaderMaterial({
      vertexShader: FAR_VERTEX,
      fragmentShader: NO_COLOUR,
      colorWrite: false,
      depthWrite: true,
      depthFunc: THREE.AlwaysDepth,
      transparent: true,
      side: THREE.FrontSide,
      stencilWrite: true,
      stencilRef: ref,
      stencilFunc: THREE.EqualStencilFunc,
    });
    // seen from both sides in one pass: every face is drawn whole (its colour has no transparency), so the two passes three.js gives a transparent thing seen from both sides draw the same picture
    const seen = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, stencilWrite: true, stencilRef: ref, stencilFunc: THREE.EqualStencilFunc });
    seen.forceSinglePass = true;
    seen.onBeforeCompile = (shader) => {
      shader.uniforms.night = night;
      shader.vertexShader = NIGHT_DECLARE + shader.vertexShader.replace("#include <color_vertex>", NIGHT_MIX);
    };
    // the room that draws a window does not let go of these: the view does, when it goes
    for (const m of [mark, clear, seen]) m.userData.shared = true;
    geometry.userData.shared = true;
    return { room, dir, grid, world: w, geometry, ref, mark, clear, seen, meshes: [], marked: -1, drawn: -1 };
  };

  const backdropFor = (room: RoomId, dir: Wall, grid: Grid): Backdrop => {
    const side = sideOf(room, dir);
    const found = backdrops.get(side);
    if (found) return found;
    const full = fullOf(room, dir, grid, key);
    let b = spare.get(full);
    if (b) spare.delete(full);
    else {
      // a view that was begun ahead is finished now
      const begun = making.get(full);
      making.delete(full);
      let geometry: THREE.BufferGeometry | null = null;
      if (begun) {
        let step = begun.next();
        while (!step.done) step = begun.next();
        geometry = step.value?.geometry ?? null;
      }
      b = adopt(room, dir, grid, geometry ?? backdropOf(room, dir, grid, world).geometry, key);
    }
    backdrops.set(side, b);
    return b;
  };

  const outlook: Outlook = {
    deep: true,
    view(window, outline) {
      const group = new THREE.Group();
      const b = backdropFor(window.room ?? "throne", window.faces, window.grid ?? DEFAULT_GRID);
      // the opening is seen from the room only (its front side faces the room): one who looks from outside, as the galleries' camera does at the nest, does not see its back, so the opening of the
      // near side does not mark what stands in front of the far one
      // the opening: the pane's shape laid on the wall as the stub had it, but a mask. it marks the stencil where nothing of the room is in front of it, then clears the depth there, so what
      // is drawn in it is drawn as if the wall were not (the view is behind the wall), then the view is drawn in it; the glints of the glass are drawn after
      const shape = new THREE.Shape();
      outline.forEach((q, k) => (k ? shape.lineTo(q[0], q[1]) : shape.moveTo(q[0], q[1])));
      // the pane is made for this one window of this one drawing of the room: the room lets go of it when it goes (kit/realize.ts)
      const pane = new THREE.ShapeGeometry(shape);
      const off = window.dir * PANE_FROM;
      for (const [mat, order] of [[b.mark, ORDER.mark], [b.clear, ORDER.clear]] as const) {
        const mesh = new THREE.Mesh(pane, mat);
        mesh.renderOrder = order;
        if (window.axis === "z") {
          if (window.dir < 0) mesh.rotation.y = Math.PI;
          mesh.position.set(window.centre, window.sill, window.pos + off);
        } else {
          mesh.rotation.y = (window.dir * Math.PI) / 2;
          mesh.position.set(window.pos + off, window.sill, window.centre);
        }
        // the mask is drawn only when three.js finds it in the camera's sight; seen from the room, it says that the view of its side is to be drawn in this drawing
        if (order === ORDER.mark)
          mesh.onBeforeRender = (renderer, _scene, camera) => {
            if (facing(mesh, camera)) b.marked = renderer.info.render.frame;
          };
        group.add(mesh);
      }
      const mesh = new THREE.Mesh(b.geometry, b.seen);
      mesh.renderOrder = ORDER.view;
      // the view is far wider than the window, and what hides it is the mask: it is never culled by its box. it is drawn once in a drawing, for every window of its side, and not at all when
      // no window of the side was marked
      mesh.frustumCulled = false;
      mesh.userData[OUTSIDE_VIEW] = true;
      mesh.onBeforeRender = (renderer, _scene, _camera, geometry) => {
        const now = renderer.info.render.frame;
        if (b.marked !== now || b.drawn === now) geometry.drawRange.count = DRAW_NONE;
        else b.drawn = now;
      };
      mesh.onAfterRender = (_renderer, _scene, _camera, geometry) => {
        geometry.drawRange.count = DRAW_ALL;
      };
      b.meshes.push(mesh);
      group.add(mesh);
      // the room that asked for the view goes: the view is no longer made again when the world changes, and a side no window looks to any more is kept a while, then let go of
      group.userData[RELEASE] = () => {
        const at = b.meshes.indexOf(mesh);
        if (at >= 0) b.meshes.splice(at, 1);
        const side = sideOf(b.room, b.dir);
        if (b.meshes.length === 0 && backdrops.get(side) === b) {
          backdrops.delete(side);
          spare.set(fullOf(b.room, b.dir, b.grid, b.world), b);
          trim();
        }
      };
      return group;
    },
    *warm(room, dir, grid) {
      const live = backdrops.get(sideOf(room, dir));
      if (live && live.world === key) return;
      const full = fullOf(room, dir, grid, key);
      if (spare.has(full)) return;
      const w = key;
      let steps = making.get(full);
      if (!steps) {
        steps = backdropSteps(room, dir, grid, world);
        making.set(full, steps);
      }
      for (;;) {
        const step = steps.next();
        if (step.done) {
          // the one that finished it keeps it (another that made parts of it too finds it kept)
          if (making.get(full) === steps) making.delete(full);
          if (step.value && w === key && !backdrops.has(sideOf(room, dir))) {
            spare.set(full, adopt(room, dir, grid, step.value.geometry, w));
            trim();
          } else step.value?.geometry.dispose();
          return;
        }
        yield;
      }
    },
    update(_tick: Tick, _camera: THREE.Camera, now: number) {
      night.value = now;
    },
    dispose() {
      // the views are the surround's: they go with it
    },
  };

  return {
    outlook,
    setWorld(next) {
      const nextKey = worldKey(next);
      if (nextKey === key) return;
      world = next;
      key = nextKey;
      making.clear();
      for (const b of spare.values()) free(b);
      spare.clear();
      for (const b of backdrops.values()) {
        const old = b.geometry;
        b.geometry = backdropOf(b.room, b.dir, b.grid, world).geometry;
        b.geometry.userData.shared = true;
        b.world = key;
        for (const mesh of b.meshes) mesh.geometry = b.geometry;
        old.dispose();
      }
    },
    views: () => [...backdrops.values()].map((b) => ({ room: b.room, dir: b.dir, geometry: b.geometry, material: b.seen })),
    spares: () => [...spare.values()].map((b) => ({ room: b.room, dir: b.dir })),
    dispose() {
      for (const b of [...backdrops.values(), ...spare.values()]) free(b);
      backdrops.clear();
      spare.clear();
      making.clear();
    },
  };
}
