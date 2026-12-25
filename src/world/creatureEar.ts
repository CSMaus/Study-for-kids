/**
 * the creatures of the world as the sound hears them (src/lib/soundscape.ts): each frame the world says where each rabbit and cat is and what it does, and whoever listens keeps the last
 * word. nothing is said while no one listens, so a world with no sound pays nothing for it. the world knows nothing of the sound: it only says, as it gives the night (daylight.ts).
 */

export type CreatureSeen = { kind: "bunny" | "cat"; id: number; x: number; z: number; mode: string };

let ear: ((seen: CreatureSeen) => void) | null = null;

/** the one who listens, or null: no one */
export function setCreatureEar(listener: ((seen: CreatureSeen) => void) | null): void {
  ear = listener;
}

/** the world says where a creature is and what it does */
export function hearCreature(kind: CreatureSeen["kind"], id: number, x: number, z: number, mode: string): void {
  if (ear) ear({ kind, id, x, z, mode });
}
