import * as THREE from "three";

/**
 * the one shelf of textures and materials of the page (.local/optimisation-minecraft.md, stage 2): a thing is made once for its key (a texture for its name and options, a material for
 * its kind and options) and given to whoever asks for that key, wherever in the game it is asked for: the village, the castle seen from outside, every room. each who takes it gives it
 * back when done with it (`Holding`), and the thing is let go of when the last one gave it back. so a stone painted for the vestibule is the stone of the library too, and a room that is
 * let go of does not take away what another still draws with.
 */

/** what is made for a key: the thing, everything of it the holders must not let go of themselves, and how it is let go of when nobody holds it */
export type Made<T> = { value: T; parts?: readonly object[]; dispose(): void };

type Entry = { made: Made<unknown>; count: number };

export type Shelf = {
  /** the thing of a key, made by `make` the first time; each take is one hold on it */
  take<T>(key: string, make: () => Made<T>): T;
  /** one hold on the thing of a key is given back; the last lets go of it */
  give(key: string): void;
  /** whether a thing (or a part of it) is on the shelf */
  has(thing: object): boolean;
  /** the thing of a key, if it is on the shelf, with no hold taken on it (for the checks) */
  peek(key: string): unknown;
  /** how many things are on the shelf, and the keys (for the checks) */
  readonly size: number;
  keys(): string[];
};

export function createShelf(): Shelf {
  const entries = new Map<string, Entry>();
  const things = new Map<object, number>();
  const mark = (made: Made<unknown>, by: number): void => {
    for (const t of [made.value as object, ...(made.parts ?? [])]) {
      if (t === null || typeof t !== "object") continue;
      const n = (things.get(t) ?? 0) + by;
      if (n > 0) things.set(t, n);
      else things.delete(t);
    }
  };
  return {
    take<T>(key: string, make: () => Made<T>): T {
      let entry = entries.get(key);
      if (!entry) {
        const made = make();
        entry = { made, count: 0 };
        entries.set(key, entry);
        mark(made, 1);
      }
      entry.count++;
      return entry.made.value as T;
    },
    give(key) {
      const entry = entries.get(key);
      if (!entry) return;
      entry.count--;
      if (entry.count > 0) return;
      entries.delete(key);
      mark(entry.made, -1);
      entry.made.dispose();
    },
    has: (thing) => things.has(thing),
    peek: (key) => entries.get(key)?.made.value,
    get size() {
      return entries.size;
    },
    keys: () => [...entries.keys()],
  };
}

/** the shelf of the page */
export const SHELF: Shelf = createShelf();

/**
 * what one user of the shelf took (a room's library, the world's kit, the site's materials): every key it took, given back together when it is let go of. it may take another holding's
 * keys as its own (`adopt`), so what was made ahead for a room goes with the room
 */
export class Holding {
  private taken: string[] = [];

  constructor(readonly shelf: Shelf = SHELF) {}

  take<T>(key: string, make: () => Made<T>): T {
    this.taken.push(key);
    return this.shelf.take(key, make);
  }

  /** whether a thing is the shelf's, so it is not let go of by whoever draws with it */
  owns(thing: object): boolean {
    return this.shelf.has(thing);
  }

  get empty(): boolean {
    return this.taken.length === 0;
  }

  adopt(other: Holding): void {
    this.taken.push(...other.taken);
    other.taken = [];
  }

  release(): void {
    const taken = this.taken;
    this.taken = [];
    taken.forEach((key) => this.shelf.give(key));
  }
}

/** a texture that is let go of with its key: it and nothing else */
export const lone = <T extends { dispose(): void }>(thing: T): Made<T> => ({ value: thing, dispose: () => thing.dispose() });

/** how a picture of points is laid on a face: `clamp` its edges are not repeated, `mipmaps: false` it has no smaller copies, `smooth` it is smooth near (the pictures of the world are sharp) */
export type PixelOptions = { clamp?: boolean; mipmaps?: boolean; smooth?: boolean; anisotropy?: number; srgb?: boolean };

/**
 * the one way the game makes a texture of points painted in code: the rows of a picture run from the top, and a data texture reads its first row as the bottom, so they are turned over.
 * sharp near (unless `smooth`), smoothed between its levels far, so it does not glitter when the camera or a thing moves
 */
export function pixelTexture(bytes: ArrayLike<number> & { subarray(a: number, b: number): ArrayLike<number> }, width: number, height: number, o: PixelOptions = {}): THREE.DataTexture {
  const flipped = new Uint8Array(width * height * 4);
  const row = width * 4;
  for (let y = 0; y < height; y++) flipped.set(bytes.subarray(y * row, (y + 1) * row), (height - 1 - y) * row);
  const t = new THREE.DataTexture(flipped, width, height, THREE.RGBAFormat);
  if (o.srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.magFilter = o.smooth ? THREE.LinearFilter : THREE.NearestFilter;
  t.minFilter = o.mipmaps === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = o.mipmaps !== false;
  t.anisotropy = o.anisotropy ?? 1;
  t.needsUpdate = true;
  return t;
}
