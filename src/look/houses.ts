/**
 * the houses of the village in the new look: the outside of a house is a model from a file (src/assets/look/house-game-pink.glb, house-game-blue.glb, made in the very sizes of the
 * house of the game, src/world/houseShell.ts), stood where the house stands. the blocks of the house stay in the picture, so its bodies are as they were (the walls hold, the door
 * is a doorway); only the drawing of the blocks of its outside is left out. the floor, the furniture and the leaf of the door are the game's.
 */

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Model } from "./models";

/** a house that stands: its middle, how its door is turned (quarter turns from +z), and its roof */
export type HouseStand = { at: readonly [number, number]; door: number; pink: boolean };

/** the houses that stand now (the village says them when it makes its picture) */
const stands: HouseStand[] = [];
export function noteHouses(list: readonly HouseStand[]): void {
  stands.length = 0;
  stands.push(...list);
}
export const houseStands = (): readonly HouseStand[] => stands;

// (the middle models: walls of single bricks and a roof of single scales, 23 500 triangles a house. the full ones, `-full`, are 88 thousand a house: for a house the hero stands by)
/** the fountain of the square: its middle (the village says it), its model in the sizes of the fountain of the game, and what of the picture the model stands for (the stone; the water is the game's) */
const fountains: (readonly [number, number])[] = [];
export function noteFountain(at: readonly [number, number] | null): void {
  fountains.length = 0;
  if (at) fountains.push(at);
}
export const fountainStands = (): readonly (readonly [number, number])[] => fountains;
export const FOUNTAIN_MODEL = "fountain-game";
const FOUNTAIN_REACH = 3.6;
const FOUNTAIN_STONE = "stone";
export function ofFountain(item: { kind: string; material?: string; at: readonly number[] }): boolean {
  if (item.material !== FOUNTAIN_STONE || item.at.length < 3 || (item.kind !== "block" && item.kind !== "box")) return false;
  return fountains.some(([x, z]) => Math.abs(item.at[0] - x) <= FOUNTAIN_REACH && Math.abs(item.at[2] - z) <= FOUNTAIN_REACH);
}

export const HOUSE_MODEL = { pink: "house-game-pink-mid", blue: "house-game-blue-mid" } as const;
/** the same houses with an eighth of the triangles, and how far from the camera they are taken, in blocks; near the camera too they throw the shadow of the house, at this share of its size */
export const HOUSE_FAR = { pink: "house-game-pink", blue: "house-game-blue", from: 90, shade: 0.985 } as const;
/**
 * the wall of the light model, painted again: its file has red bricks and the near house pale ones, so a house changed its colour as one came to it. the picture is one block of the wall,
 * four rows of two bricks, in the tones of the wall of the near house; it is laid once for all the houses
 */
const FAR_WALL = { stuff: "brickTex", side: 64, rows: 4, joint: 1, tones: [0xfff6e4, 0xfdebcd, 0xf6dfba, 0xfdebcd], mortar: 0xd9c6a8 } as const;
let farWall: THREE.DataTexture | null = null;
export function paleWalls(m: Model): void {
  for (const { material } of m.parts) {
    if (material.name !== FAR_WALL.stuff || !(material instanceof THREE.MeshLambertMaterial) || !material.map || material.map === farWall) continue;
    farWall ??= wallPicture();
    material.map = farWall;
    material.needsUpdate = true;
  }
}
function wallPicture(): THREE.DataTexture {
  const { side, rows, joint, tones, mortar } = FAR_WALL;
  const [high, wide] = [side / rows, side / 2];
  const data = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const row = Math.floor(y / high);
      const along = x + (row % 2) * (wide / 2);
      const brick = Math.floor(along / wide) % 2;
      const [dx, dy] = [along % wide, y % high];
      const seam = dx < joint || dy < joint || dx >= wide - joint || dy >= high - joint;
      const hex = seam ? mortar : tones[(row * 3 + brick * 5) % tones.length];
      data.set([(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, 255], (y * side + x) * 4);
    }
  const t = new THREE.DataTexture(data, side, side);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
/**
 * the panes of the near house are thick and stand out of the wall a little: by night their narrow sides shone past the shutters. only the faces that look out of the house and into it stay
 * glass; the sides are given to the painted wood of the house, in the white of the frames. done once for a model
 */
const PANES = { stuff: "paneGlow", frames: "flat85", white: [0.94, 0.94, 0.94], sideWall: 4.2 } as const;
const framed = new WeakSet<Model>();
export function framePanes(m: Model): void {
  const glass = m.parts.find((p) => p.material.name === PANES.stuff);
  const wood = m.parts.find((p) => p.material.name === PANES.frames);
  if (framed.has(m) || !glass || !wood || !glass.geometry.index || !wood.geometry.index) return;
  framed.add(m);
  const { index } = glass.geometry;
  const { position, normal } = glass.geometry.attributes;
  const kept: number[] = [];
  const sides: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    // (a window in a side wall looks along x, one of the front and of the back along z)
    const across = Math.abs(position.getX(corners[0])) > PANES.sideWall ? normal.getX(corners[0]) : normal.getZ(corners[0]);
    (Math.abs(across) > 1 / 2 ? kept : sides).push(...corners);
  }
  if (sides.length === 0) return;
  const edge = new THREE.BufferGeometry();
  edge.setAttribute("position", position.clone());
  edge.setAttribute("normal", normal.clone());
  edge.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: position.count }, () => PANES.white).flat(), 3));
  edge.setIndex(sides);
  const both = mergeGeometries([wood.geometry, edge]);
  if (!both) return;
  both.computeBoundingBox();
  wood.geometry = both;
  glass.geometry.setIndex(kept);
}
/** the outside of a house in its own cells (the door toward +z): its walls are on the cells four from its middle across and three along, its roof hangs a block and a half over them */
const WALL = { x: 3.5, z: 2.5 } as const;
const OVER = { x: 5.6, z: 4.6 } as const;
/** the lowest middle of a block of a wall, the lowest middle of what lies over the walls (the belt, the roof, the chimney), and where the porch lies */
const WALL_FROM = 0.9;
const TOP_FROM = 4.9;
const PORCH_Z = 3.5;
const PORCH = "porch";
const QUARTER = Math.PI / 2;

