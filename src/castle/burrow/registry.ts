import type { BurrowId } from "./ids";
import type { BurrowModule } from "./types";

/** the places of the burrow, each loaded when it is first gone into (its code comes in a file of its own, as a room's does) */
const LOADERS: Record<BurrowId, () => Promise<BurrowModule>> = {
  hall: () => import("./hall").then((m) => m.place),
  cave: () => import("./cave").then((m) => m.place),
};

export const loadBurrow = (id: BurrowId): Promise<BurrowModule> => LOADERS[id]();
