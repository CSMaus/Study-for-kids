import type { CaseName } from "./cases.ts";

// the cases the product carries: one. the sheet themes.css has this case only.
export const SHIPPED: CaseName[] = ["pixel_art_cute"];

// the key in local storage that holds a visitor's choice; the kit's switch is not used here
export const CASE_KEY = "kit_case";