/** how a model of a house is turned for the way its door looks out */
export const houseTurn = (door: number): number => door * QUARTER;

/** a point of the world in the cells of a house (the door toward +z) */
function local(h: HouseStand, x: number, z: number): [number, number] {
  const [dx, dz] = [x - h.at[0], z - h.at[1]];
  switch (((h.door % 4) + 4) % 4) {
    case 1:
      return [-dz, dx];
    case 2:
      return [-dx, -dz];
    case 3:
      return [dz, -dx];
    default:
      return [dx, dz];
  }
}

type Shaped = { kind: string; material?: string; at: readonly number[] };
const POST = "log";
const POST_IN = { x: 4, z: 3 } as const;
const SIDES = [-1, 1] as const;
const CLOSE = 0.3;
/** whether the picture has a thing of this material low at every one of these places */
function hasAll(items: readonly Shaped[], material: string, places: readonly (readonly [number, number])[]): boolean {
  return places.every(([x, z]) => items.some((i) => (i.kind === "block" || i.kind === "box") && i.material === material && i.at.length >= 3 && i.at[1] < TOP_FROM && Math.abs(i.at[0] - x) < CLOSE && Math.abs(i.at[2] - z) < CLOSE));
}
/**
 * the houses of the village that are in this picture: those whose four corner posts it has. the list of the stands outlives the village (the page of a building opened from it has the
 * list still), and a block of another house within the reach of a stand is no sign of it: the models of the neighbours stood in the house being built (29.12.2026)
 */
export function housesIn(items: readonly Shaped[], houses: readonly HouseStand[] = stands): HouseStand[] {
  return houses.filter((h) => {
    const across = ((h.door % 2) + 2) % 2 === 1;
    const [x, z] = across ? [POST_IN.z, POST_IN.x] : [POST_IN.x, POST_IN.z];
    return hasAll(items, POST, SIDES.flatMap((a) => SIDES.map((b) => [h.at[0] + a * x, h.at[1] + b * z] as const)));
  });
}
const RIM = 3;
/** the fountains that are in this picture: those with the stone of all four corners of the rim */
export const fountainsIn = (items: readonly Shaped[]): (readonly [number, number])[] =>
  fountains.filter(([x, z]) => hasAll(items, FOUNTAIN_STONE, SIDES.flatMap((a) => SIDES.map((b) => [x + a * RIM, z + b * RIM] as const))));

/** whether a block or a box of the picture is of the outside of a house that stands (a wall, a post, the belt, the roof, the chimney, a flower box, the porch): the model draws these */
export function ofHouseShell(item: { kind: string; material?: string; at: readonly number[] }, houses: readonly HouseStand[] = stands): boolean {
  if (item.at.length < 3 || (item.kind !== "block" && item.kind !== "box")) return false;
  const [x, y, z] = item.at;
  return houses.some((h) => {
    const [lx, lz] = local(h, x, z);
    if (Math.abs(lx) > OVER.x || Math.abs(lz) > OVER.z) return false;
    if (item.material === PORCH && Math.abs(lz) > PORCH_Z) return true;
    if (y >= TOP_FROM) return true;
    return y >= WALL_FROM && (Math.abs(lx) >= WALL.x || Math.abs(lz) >= WALL.z);
  });
}
