import * as THREE from "three";
import { roomFace, roomTexture } from "@/look/faces";
import { lookMode } from "@/look/mode";
import { Holding, SHELF, pixelTexture, type Made as Shelved, type Shelf } from "@/world/shared";
import { SPECULAR_DIM } from "../palette";
import type { MaterialSpec, TextureSpec } from "../types";
import { paintTexture } from "./paint";
import { Raster } from "./raster";

/**
 * the textures and materials of the castle, made from specs. a name is one thing on the one shelf of the page (world/shared.ts): a texture painted once is one texture for every room and every
 * library, a material of one name and make is one material, and a pattern that repeats is one clone of its material for each repeat. a library holds what it asked for and gives it back when
 * it is let go of; the shelf lets go of a thing when the last library that held it gave it back, so a room that goes does not take from another what it still draws with.
 *
 * the prototype was made for three.js r128, which wrote colours as they are written and added no conversion. this three.js converts colours between
 * the sRGB of a page and the linear light of its sums. so the colours here are put in as they are written (`raw`), the textures are not marked as colour,
 * and the stage's renderer writes its output as it is (world/guest.ts, `raw`): a room is seen as the prototype's sheet shows it, not darker, not paler.
 */

/** a colour that three.js does not convert: the number written is the number shown */
export const raw = (hex: number): THREE.Color => new THREE.Color().setHex(hex, THREE.LinearSRGBColorSpace);

/** the specular colour a material has when its spec names none: the one three.js gave in the version the prototype was made for */
const NO_SPECULAR = SPECULAR_DIM;
const MOST_ANISOTROPY = 4;
const CARPET_SHININESS = 5;

type Made = { map: THREE.Texture; normal: THREE.DataTexture | null };

