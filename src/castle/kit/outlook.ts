import * as THREE from "three";
import type { Tick } from "@/world/guest";
import type { RoomId } from "../ids";
import { SKY_STUB as S } from "../palette";
import type { Vec2, Wall } from "../types";
import { ch, mix } from "./color";
import { hs } from "./hash";
import type { Library } from "./library";
import { pack, type Raster } from "./raster";

/**
 * what is seen through the window. the room does not make it: it asks the outlook it is given, once for each window, and tells it each frame where the
 * camera is and how deep the night is. the outlook here is the stub the prototype had, a flat picture of sky and hills that shifts with the camera; the
 * walk (docs/story-pack-k2-cas/40-WALK.md, section 5) puts a deep one in its place through the same two calls, with no change to a room.
 */

export type OutlookWindow = {
  axis: "x" | "z";
  /** where the wall's inner face is, and which way the room lies from it */
  pos: number;
  dir: 1 | -1;
  centre: number;
  sill: number;
  size: Vec2;
  /** where the picture outside begins, as the prototype's u0 */
  shift: number;
  /** the side of the world the window looks to, from the room's data */
  faces: Wall;
  /** the room the window is in and the size of its grid, so a view can be made for the place the room stands at in the castle (surround/) */
  room?: RoomId;
  grid?: { w: number; h: number };
};

/**
 * what a thing made for a room leaves to be let go of with the room: the function under this name in the `userData` of an object is called once when the room drawn goes (kit/realize.ts).
 * the view of a window gives back its place in the outlook so (surround/surround.ts): the outlook lives longer than any room, and must not keep what a room that is gone was shown.
 */
export const RELEASE = "release";

/** the mark in the `userData` of what is seen behind the glass of a deep view (surround/): the picture of the small map, taken from above, leaves it out (walk/mapshot.ts) */
export const OUTSIDE_VIEW = "outsideView";

export type Outlook = {
  /** what stands behind the glass of a window, in the room's own coordinates; `outline` is the window's pointed shape from the left foot to the right. what it makes is the room's: the room lets go of the geometries and materials under it, and calls its `RELEASE` */
  view(window: OutlookWindow, outline: readonly Vec2[]): THREE.Object3D;
  /** the view of a side of a room made ahead, a part at each step, so that `view` finds it made (a room made ahead of time, kit/prepare.ts); an outlook that has nothing to make ahead leaves it out */
  warm?(room: RoomId, dir: Wall, grid: { w: number; h: number }): Generator<void, void, void>;
  update(tick: Tick, camera: THREE.Camera, night: number): void;
  dispose(): void;
  /** true for the deep view of the walk (surround/): the things of a room that make their own sky (glass walls, the entrance, the nest's round view) ask it for theirs and keep their picture when it is not */
  deep?: boolean;
};

/**
 * the outlook of the room that is being made, lent for the time its things are made (`realizeRoom` lends it): a thing of a room that the builder has no word for and that shows the outside (the
 * greenhouse's glass walls, the vestibule's entrance, the nest's round view) takes it here, so it shows what the windows show. it is null when no room is being made.
 */
let lent: Outlook | null = null;
export function lendOutlook(outlook: Outlook | null): void {
  lent = outlook;
}
export const lentOutlook = (): Outlook | null => lent;

/** the deep outlook that is lent now, or null when the view of a room is the stub's picture (the fly-round, the galleries, the tests) */
export const deepOutlook = (): Outlook | null => (lent?.deep ? lent : null);

const SKY_W = 256;
const SKY_H = 128;
const SKY_SPAN = 26;
const SKY_TOP_V = 0.16;
const SKY_SCALE_V = 0.72;
const SKY_HEIGHT = 15;
const SHIFT_X = 0.0035;
const SHIFT_Y = 0.006;
const SHIFT_MOST = 0.1;
const SHIFT_EYE = 4;
const PANE_STEP = 0.01;
const PANE_FROM = 0.02;

