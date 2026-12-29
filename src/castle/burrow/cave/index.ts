import type { BurrowModule } from "../types";
import { caveBodies, data } from "./data";
import { caveLife } from "./life";

/** the cave behind the mine of the dragons: a narrow tunnel with lava in its rock (its numbers and bodies: data.ts, its drawing: life.ts) */
export const place: BurrowModule = {
  data,
  build(b) {
    b.into("always").as("life");
    b.custom(
      () => caveLife(),
      caveBodies().map((body) => ({ shape: "box" as const, ...body })),
    );
  },
};