/** the middle colour of a picture of four bytes to a pixel */
function middleOf(bytes: ArrayLike<number>): number {
  const sum = [0, 0, 0];
  for (let i = 0; i < bytes.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += bytes[i + k];
  const [r, g, b] = sum.map((v) => Math.round(v / (bytes.length / 4)));
  return (r << 16) | (g << 8) | b;
}

/** `clamp`: the edges are not repeated; `mipmaps: false`: no smaller copies; `smooth`: smooth near, where the prototype's sharp pixels are the rule */
export type TextureOptions = { clamp?: boolean; mipmaps?: boolean; smooth?: boolean };

/** the bytes of a picture as a texture of three.js (world/shared.ts, `pixelTexture`), with no more than the castle's most anisotropy */
export function dataTexture(bytes: Uint8ClampedArray, width: number, height: number, o: TextureOptions & { anisotropy?: number } = {}): THREE.DataTexture {
  return pixelTexture(bytes, width, height, { ...o, anisotropy: Math.min(MOST_ANISOTROPY, o.anisotropy ?? 1) });
}

/** the maps of a material that a repeat or a rug lays anew */
const MAPS = ["map", "normalMap"] as const;

/** a material of a spec: everything it is made of is in its key, so two specs that differ are never one material */
const makeOf = (spec: MaterialSpec): string => JSON.stringify({ ...spec, texture: spec.texture?.id });

export class Library {
  private holding: Holding;
  /** what this library took from the shelf, by key: each key is taken once by a library, and given back once */
  private got = new Map<string, unknown>();
  private owned: { dispose(): void }[] = [];
  /** what was made for the library alone and is shared by the rooms made with it (`hold`) */
  private held = new Set<object>();
  /** the materials that shine by themselves, with the strength they have by day */
  readonly glows: { material: THREE.MeshPhongMaterial; base: number }[] = [];

  constructor(
    readonly anisotropy = 1,
    shelf: Shelf = SHELF,
  ) {
    this.holding = new Holding(shelf);
  }

  private get shelf(): Shelf {
    return this.holding.shelf;
  }

  private take<T>(key: string, make: () => Shelved<T>): T {
    if (this.got.has(key)) return this.got.get(key) as T;
    const value = this.holding.take(key, make);
    this.got.set(key, value);
    return value;
  }

  private counted(kinds: readonly string[]): number {
    let n = 0;
    for (const key of this.got.keys()) if (kinds.some((k) => key.startsWith(k))) n++;
    return n;
  }

  get materialCount(): number {
    return this.counted(["material|"]);
  }

  get cloneCount(): number {
    return this.counted(["repeated|", "carpet|"]);
  }

  private textureKey(spec: TextureSpec): string {
    return `texture|${spec.id}|${this.anisotropy}`;
  }

  /** the texture of a spec as it is made for the shelf: painted once (the painting is kept by name for the life of the page) */
  private makeTexture(spec: TextureSpec): Shelved<Made> {
    const painted = paintTexture(spec);
    // (the new look draws the wood, the stone and the bricks of the rooms anew, in the middle colour of the old picture: look/faces.ts)
    const drawn = lookMode() === "new" && roomFace(spec.id) ? roomTexture(spec.id, middleOf(painted.color), Math.min(MOST_ANISOTROPY, this.anisotropy)) : null;
    if (drawn) return { value: { map: drawn, normal: null }, parts: [drawn], dispose: () => drawn.dispose() };
    const opts = { clamp: spec.clamp, anisotropy: this.anisotropy };
    const made: Made = { map: dataTexture(painted.color, painted.width, painted.height, opts), normal: painted.normal ? dataTexture(painted.normal, painted.width, painted.height, opts) : null };
    return {
      value: made,
      parts: made.normal ? [made.map, made.normal] : [made.map],
      dispose: () => {
        made.map.dispose();
        made.normal?.dispose();
      },
    };
  }

  /** a hold on the texture of a spec for something on the shelf made with it, and the way to give the hold back */
  private holdTexture(spec: TextureSpec): { made: Made; give: () => void } {
    const key = this.textureKey(spec);
    return { made: this.shelf.take(key, () => this.makeTexture(spec)), give: () => this.shelf.give(key) };
  }

  /** the texture of a spec, one for a name */
  texture(spec: TextureSpec): Made {
    return this.take(this.textureKey(spec), () => this.makeTexture(spec));
  }

  /** a picture painted on a raster, one texture for a name, a size and a way of laying it; it is sharp near and smooth far, and does not repeat */
  picture(id: string, width: number, height: number, paint: (r: Raster) => void, o: TextureOptions = {}): THREE.DataTexture {
    const laid = { clamp: true, mipmaps: false, ...o };
    const key = `picture|${id}|${width}x${height}|${laid.clamp}|${laid.mipmaps}|${laid.smooth ?? false}|${this.anisotropy}`;
    return this.take(key, () => {
      const r = new Raster(width, height);
      paint(r);
      const t = dataTexture(r.data, width, height, { ...laid, anisotropy: this.anisotropy });
      return { value: t, dispose: () => t.dispose() };
    });
  }

  private materialKey(spec: MaterialSpec): string {
    return `material|${spec.id}|${makeOf(spec)}|${this.anisotropy}`;
  }

  /** the material of a spec as it is made for the shelf: it holds the texture it is laid with for as long as it is on the shelf itself */
  private makeMaterial(spec: MaterialSpec): Shelved<THREE.Material> {
    if (spec.kind === "basic") {
      const m = new THREE.MeshBasicMaterial({ color: raw(spec.color ?? 0) });
      return { value: m, dispose: () => m.dispose() };
    }
    const params: THREE.MeshPhongMaterialParameters = { specular: raw(spec.specular ?? NO_SPECULAR) };
    if (spec.shininess !== undefined) params.shininess = spec.shininess;
    if (spec.color !== undefined) params.color = raw(spec.color);
    const texture = spec.texture ? this.holdTexture(spec.texture) : null;
    if (texture) {
      params.map = texture.made.map;
      if (texture.made.normal) params.normalMap = texture.made.normal;
    }
    if (spec.double) params.side = THREE.DoubleSide;
    if (spec.alphaTest !== undefined) params.alphaTest = spec.alphaTest;
    if (spec.transparent) params.transparent = true;
    if (spec.opacity !== undefined) params.opacity = spec.opacity;
    if (spec.shine !== undefined) {
      params.emissive = raw(spec.shine);
      params.emissiveIntensity = spec.strength ?? 1;
    }
    const m = new THREE.MeshPhongMaterial(params);
    return {
      value: m,
      dispose: () => {
        m.dispose();
        texture?.give();
      },
    };
  }

  /** a hold on the material of a spec for something on the shelf made from it, and the way to give the hold back */
  private holdMaterial(spec: MaterialSpec): { material: THREE.Material; give: () => void } {
    const key = this.materialKey(spec);
    return { material: this.shelf.take(key, () => this.makeMaterial(spec)), give: () => this.shelf.give(key) };
  }

  /** the material of a spec, one for a name and make */
  material(spec: MaterialSpec): THREE.Material {
    const key = this.materialKey(spec);
    const known = this.got.has(key);
    const m = this.take(key, () => this.makeMaterial(spec));
    // a material that shines is made brighter in the evening by whoever draws with it: each library that holds it knows it
    if (!known && spec.kind === "glow") this.glows.push({ material: m as THREE.MeshPhongMaterial, base: spec.strength ?? 1 });
    return m;
  }

  /** the maps of a material laid anew: copies of its pictures (one picture on the screen for all of them) with a repeat and an offset of their own */
  private static relaid(m: THREE.MeshPhongMaterial, repeat: readonly [number, number], offset?: readonly [number, number]): THREE.Texture[] {
    const laid: THREE.Texture[] = [];
    for (const n of MAPS) {
      const t = m[n];
      if (!t) continue;
      const copy = t.clone();
      copy.repeat.set(repeat[0], repeat[1]);
      if (offset) copy.offset.set(offset[0], offset[1]);
      copy.needsUpdate = true;
      m[n] = copy;
      laid.push(copy);
    }
    return laid;
  }

  /** the material of a spec with its pattern repeated ru by rv, one clone for each name and repeat */
  repeated(spec: MaterialSpec, ru: number, rv: number): THREE.Material {
    // the material itself is the library's too, as it was asked for (a glow among them is made brighter in the evening)
    this.material(spec);
    return this.take(`repeated|${this.materialKey(spec)}|${ru}|${rv}`, () => {
      const base = this.holdMaterial(spec);
      const c = (base.material as THREE.MeshPhongMaterial).clone();
      const laid = Library.relaid(c, [ru, rv]);
      return {
        value: c,
        parts: laid,
        dispose: () => {
          laid.forEach((t) => t.dispose());
          c.dispose();
          base.give();
        },
      };
    });
  }

  /** a rug: its pattern repeats along its length, and it begins `offset` into the pattern */
  carpet(texture: TextureSpec, repeatV: number, offset: number): THREE.Material {
    return this.take(`carpet|${texture.id}|${repeatV}|${offset}|${this.anisotropy}`, () => {
      const held = this.holdTexture(texture);
      const m = new THREE.MeshPhongMaterial({ map: held.made.map, shininess: CARPET_SHININESS, specular: raw(NO_SPECULAR) });
      if (held.made.normal) m.normalMap = held.made.normal;
      const laid = Library.relaid(m, [1, repeatV], [0, offset]);
      return {
        value: m,
        parts: laid,
        dispose: () => {
          laid.forEach((t) => t.dispose());
          m.dispose();
          held.give();
        },
      };
    });
  }

  /** something the library lets go of when it is let go of itself (a material or geometry a room made for itself) */
  keep<T extends { dispose(): void }>(thing: T): T {
    this.owned.push(thing);
    return thing;
  }

  /** something made once for the library and shared by every room made with it (the glass of the windows, the sky of the stub): it is the library's own, as what it made by name is, and goes with it */
  hold<T extends { dispose(): void }>(thing: T): T {
    this.held.add(thing);
    return this.keep(thing);
  }

  /**
   * whether a texture or a material is shared: on the shelf, or held by the library. a room drawn lets go, when it goes, of everything in it that is not (kit/realize.ts): what was made for
   * that one drawing of the room is the room's, and what is shared stays for the next room and goes with the last library that holds it.
   */
  owns(thing: object): boolean {
    return this.holding.owns(thing) || this.held.has(thing);
  }

  /** nothing was made with the library yet */
  get fresh(): boolean {
    return this.got.size + this.owned.length === 0;
  }

  /**
   * takes everything another library holds as its own, and leaves the other empty: a room that was made ahead of time, with a library of its own, is given to the library the walk keeps for
   * that room, so the one rule of the walk (a library is let go of when its room is far) lets go of it. only a library that made nothing yet takes another.
   */
  adopt(other: Library): boolean {
    if (!this.fresh || other === this) return false;
    this.holding.adopt(other.holding);
    this.got = other.got;
    this.owned = other.owned;
    this.held = other.held;
    this.glows.push(...other.glows);
    other.got = new Map();
    other.owned = [];
    other.held = new Set();
    other.glows.length = 0;
    return true;
  }

  dispose(): void {
    // what is let go of may ask the library to forget it (a room drawn that goes with its library), and asks whether the library shares a thing: the list is taken first, and what is
    // shared is given back to the shelf after
    const owned = this.owned;
    this.owned = [];
    owned.forEach((o) => o.dispose());
    this.holding.release();
    this.got.clear();
    this.held.clear();
    this.glows.length = 0;
  }
}
