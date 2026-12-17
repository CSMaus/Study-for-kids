import { definePanels } from "../kinds.ts";
import { stageCss } from "./stage.ts";

// panels of pixel_art_cute: a two-pixel border, square corners, the panel colour. the hard shadow, the page with a
// world, the notices and the less-motion rule are in stage.ts and come in as the extra css.
export const panels = definePanels({ style: "bordered", padding: 16, corner: 0, border: 2, heading: "inside", extraCss: stageCss });
