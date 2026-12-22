import type * as THREE from "three";
import type { Body, BoxItem, Item, Layer, Live, MaterialSpec, PictureItem, PlaceOptions, RoomModule, Slot, Solid, TextureSpec, Vec3, Wall } from "../types";

/**
 * the builder of a room: what a room's `build` places things with. it records each thing (a box with its layer and the wall it hides with, a rug, a
 * picture, a window, a chest, a light, a thing of its own) and draws nothing: the same record gives the scene (realize.ts) and the solids and faces the tests
 * read (solids.ts, faces.ts), so the walls a walker meets and the walls a child sees are one thing. it has no three.js.
 *
 * every box a room places is a solid of its layer, unless it says it is not. a thing that is not a box says its solids, or says it has none.
 */

export type Grid = { w: number; h: number; wallHeight: number };

export class Builder {
  readonly items: Item[] = [];
  private layer: Layer = "always";
  private wall: Wall | undefined;
  private above: number | undefined;
  private part = "room";
  private lifted = 0;

  constructor(readonly grid: Grid) {}

  /** the x of a cell of the grid in blocks, the middle of the room being 0 (the prototype's X) */
  X(gx: number): number {
    return gx - (this.grid.w - 1) / 2;
  }

  /** the z of a cell of the grid in blocks (the prototype's Z) */
  Z(gy: number): number {
    return gy - (this.grid.h - 1) / 2;
  }

  /** what is placed from now on belongs to this layer, hides with this wall (when given), and hides when the camera is above this height (when given) */
  into(layer: Layer, wall?: Wall, above?: number): this {
    this.layer = layer;
    this.wall = wall;
    this.above = above;
    return this;
  }

  /** what is placed from now on is a part of the thing of this name; two things of different names do not enter one another (the tests) */
  as(part: string): this {
    this.part = part;
    return this;
  }

  /** everything placed from now on stands this much higher (the prototype's YO) */
  raise(dy: number): this {
    this.lifted = dy;
    return this;
  }

  private slot(): Slot {
    const s: Slot = { layer: this.layer, part: this.part };
    if (this.wall !== undefined) s.wall = this.wall;
    if (this.above !== undefined) s.above = this.above;
    return s;
  }

  /** a box of the given size, standing with the middle of its foot at (x, y, z) (the prototype's P) */
  box(mat: MaterialSpec, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, o: PlaceOptions = {}): void {
    this.items.push({ kind: "box", mat, at: [x, y + this.lifted, z], size: [sx, sy, sz], ...this.kind(o), ...this.slot() });
  }

  /** a box whose pattern repeats ru times across its face and rv times up it (the prototype's B); one material is made for each pattern and repeat */
  boxRepeat(mat: MaterialSpec, x: number, y: number, z: number, sx: number, sy: number, sz: number, ru: number, rv: number, o: PlaceOptions = {}): void {
    this.items.push({ kind: "box", mat, at: [x, y + this.lifted, z], size: [sx, sy, sz], repeat: [ru, rv], ...this.kind(o), ...this.slot() });
  }

  /** what a box is for the walker: a solid (the default), no solid, or a step that is climbed (a step is a solid of its own kind) */
  private kind(o: PlaceOptions): { body: boolean; step?: true; deck?: true } {
    if (o.deck) return { body: true, step: true, deck: true };
    return o.step ? { body: true, step: true } : { body: o.body ?? true };
  }

  /** a bar between two points; it is no solid */
  bar(mat: MaterialSpec, from: Vec3, to: Vec3, thick: number): void {
    this.items.push({ kind: "bar", mat, from, to, thick, ...this.slot() });
  }

  /** a soft glow of a candle or a lamp at a point, as the prototype's halo */
  halo(x: number, y: number, z: number): void {
    this.items.push({ kind: "halo", at: [x, y + this.lifted, z], ...this.slot() });
  }

  /** a rug: a plane lying at (x, y, z), w across and len along, with the pattern taken from v0 */
  carpet(texture: TextureSpec, w: number, len: number, x: number, y: number, z: number, v0 = 0): void {
    this.items.push({ kind: "carpet", texture, size: [w, len], at: [x, y, z], offset: v0, ...this.slot() });
  }

  /** a picture painted on a canvas and hung as a plane; it is no solid. `turn` is the turn of its face about the vertical in radians */
  picture(p: Omit<PictureItem, keyof Slot | "kind">): void {
    this.items.push({ kind: "picture", ...p, ...this.slot() });
  }

