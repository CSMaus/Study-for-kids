import { defineInputs } from "../kinds.ts";
import { TOUCH_SIZE } from "./stage.ts";

// inputs of pixel_art_cute: a two-pixel box, as tall as a finger.
export const inputs = defineInputs({ style: "box", height: TOUCH_SIZE, border: 2, extraCss: "" });
