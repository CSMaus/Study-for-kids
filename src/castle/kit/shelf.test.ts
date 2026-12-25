import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { SHELF, createShelf, type Shelf } from "@/world/shared";
import { builtRooms, loadRoom } from "../rooms/registry";
import { Library } from "./library";
import { M } from "./materials";
import { skyOutlook } from "./outlook";
import { realizeRoom } from "./realize";
import { TX } from "./textures";

/**
 * one shelf of textures and materials for the page (.local/optimisation-minecraft.md, stage 2): a room asks for a name and gets the very texture and material another room got for it,
 * a room that is let go of does not take them from the others, and the last one lets go of them. sharing changes nothing that is seen: every room that asks for a name would have made
 * the same picture and the same material for it on its own.
 */

/**
 * the textures the screen would hold with every room of the castle kept at once: at most this many. each room with a library of its own made 431; on the one shelf they are 255, and what is
 * left are the pictures a room paints for itself alone (its paintings, its murals, its sky)
 */
const MOST_TEXTURES = 260;

/** a short hash of bytes */
const hashOf = (bytes: ArrayLike<number>): string => {
  let h = 2166136261;
  for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 16777619);
  return (h >>> 0).toString(16);
};

/** what a texture shows and how it is laid, everything but its own name */
const textureMark = (t: THREE.Texture | null | undefined): string => {
  if (!t) return "-";
  const image = t.image as { data?: ArrayLike<number>; width: number; height: number };
  return [image.width, image.height, image.data ? hashOf(image.data) : "image", t.wrapS, t.wrapT, t.magFilter, t.minFilter, t.anisotropy, t.colorSpace, t.repeat.toArray(), t.offset.toArray()].join(",");
};

/** what a material shows, everything but its own name */
const materialMark = (m: THREE.Material): string => {
  const p = m as THREE.MeshPhongMaterial;
  return [m.type, p.color?.getHexString(THREE.LinearSRGBColorSpace), p.emissive?.getHexString(THREE.LinearSRGBColorSpace), p.emissiveIntensity, p.specular?.getHexString(THREE.LinearSRGBColorSpace), p.shininess, m.opacity, m.transparent, m.side, m.alphaTest, m.depthWrite, m.blending, textureMark(p.map), textureMark(p.normalMap)].join("|");
};

const markOf = (value: unknown): string => {
  if ((value as THREE.Material).isMaterial) return materialMark(value as THREE.Material);
  if ((value as THREE.Texture).isTexture) return textureMark(value as THREE.Texture);
  const pair = value as { map: THREE.Texture; normal: THREE.Texture | null };
  return `${textureMark(pair.map)}+${textureMark(pair.normal)}`;
};

/** every room drawn with a library on the shelf given, all kept at once (the most a walk can hold) */
async function drawAll(shelfFor: (room: string) => Shelf): Promise<{ libs: Library[]; roots: THREE.Object3D[]; shelves: Map<string, Shelf> }> {
  const libs: Library[] = [];
  const roots: THREE.Object3D[] = [];
  const shelves = new Map<string, Shelf>();
  for (const id of builtRooms()) {
    const module = await loadRoom(id);
    const shelf = shelfFor(id);
    shelves.set(id, shelf);
    const lib = new Library(1, shelf);
    const scene = realizeRoom(module, lib, skyOutlook(lib));
    scene.setLayers({ always: true, set: true, finds: true });
    libs.push(lib);
    roots.push(scene.root);
  }
  return { libs, roots, shelves };
}

/** the textures the screen would hold for these rooms: one for each picture and way of laying it (three.js shares one between the copies of a picture) */
const screenTextures = (roots: readonly THREE.Object3D[]): number => {
  const held = new Set<string>();
  for (const root of roots)
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const list = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
      for (const m of list)
        for (const value of Object.values(m)) {
          const t = value as THREE.Texture | null;
          if (t?.isTexture) held.add([t.source.uuid, t.wrapS, t.wrapT, t.magFilter, t.minFilter, t.anisotropy, t.colorSpace].join(","));
        }
    });
  return held.size;
};

describe("The shelf of textures and materials", () => {
  it("gives two rooms that ask for one name the same texture and material, and lets go of them when the last room goes", () => {
    const shelf = createShelf();
    const a = new Library(1, shelf);
    const b = new Library(1, shelf);
    const map = a.texture(TX.wood).map;
    expect(b.texture(TX.wood).map).toBe(map);
    expect(b.material(M.wood)).toBe(a.material(M.wood));
    expect(b.repeated(M.wood, 2, 3)).toBe(a.repeated(M.wood, 2, 3));
    let gone = 0;
    map.addEventListener("dispose", () => gone++);
    a.dispose();
    expect(gone).toBe(0);
    expect(shelf.has(map)).toBe(true);
    expect(b.owns(map)).toBe(true);
    b.dispose();
    expect(gone).toBe(1);
    expect(shelf.size).toBe(0);
  });

  it("is the same picture and material for a name in every room that asks for it, so sharing changes nothing that is seen", async () => {
    const { libs, shelves } = await drawAll(() => createShelf());
    // the parts of a room made once for the page (the stairs of the vestibule, the things of the nest) are on the page's own shelf: they are held against every room too
    shelves.set("page", SHELF);
    const seen = new Map<string, { room: string; mark: string }>();
    const differ: string[] = [];
    for (const [room, shelf] of shelves)
      for (const key of shelf.keys()) {
        const mark = markOf(shelf.peek(key));
        const first = seen.get(key);
        if (!first) seen.set(key, { room, mark });
        else if (first.mark !== mark) differ.push(`${key}: ${first.room} / ${room}`);
      }
    libs.forEach((l) => l.dispose());
    expect(differ).toEqual([]);
    expect(seen.size).toBeGreaterThan(20);
  });

  it(`holds no more than ${MOST_TEXTURES} textures with every room of the castle kept at once, fewer than a library of its own for each room made`, async () => {
    const own = await drawAll(() => createShelf());
    const before = screenTextures(own.roots);
    own.libs.forEach((l) => l.dispose());
    const shelf = createShelf();
    const shared = await drawAll(() => shelf);
    const after = screenTextures(shared.roots);
    shared.libs.forEach((l) => l.dispose());
    expect(shelf.size).toBe(0);
    expect(after).toBeLessThanOrEqual(MOST_TEXTURES);
    expect(after).toBeLessThan(before);
  });
});
