import { lineText } from "@/explain/texts";
import { LINKS, type RoomId } from "../ids";
import type { CastleState } from "../types";
import { REVEALS, touchedOf, type Item } from "./series";

/**
 * the words of the series: what the counter says and how an item is named. the words are in the approved files of src/explain/castle/ (build.<language>.json, and the room files for the
 * names of rooms); this file picks the line and its places and writes none.
 */

export const say = (id: string, values?: Record<string, string | number>): string => lineText("castle/build", id, values);

/** the name of a room: the annex it is for the two rooms of the annexes, its own for the others */
const roomName = (room: RoomId): string => (room === "greenhouse" || room === "tower" ? say(`annex.${room}`) : lineText(`castle/${room}`, `room.${room}`));

/** the name of an item as the counter says it; a step of several stages is named by its stages with commas between */
export function nameOf(item: Item): string {
  switch (item.kind) {
    case "step":
      return item.stages.map((stage) => say(`stage.${stage}`)).join(", ");
    case "annex":
      return say(`annex.${item.id}`);
    case "door":
      return say("reveal.door", { name: roomName(LINKS[item.id].to) });
    case "chest":
      return say("reveal.chest", { name: roomName(item.room) });
    case "finds":
      return say("reveal.finds", { name: roomName(item.room) });
  }
}

/** what the counter says: the site before the first item, "step n of m" for a step and "opening n of m" for an opening, and how many items are done */
export function counterOf(items: readonly Item[], state: CastleState, steps: number): { text: string; at: number } {
  const touched = touchedOf(items, state);
  if (touched < 0) return { text: say("castle.site"), at: 0 };
  const item = items[touched];
  const name = nameOf(item);
  const text = item.kind === "step" ? say("castle.step", { n: item.n, count: steps, name }) : say("castle.reveal", { n: touched - steps + 1, count: REVEALS.length, name });
  return { text, at: touched + 1 };
}
