import type { Builder } from "../../kit/builder";
import { buildFittings } from "./build-fittings";
import { buildGallery } from "./build-gallery";
import { buildShell } from "./build-shell";

/**
 * the vestibule, placed with the builder (the prototype's "вестибюль"): a hall under a starry dome with its two south corners cut, a niche on each side, the
 * bay of the entrance, and a gallery along the north wall that two stairs climb to. there is no chest, no set and no finds: everything is there at once, so
 * every thing of the room is in the layer `always`. the prototype's numbers are kept; the names of the things are new.
 */

export function build(b: Builder): void {
  buildShell(b);
  buildGallery(b);
  buildFittings(b);
}
