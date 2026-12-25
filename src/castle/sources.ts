import type { Item } from "./types";

/**
 * the things of a room that sound by themselves (.local/sound/sound-pack.md, section 7): a brazier, a fireplace or the fire of a stove, the pot of the kitchen, the clock on the mantel, the
 * glowing moths of the greenhouse. they are read from what the room's builder recorded, by the names of its parts, so a source is where the thing is drawn and nowhere else; the sound asks
 * for them (src/lib/soundPlaces.ts). a room that has none of them has no source.
 */

export type SourceKind = "brazier" | "fireplace" | "pot" | "clock" | "fireflies";

/** the kinds of source a part of a room is, by its name: the braziers of the throne room and of the nest, the library's fireplace (its clock stands on the mantel), the kitchen's fire and cookware */
export function sourcesOfPart(part: string): readonly SourceKind[] {
  if (/^brazier[.-]\d+$/.test(part)) return ["brazier"];
  if (part === "fireplace") return ["fireplace", "clock"];
  // the kitchen's stove: its fire, and the cauldron and the pot on its plate over the fire (the cookware is drawn by a call of its own, with no point the builder keeps)
  if (part === "fire") return ["fireplace", "pot"];
  if (part === "cookware") return ["pot"];
  if (part === "moths") return ["fireflies"];
  return [];
}

/** the middle of each thing that sounds in a room, seen from above, by kind (a part of many pieces is the mean of their points) */
export function roomSources(items: readonly Item[]): Partial<Record<SourceKind, (readonly [number, number])[]>> {
  const parts = new Map<string, { x: number; z: number; n: number }>();
  for (const item of items) {
    if (sourcesOfPart(item.part).length === 0) continue;
    const at = "at" in item && Array.isArray(item.at) ? item.at : "from" in item && Array.isArray(item.from) ? item.from : null;
    if (!at) continue;
    const p = parts.get(item.part) ?? { x: 0, z: 0, n: 0 };
    p.x += at[0];
    p.z += at[2];
    p.n++;
    parts.set(item.part, p);
  }
  const out: Partial<Record<SourceKind, (readonly [number, number])[]>> = {};
  for (const [part, p] of parts) for (const kind of sourcesOfPart(part)) (out[kind] ??= []).push([p.x / p.n, p.z / p.n]);
  return out;
}
