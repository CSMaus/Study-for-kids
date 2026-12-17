import { defineColours, type Colours, type Hues } from "../kinds.ts";

// the palettes of pixel_art_cute, by short name, chosen the same way as in edge_light
// (VITE_KIT_PALETTE, or the select in development). the first is the green peach
// palette from samples/theme-green-peach.jpg, with its lights once for the light page and once for the dark.
//   T_GP   green peach: lychee ground, sky cloud panels, cupid pink primary, veranda blue secondary

// one palette: its hues for the light page and for the dark page

// the light page is soft: a lychee ground, no pure white and no pure black. the secondary text and the
// borders are set so that text reads at 4.5 to 1 on the ground and a two-pixel edge shows at 3 to 1.
const LIGHT = {
  background: "#edecdb",
  card: "#f5f4e8",
  foreground: "#2b3a3a",
  "muted-foreground": "#4f6060",
  border: "#648586",
} as const;

const DARK = {
  background: "#1f2a2b",
  card: "#283536",
  foreground: "#edecdb",
  "muted-foreground": "#a7bcbd",
  border: "#3b4b4c",
} as const;

const palette = (light: Hues, dark: Hues): Colours => defineColours({ default: "light", light: { ...LIGHT, ...light }, dark: { ...DARK, ...dark } });

export const PALETTES: Record<string, Colours> = {
  T_GP: palette(
    {
      // the pink of a filled button: the ink on it is the foreground, 5 to 1
      primary: "#ee8aa0",
      secondary: "#6bb1ad",
      chart: ["#ee8aa0", "#6bb1ad", "#a7bcbd", "#e5a9a9", "#edecdb"],
      // what is chosen, a link, a number, the focus ring and a warning are text or lines on the light ground: darker, 4.5 to 1
      selected: "#2a6f6b",
      link: "#a03a55",
      value: "#a03a55",
      ring: "#2a6f6b",
      destructive: "#a63a50",
      // the colour of a right answer (a test's right option); a green that reads on both grounds
      success: "#6fbf86",
    },
    {
      primary: "#e6748e",
      secondary: "#6bb1ad",
      chart: ["#e6748e", "#6bb1ad", "#a7bcbd", "#e5a9a9", "#edecdb"],
      destructive: "#c9566a",
      // the colour of a right answer (a test's right option); a green that reads on both grounds
      success: "#6fbf86",
      selected: "#6bb1ad",
    },
  ),
};

export const PALETTE_NAMES: Record<string, string> = {
  T_GP: "Green peach",
};

const fromNode = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.VITE_KIT_PALETTE;
const fromVite = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_KIT_PALETTE;
export const PALETTE = PALETTES[fromNode || fromVite || ""] ? fromNode || fromVite || "T_GP" : "T_GP";

export const colours = PALETTES[PALETTE];
