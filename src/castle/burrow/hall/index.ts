import type { BurrowModule } from "../types";
import { build } from "./build";
import { data } from "./data";

/** the hall of the burrow: what the list of the burrow's places (burrow/registry.ts) takes */
export const place: BurrowModule = { data, build };