/** the sky of the prototype as a picture of 256 by 128: a gradient, stars and a moon by night, clouds, three bands of hills, a few trees */
function paintSky(r: Raster, night: boolean): void {
  const top = ch(night ? S.nightTop : S.dayTop);
  const low = ch(night ? S.nightLow : S.dayLow);
  for (let y = 0; y < SKY_H; y++) {
    const a = mix(top, low, Math.min(1, y / 86));
    r.rect(0, y, SKY_W, 1, pack(Math.floor(a[0]), Math.floor(a[1]), Math.floor(a[2])));
  }
  if (night) {
    for (let i = 0; i < 320; i++) {
      const x = Math.floor(hs(i, 3) * SKY_W);
      const y = Math.floor(hs(i, 9) * 78);
      const b = hs(i, 5);
      const col = b > 0.85 ? S.starWhite : b > 0.5 ? S.starPale : S.starDim;
      r.dot(x, y, col);
      if (b > 0.95) {
        r.rect(x - 1, y, 3, 1, col);
        r.rect(x, y - 1, 1, 3, col);
      }
    }
    r.rect(180, 14, 8, 8, S.moon);
    r.rect(179, 16, 10, 4, S.moon);
    r.rect(182, 13, 4, 10, S.moon);
    r.rect(183, 14, 5, 5, S.moonCut);
  }
  for (let i = 0; i < 16; i++) {
    const cx = Math.floor(hs(i, 21) * SKY_W);
    const cy = 10 + Math.floor(hs(i, 22) * 56);
    const w = 12 + Math.floor(hs(i, 23) * 20);
    const col = night ? S.cloudNight : S.cloudDay;
    const alpha = night ? 0.5 : 0.9;
    for (const o of [0, -SKY_W]) {
      r.rect(cx + o, cy, w, 3, col, alpha);
      r.rect(cx + o + 2, cy - 2, w - 6, 2, col, alpha);
      r.rect(cx + o + 4, cy + 3, w - 7, 1, col, alpha);
    }
  }
  for (let x = 0; x < SKY_W; x++) {
    const a1 = (x / SKY_W) * Math.PI * 2;
    const m = 78 - 9 * Math.abs(Math.sin(a1 * 3 + 0.7)) - 6 * Math.abs(Math.sin(a1 * 7 + 2));
    const h = 90 - 5 * Math.sin(a1 * 2 + 1) - 3 * Math.sin(a1 * 5);
    r.rect(x, Math.trunc(m), 1, SKY_H, night ? S.farNight : S.farDay);
    r.rect(x, Math.trunc(h), 1, SKY_H, night ? S.hillNight : S.hillDay);
    r.rect(x, 100 + Math.trunc(2 * Math.sin(a1 * 4)), 1, SKY_H, night ? S.meadowNight : S.meadowDay);
  }
  for (let i = 0; i < 26; i++) {
    const tx = Math.floor(hs(i, 41) * SKY_W);
    const ty = 92 + Math.floor(hs(i, 42) * 10);
    r.rect(tx, ty - 4, 4, 5, night ? S.treeNight : hs(i, 43) > 0.7 ? S.treePink : S.treeDay);
    r.rect(tx + 1, ty - 6, 2, 2, night ? S.treeNight : hs(i, 43) > 0.7 ? S.treePink : S.treeDay);
    r.rect(tx + 1, ty + 1, 2, 2, night ? S.trunkNight : S.trunkDay);
  }
}

/** the stub: a day picture and a night picture behind each window, the night one fading in with the evening; the pictures shift with the camera so the view changes as one walks */
export function skyOutlook(lib: Library): Outlook {
  type Sky = { day: THREE.MeshBasicMaterial; night: THREE.MeshBasicMaterial; dayMap: THREE.Texture; nightMap: THREE.Texture };
  const make = (axis: string): Sky => {
    const dayMap = lib.picture(`sky.${axis}.day`, SKY_W, SKY_H, (r) => paintSky(r, false), { clamp: false, mipmaps: false });
    const nightMap = lib.picture(`sky.${axis}.night`, SKY_W, SKY_H, (r) => paintSky(r, true), { clamp: false, mipmaps: false });
    const day = new THREE.MeshBasicMaterial({ map: dayMap });
    const night = new THREE.MeshBasicMaterial({ map: nightMap, transparent: true, opacity: 0 });
    // the two are shared by every window of every room made with the library: they are the library's own
    lib.hold(day);
    lib.hold(night);
    // a room may be made with another library than the one the outlook was (the walk gives each room its own): the mark says to any room that these are not its to let go of
    day.userData.shared = true;
    night.userData.shared = true;
    return { day, night, dayMap, nightMap };
  };
  const skies = { z: make("z"), x: make("x") };
  return {
    view(w, outline) {
      const group = new THREE.Group();
      const sky = skies[w.axis];
      const [width] = w.size;
      const shape = new THREE.Shape();
      outline.forEach((q, k) => (k ? shape.lineTo(q[0], q[1]) : shape.moveTo(q[0], q[1])));
      [sky.day, sky.night].forEach((m, i) => {
        const geo = new THREE.ShapeGeometry(shape);
        const uv = geo.attributes.uv;
        const ps = geo.attributes.position;
        for (let k = 0; k < uv.count; k++) uv.setXY(k, w.shift + (ps.getX(k) / width + 0.5) * (width / SKY_SPAN), SKY_TOP_V + ((w.sill + ps.getY(k)) / SKY_HEIGHT) * SKY_SCALE_V);
        const mesh = new THREE.Mesh(geo, m);
        const off = w.dir * (PANE_FROM + i * PANE_STEP);
        if (w.axis === "z") {
          if (w.dir < 0) mesh.rotation.y = Math.PI;
          mesh.position.set(w.centre, w.sill, w.pos + off);
        } else {
          mesh.rotation.y = (w.dir * Math.PI) / 2;
          mesh.position.set(w.pos + off, w.sill, w.centre);
        }
        group.add(mesh);
      });
      return group;
    },
    update(_tick, camera, night) {
      for (const axis of ["z", "x"] as const) {
        const o = (axis === "z" ? camera.position.x : -camera.position.z) * SHIFT_X;
        const v = Math.max(-SHIFT_MOST, Math.min(SHIFT_MOST, -(camera.position.y - SHIFT_EYE) * SHIFT_Y));
        const sky = skies[axis];
        sky.dayMap.offset.set(o, v);
        sky.nightMap.offset.set(o, v);
        sky.night.opacity = night;
      }
    },
    dispose() {
      // the materials and the pictures are the library's
    },
  };
}
