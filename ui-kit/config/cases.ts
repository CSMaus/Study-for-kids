// every design the kit carries, by name. one folder per case, each with the same
// scripts. base and edge_light stay because pixel_art_cute starts from them.
// a case can start from another one: import that case's script and spread it,
// changing only the fields that differ, for example
//   export const buttons = defineButtons({ ...base, shape: "square" });
import { theme as base } from "./base/index.ts";
import { theme as edge_light } from "./edge_light/index.ts";
import { theme as pixel_art_cute } from "./pixel_art_cute/index.ts";

export const cases = { base, edge_light, pixel_art_cute };

export type CaseName = keyof typeof cases;
