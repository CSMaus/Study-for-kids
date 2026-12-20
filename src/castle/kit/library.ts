import * as THREE from "three";
import { SPECULAR_DIM } from "../palette";
import type { MaterialSpec, TextureSpec } from "../types";
import { paintTexture } from "./paint";
import { Raster } from "./raster";

/**
 * the textures and materials of the castle's page, made from specs and held until the page is left. a name is one thing: a texture painted once is one
 * texture for every room, a material of one name is one material, and a pattern that repeats is one clone of its material for each repeat.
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

type Made = { map: THREE.DataTexture; normal: THREE.DataTexture | null };
/** `clamp`: the edges are not repeated; `mipmaps: false`: no smaller copies; `smooth`: smooth near, where the prototype's sharp pixels are the rule */
export type TextureOptions = { clamp?: boolean; mipmaps?: boolean; smooth?: boolean };

/** the bytes of a picture as a texture of three.js: its rows run from the top, and a data texture reads its first row as the bottom */
export function dataTexture(bytes: Uint8ClampedArray, width: number, height: number, o: TextureOptions & { anisotropy?: number } = {}): THREE.DataTexture {
  const flipped = new Uint8Array(bytes.length);
  for (let y = 0; y < height; y++) flipped.set(bytes.subarray(y * width * 4, (y + 1) * width * 4), (height - 1 - y) * width * 4);
  const t = new THREE.DataTexture(flipped, width, height, THREE.RGBAFormat);
  t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.magFilter = o.smooth ? THREE.LinearFilter : THREE.NearestFilter;
  t.minFilter = o.mipmaps === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = o.mipmaps !== false;
  t.anisotropy = Math.min(MOST_ANISOTROPY, o.anisotropy ?? 1);
  t.needsUpdate = true;
  return t;
}

export class Library {
  private textures = new Map<string, Made>();
  private rasters = new Map<string, THREE.DataTexture>();
  private materials = new Map<string, THREE.Material>();
  private clones = new Map<string, THREE.Material>();
  private owned: { dispose(): void }[] = [];
  /** what is the library's own and is shared by whoever asks for the same name: the textures and materials it made by name, and what it was told to `hold` */
  private mine = new Set<object>();
  /** the materials that shine by themselves, with the strength they have by day */
  readonly glows: { material: THREE.MeshPhongMaterial; base: number }[] = [];

  constructor(readonly anisotropy = 1) {}

  get materialCount(): number {
    return this.materials.size;
  }

  get cloneCount(): number {
    return this.clones.size;
  }

  /** the texture of a spec, painted once (the painting is kept by name for the life of the page) */
  texture(spec: TextureSpec): Made {
    const known = this.textures.get(spec.id);
    if (known) return known;
    const painted = paintTexture(spec);
    const opts = { clamp: spec.clamp, anisotropy: this.anisotropy };
    const made: Made = { map: dataTexture(painted.color, painted.width, painted.height, opts), normal: painted.normal ? dataTexture(painted.normal, painted.width, painted.height, opts) : null };
    this.textures.set(spec.id, made);
    this.mine.add(made.map);
    if (made.normal) this.mine.add(made.normal);
    return made;
  }

  /** a picture painted on a raster, one texture for a name; it is sharp near and smooth far, and does not repeat */
  picture(id: string, width: number, height: number, paint: (r: Raster) => void, o: TextureOptions = {}): THREE.DataTexture {
    const known = this.rasters.get(id);
    if (known) return known;
    const r = new Raster(width, height);
    paint(r);
    const t = dataTexture(r.data, width, height, { clamp: true, mipmaps: false, anisotropy: this.anisotropy, ...o });
    this.rasters.set(id, t);
    this.mine.add(t);
    return t;
  }

  /** the material of a spec, one for a name */
  material(spec: MaterialSpec): THREE.Material {
    const known = this.materials.get(spec.id);
    if (known) return known;
    const m = this.make(spec);
    this.materials.set(spec.id, m);
    this.mine.add(m);
    return m;
  }

  /** the material of a spec with its pattern repeated ru by rv, one clone for each name and repeat */
  repeated(spec: MaterialSpec, ru: number, rv: number): THREE.Material {
    const key = `${spec.id}|${ru}|${rv}`;
    const known = this.clones.get(key);
    if (known) return known;
    const base = this.material(spec) as THREE.MeshPhongMaterial;
    const c = base.clone();
    for (const n of ["map", "normalMap"] as const) {
      const t = base[n];
      if (t) {
        const t2 = t.clone();
        t2.repeat.set(ru, rv);
        t2.needsUpdate = true;
        c[n] = t2;
        this.mine.add(t2);
      }
    }
    this.clones.set(key, c);
    this.mine.add(c);
    return c;
  }