  /** the fog of an open doorway: planes that drift (the prototype's fogDoor); it is no solid */
  fog(x: number, y: number, z: number, w: number, h: number, turn: number, tint: number): void {
    this.items.push({ kind: "fog", at: [x, y, z], size: [w, h], turn, tint, ...this.slot() });
  }

  /** a cloth that sways: a banner or a tapestry hung from its top edge at (x, y, z) */
  cloth(mat: MaterialSpec, w: number, h: number, x: number, y: number, z: number, turn: number): void {
    this.items.push({ kind: "cloth", mat, size: [w, h], at: [x, y, z], turn, ...this.slot() });
  }

  chest(x: number, z: number, hard: boolean, turn: 0 | 1 | 2 | 3 = 0): void {
    this.items.push({ kind: "chest", at: [x, 0, z], turn, hard, ...this.slot() });
  }

  /** a point light of the room: it is on when its layer is shown, brighter in the evening */
  light(x: number, y: number, z: number, color: number, reach: number, weight: number): void {
    this.items.push({ kind: "light", at: [x, y, z], color, reach, weight, ...this.slot() });
  }

  /** the window the glass and the view of which the room's drawing puts in; its frame is placed with boxes by kit/window.ts */
  windowGlass(w: Omit<Extract<Item, { kind: "window" }>, keyof Slot | "kind">): void {
    this.items.push({ kind: "window", ...w, ...this.slot() });
  }

  /**
   * a thing the kit has no word for. it is made when the room is drawn; it says its solids (`bodies`), or "none" when it is no solid. what moves by itself
   * (not the turn of `spin`) is made as a `Live`: the object with a `frame` that is given the world's tick, and a `release` that frees what it made
   */
  custom(make: (three: typeof THREE) => THREE.Object3D | Live, bodies: readonly Body[] | "none", o: { spin?: number; flats?: Extract<Item, { kind: "custom" }>["flats"]; warm?: () => Iterator<void, void, void> } = {}): void {
    const item: Item = { kind: "custom", make, bodies, flats: o.flats ?? [], ...this.slot() };
    if (o.spin !== undefined) item.spin = o.spin;
    if (o.warm) item.warm = o.warm;
    this.items.push(item);
  }
}

const records = new WeakMap<RoomModule, Builder>();

/**
 * the record of a room: what its `build` placed, with nothing drawn. a module is recorded once: the drawing of the room, the place the walk makes of it and the surfaces of its sounds all
 * ask for the record at one going in, and a room that is come back to asks again. the record is only read by whoever takes it.
 */
export function recordRoom(module: RoomModule): Builder {
  const known = records.get(module);
  if (known) return known;
  const b = new Builder(module.data.grid);
  module.build(b);
  records.set(module, b);
  return b;
}

/** the box a box-item fills, as a body */
export function boxBody(item: Pick<BoxItem, "at" | "size"> & { step?: true; deck?: true }): Extract<Body, { shape: "box" }> {
  const [x, y, z] = item.at;
  const [sx, sy, sz] = item.size;
  const body: Extract<Body, { shape: "box" }> = { shape: "box", min: [x - sx / 2, y, z - sz / 2], max: [x + sx / 2, y + sy, z + sz / 2] };
  if (item.deck) return { ...body, step: true, deck: true };
  return item.step ? { ...body, step: true } : body;
}

/** the size of the chest, along x and z when it is not turned, and its height: the body the chest is */
export const CHEST_SIZE = { along: 1.8, across: 1, height: 1.1 } as const;

/** the solids the record has: every box that is a body, every chest, every body a thing of its own names; the walker is stopped by these and by nothing else */
export function solidsOf(items: readonly Item[]): Solid[] {
  const out: Solid[] = [];
  const add = (body: Body, s: Slot) => out.push({ body, layer: s.layer, part: s.part, ...(s.wall ? { wall: s.wall } : {}) });
  for (const item of items) {
    if (item.kind === "box" && item.body) add(boxBody(item), item);
    else if (item.kind === "chest") {
      const [x, , z] = item.at;
      const turned = item.turn % 2 === 1;
      const hx = (turned ? CHEST_SIZE.across : CHEST_SIZE.along) / 2;
      const hz = (turned ? CHEST_SIZE.along : CHEST_SIZE.across) / 2;
      add({ shape: "box", min: [x - hx, 0, z - hz], max: [x + hx, CHEST_SIZE.height, z + hz] }, item);
    } else if (item.kind === "custom" && item.bodies !== "none") item.bodies.forEach((b) => add(b, item));
  }
  return out;
}

/** the solids of the layers that are shown */
export function solidsShown(items: readonly Item[], shown: readonly Layer[]): Solid[] {
  return solidsOf(items).filter((s) => shown.includes(s.layer));
}
