import * as THREE from "three";
import type { Tick } from "@/world/guest";
import type { Library } from "../kit/library";
import { RELEASE, type Outlook } from "../kit/outlook";
import type { RoomId } from "../ids";
import type { Wall } from "../types";
import { tint, type Tinted } from "./mesher";
import { backdropOf, type SurroundWorld } from "./scenes";

/**
 * the view out of the windows of every room, as the one `Outlook` a room is given (kit/outlook.ts): for each room and each side a window looks to, one geometry of real layers (scenes.ts), made
 * when the first window of that side is made and shared by the rest, in one material that no light touches. it is told the night each frame and mixes the day and night colours of its corners,
 * and it is told the world (the village the child has built, the annexes that stand) and makes the views again when that changes. the layers are of the castle and so are made once for the page;
 * a room shows the sides its windows look to and nothing else.
 */

const NIGHT_STEP = 0.004;
/** how far in front of the wall the opening lies (the stub's offset), and the numbers of the stencil a room's windows have between them */
const PANE_FROM = 0.02;
const STENCIL_MOST = 250;
/** the order the three are drawn in, after what is opaque and before the glints of the glass: the mask, the clearing of the depth, the view */
const ORDER = { mark: -30, clear: -20, view: -10 } as const;
/** a vertex shader that puts every point of the opening at the far plane, and a fragment shader that writes no colour */
const FAR_VERTEX = "void main() { vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); p.z = p.w; gl_Position = p; }";
const NO_COLOUR = "void main() { gl_FragColor = vec4(0.0); }";
const DEFAULT_GRID = { w: 20, h: 20 } as const;

export type Surround = {
  outlook: Outlook;
  /** the village and the annexes the views are made for; the views that exist are made again when it changes */
  setWorld(world: SurroundWorld): void;
  /** the views that are made now, by room and side, for the tests and the sheets */
  views(): { room: RoomId; dir: Wall; geometry: THREE.BufferGeometry }[];
  dispose(): void;
};

type Backdrop = { room: RoomId; dir: Wall; grid: { w: number; h: number }; tinted: Tinted; meshes: THREE.Mesh[]; shownNight: number };

export function createSurround(_lib: Library, first: SurroundWorld = { picture: [], annexes: [] }): Surround {
  let world = first;
  let night = 0;
  const backdrops = new Map<string, Backdrop>();

  const make = (room: RoomId, dir: Wall, grid: { w: number; h: number }): Backdrop => {
    const tinted = backdropOf(room, dir, grid, world);
    tint(tinted, night);
    return { room, dir, grid, tinted, meshes: [], shownNight: night };
  };
  const backdropFor = (room: RoomId, dir: Wall, grid: { w: number; h: number }): Backdrop => {
    const key = `${room}|${dir}`;
    let found = backdrops.get(key);
    if (!found) {
      found = make(room, dir, grid);
      backdrops.set(key, found);
    }
    return found;
  };

  /** the number of the window in the stencil: each window of a room has its own, so the view of one side is not drawn in the opening of another */
  let windows = 0;

  const outlook: Outlook = {
    deep: true,
    view(window, outline) {
      const group = new THREE.Group();
      const b = backdropFor(window.room ?? "throne", window.faces, window.grid ?? DEFAULT_GRID);
      windows = (windows % STENCIL_MOST) + 1;
      const ref = windows;
      // the opening is seen from the room only (its front side faces the room): one who looks from outside, as the galleries' camera does at the nest, does not see its back, so the opening of the
      // near side does not mark what stands in front of the far one
      // the opening: the pane's shape laid on the wall as the stub had it, but a mask. it marks the stencil where nothing of the room is in front of it, then clears the depth there, so what
      // is drawn in it is drawn as if the wall were not (the view is behind the wall), then the view is drawn in it; the glints of the glass are drawn after
      const shape = new THREE.Shape();
      outline.forEach((q, k) => (k ? shape.lineTo(q[0], q[1]) : shape.moveTo(q[0], q[1])));
      // the pane and the three materials are made for this one window of this one drawing of the room: the room lets go of them when it goes (kit/realize.ts), and nothing here keeps them
      const pane = new THREE.ShapeGeometry(shape);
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
      const seen = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, stencilWrite: true, stencilRef: ref, stencilFunc: THREE.EqualStencilFunc });
      const off = window.dir * PANE_FROM;
      for (const [geometry, mat, order] of [[pane, mark, ORDER.mark], [pane, clear, ORDER.clear]] as const) {
        const mesh = new THREE.Mesh(geometry, mat);
        mesh.renderOrder = order;
        if (window.axis === "z") {
          if (window.dir < 0) mesh.rotation.y = Math.PI;
          mesh.position.set(window.centre, window.sill, window.pos + off);
        } else {
          mesh.rotation.y = (window.dir * Math.PI) / 2;
          mesh.position.set(window.pos + off, window.sill, window.centre);
        }
        group.add(mesh);
      }
      const mesh = new THREE.Mesh(b.tinted.geometry, seen);
      mesh.renderOrder = ORDER.view;
      // the view is far wider than the window, and what hides it is the mask: it is never culled by its box
      mesh.frustumCulled = false;
      b.meshes.push(mesh);
      group.add(mesh);
      // the room that asked for the view goes: the view is no longer made again when the world changes, and a side no window looks to any more lets go of its layers
      group.userData[RELEASE] = () => {
        const at = b.meshes.indexOf(mesh);
        if (at >= 0) b.meshes.splice(at, 1);
        const key = `${b.room}|${b.dir}`;
        if (b.meshes.length === 0 && backdrops.get(key) === b) {
          b.tinted.geometry.dispose();
          backdrops.delete(key);
        }
      };
      return group;
    },
    update(_tick: Tick, _camera: THREE.Camera, now: number) {
      night = now;
      for (const b of backdrops.values()) {
        if (Math.abs(b.shownNight - now) < NIGHT_STEP && now !== 0 && now !== 1) continue;
        if (b.shownNight === now) continue;
        tint(b.tinted, now);
        b.shownNight = now;
      }
    },
    dispose() {
      // the material is the library's
    },
  };

  return {
    outlook,
    setWorld(next) {
      world = next;
      for (const b of backdrops.values()) {
        const old = b.tinted.geometry;
        b.tinted = backdropOf(b.room, b.dir, b.grid, world);
        tint(b.tinted, night);
        b.shownNight = night;
        for (const mesh of b.meshes) mesh.geometry = b.tinted.geometry;
        old.dispose();
      }
    },
    views: () => [...backdrops.values()].map((b) => ({ room: b.room, dir: b.dir, geometry: b.tinted.geometry })),
    dispose() {
      for (const b of backdrops.values()) b.tinted.geometry.dispose();
      backdrops.clear();
    },
  };
}