  /** a rug: its pattern repeats along its length, and it begins `offset` into the pattern */
  carpet(texture: TextureSpec, repeatV: number, offset: number): THREE.Material {
    const key = `carpet.${texture.id}|${repeatV}|${offset}`;
    const known = this.clones.get(key);
    if (known) return known;
    const t = this.texture(texture);
    const m = new THREE.MeshPhongMaterial({ map: t.map.clone(), shininess: CARPET_SHININESS, specular: raw(NO_SPECULAR) });
    if (t.normal) m.normalMap = t.normal.clone();
    for (const n of ["map", "normalMap"] as const) {
      const tex = m[n];
      if (tex) {
        tex.repeat.set(1, repeatV);
        tex.offset.set(0, offset);
        tex.needsUpdate = true;
        this.mine.add(tex);
      }
    }
    this.clones.set(key, m);
    this.mine.add(m);
    return m;
  }

  /** something the library lets go of when it is let go of itself (a material or geometry a room made for itself) */
  keep<T extends { dispose(): void }>(thing: T): T {
    this.owned.push(thing);
    return thing;
  }

  /** something made once for the library and shared by every room made with it (the glass of the windows, the sky of the stub): it is the library's own, as what it made by name is, and goes with it */
  hold<T extends { dispose(): void }>(thing: T): T {
    this.mine.add(thing);
    return this.keep(thing);
  }

  /**
   * whether a texture or a material is the library's own and shared. a room drawn lets go, when it goes, of everything in it that is not (kit/realize.ts): what was made for that one drawing
   * of the room is the room's, and what the library shares stays for the next room and goes with the library.
   */
  owns(thing: object): boolean {
    return this.mine.has(thing);
  }

  /** nothing was made with the library yet */
  get fresh(): boolean {
    return this.textures.size + this.rasters.size + this.materials.size + this.clones.size + this.owned.length === 0;
  }

  /**
   * takes everything another library made as its own, and leaves the other empty: a room that was made ahead of time, with a library of its own, is given to the library the walk keeps for
   * that room, so the one rule of the walk (a library is let go of when its room is far) lets go of it. only a library that made nothing yet takes another.
   */
  adopt(other: Library): boolean {
    if (!this.fresh || other === this) return false;
    this.textures = other.textures;
    this.rasters = other.rasters;
    this.materials = other.materials;
    this.clones = other.clones;
    this.owned = other.owned;
    this.mine = other.mine;
    this.glows.push(...other.glows);
    other.textures = new Map();
    other.rasters = new Map();
    other.materials = new Map();
    other.clones = new Map();
    other.owned = [];
    other.mine = new Set();
    other.glows.length = 0;
    return true;
  }

  private make(spec: MaterialSpec): THREE.Material {
    if (spec.kind === "basic") return new THREE.MeshBasicMaterial({ color: raw(spec.color ?? 0) });
    const params: THREE.MeshPhongMaterialParameters = { specular: raw(spec.specular ?? NO_SPECULAR) };
    if (spec.shininess !== undefined) params.shininess = spec.shininess;
    if (spec.color !== undefined) params.color = raw(spec.color);
    if (spec.texture) {
      const t = this.texture(spec.texture);
      params.map = t.map;
      if (t.normal) params.normalMap = t.normal;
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
    if (spec.kind === "glow") this.glows.push({ material: m, base: spec.strength ?? 1 });
    return m;
  }

  dispose(): void {
    this.materials.forEach((m) => m.dispose());
    this.clones.forEach((m) => {
      for (const n of ["map", "normalMap"] as const) (m as THREE.MeshPhongMaterial)[n]?.dispose();
      m.dispose();
    });
    this.rasters.forEach((t) => t.dispose());
    this.textures.forEach((t) => {
      t.map.dispose();
      t.normal?.dispose();
    });
    // what is let go of may ask the library to forget it (a room drawn that goes with its library): the list is taken first
    const owned = this.owned;
    this.owned = [];
    owned.forEach((o) => o.dispose());
    this.mine.clear();
    this.materials.clear();
    this.clones.clear();
    this.rasters.clear();
    this.textures.clear();
    this.owned = [];
    this.glows.length = 0;
  }
}

const CARPET_SHININESS = 5;
