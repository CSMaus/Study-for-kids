import * as P from "../palette";
import type { MaterialSpec } from "../types";
import { TX } from "./textures";
import { TX16 } from "./textures16";

/**
 * the materials of the kit, from the prototype's list before its first room. a material has a name; the same name is the same
 * material for every room, drawn and held once (library.ts). a room's own materials are made the same way, in its own folder.
 */

const phong = (id: string, o: Omit<MaterialSpec, "id" | "kind">): MaterialSpec => ({ id, kind: "phong", ...o });
/** a material that shines by itself and shines more in the evening */
const glow = (id: string, color: number, shine: number, strength: number): MaterialSpec => ({ id, kind: "glow", color, shine, strength, shininess: 90 });
const basic = (id: string, color: number): MaterialSpec => ({ id, kind: "basic", color });

export const M = {
  gold: phong("kit.gold", { texture: TX.gold, shininess: 90, specular: P.GOLD_SPECULAR }),
  goldPlain: phong("kit.goldPlain", { color: P.GOLD_PLAIN, shininess: 90, specular: P.GOLD_SPECULAR }),
  velvet: phong("kit.velvet", { texture: TX.velvet, shininess: 6 }),
  cushion: phong("kit.cushion", { texture: TX.cushion, shininess: 10 }),
  wood: phong("kit.wood", { texture: TX.wood, shininess: 26, specular: P.SPECULAR_WOOD }),
  carved: phong("kit.carved", { texture: TX.carved, shininess: 36, specular: P.SPECULAR_CARVED }),
  flute: phong("kit.flute", { texture: TX.flute, shininess: 50, specular: P.SPECULAR_FLUTE }),
  stone: phong("kit.stone", { texture: TX.stone, shininess: 40, specular: P.SPECULAR_STONE }),
  iron: phong("kit.iron", { texture: TX.iron, shininess: 90, specular: P.SPECULAR_IRON }),
  ceramic: phong("kit.ceramic", { texture: TX.ceramic, shininess: 110, specular: P.WHITE }),
  ivoryPlain: phong("kit.ivoryPlain", { color: P.IVORY_PLAIN, shininess: 18, specular: P.IVORY_SPECULAR }),
  ivory: phong("kit.ivory", { texture: TX.ivory, shininess: 18, specular: P.IVORY_SPECULAR }),
  ivoryFlute: phong("kit.ivoryFlute", { texture: TX.ivoryFlute, shininess: 18, specular: P.IVORY_SPECULAR }),
  door: phong("kit.door", { texture: TX.door, shininess: 36, specular: P.SPECULAR_CARVED }),
  gem: phong("kit.gem", { color: P.GEM, shininess: 120, specular: P.WHITE }),
  gemRed: phong("kit.gemRed", { color: P.GEM_RED, shine: P.GEM_RED_GLOW, strength: 0.5, shininess: 120 }),
  dark: phong("kit.dark", { color: P.DARK, shininess: 60, specular: P.DARK_SPECULAR }),
  white: phong("kit.white", { color: P.WHITE }),
  leaf: phong("kit.leaf", { color: P.LEAF, shininess: 20 }),
  pink: phong("kit.pink", { color: P.PINK, shininess: 20 }),
  plank: phong("kit.plank", { texture: TX.wood, shininess: 20, color: P.PLANK_TINT }),
  redDark: phong("kit.redDark", { color: P.RED_DARK }),
  ribbon: phong("kit.ribbon", { color: P.RIBBON, shininess: 10 }),
  floorA: phong("kit.floorA", { texture: TX.marbleA, shininess: 80, specular: P.SPECULAR_MARBLE }),
  floorB: phong("kit.floorB", { texture: TX.marbleB, shininess: 80, specular: P.SPECULAR_MARBLE }),
  wall16: phong("kit.wall16", { texture: TX16.wall, shininess: 2, specular: P.SPECULAR_DIM }),
  base16: phong("kit.base16", { texture: TX16.base, shininess: 4, specular: P.SPECULAR_DIM }),
  trim16: phong("kit.trim16", { texture: TX16.trim, shininess: 8, specular: P.TRIM_SPECULAR }),
  glass: glow("kit.glass", P.GLASS_BODY, P.GLASS_SHINE, 0.35),
  chestGlow: glow("kit.chestGlow", P.CHEST_GLOW_BODY, P.CHEST_GLOW_SHINE, 0.6),
  pinkGlow: glow("kit.pinkGlow", P.PINK_GLOW_BODY, P.PINK_GLOW_SHINE, 0.5),
  crystal: glow("kit.crystal", P.CRYSTAL_BODY, P.CRYSTAL_SHINE, 0.6),
  fire: basic("kit.fire", P.FIRE_EDGE),
  fire2: basic("kit.fire2", P.FIRE_MIDDLE),
  fire3: basic("kit.fire3", P.FIRE_HEART),
  candle: basic("kit.candle", P.CANDLE),
} as const;
