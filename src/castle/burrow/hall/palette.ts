/**
 * the colours of the hall of the burrow (.local/labyrinth/v2/pieces/03-hall.md): dark living earth woven with roots, veins of crystal, a turquoise little river that is the main light of
 * the hall, a warm beam out of a slit of the vault, the amber root one goes up by
 */
import { lookMode } from "@/look/mode";

/** the earth of the walls and the vault, from its deepest tone to its crumbs; the trodden earth of the banks is a tone lighter */
export const EARTH = { deep: 0x17131a, dark: 0x1f1a21, body: 0x29222a, light: 0x342b32, crumb: 0x453a3e, crack: 0x0e0b10 } as const;
/** the vault is the darkest of all */
export const VAULT = { deep: 0x100d13, dark: 0x16121a, body: 0x1d1820, light: 0x262027, crumb: 0x322a30, crack: 0x09070b } as const;
export const TRODDEN = { deep: 0x4a372b, dark: 0x5e4737, body: 0x765a43, light: 0x8c6f52, crumb: 0xa98a66, crack: 0x2e2019 } as const;
/** the wet earth of the banks' sides, over the water */
export const WET = { deep: 0x1f1a1a, dark: 0x2b2522, body: 0x39302a, light: 0x4a4034, crumb: 0x5c5444, crack: 0x141010 } as const;
export const EARTH_SPECULAR = 0x1a140f;
/** the bed of the river, never seen through the water */
export const BED = 0x0c2a33;

/** a root: the shade of its upper side, its body, the ridge the water lights from below, the mark of a ring across it, the dark round it */
/** (one warm tone, darker than the amber of the root one goes up by) */
export const ROOTS = { shade: 0x3a281e, body: 0x533a29, ridge: 0x664a33, glint: 0x664a33, ring: 0x3a281e, rim: 0x0e0b0d } as const;
/** the bark of the big roots (the ribs of the vault, the platform, the stair) */
export const BARK = { body: 0x5e4230, furrow: 0x2e2018, ridge: 0x7a5c40, bloom: 0x665d54, worn: 0x96784f, ring: 0x1f1510 } as const;
/** the wood that is a shape and has no sheet (wood.ts, tubes.ts): the clean warm brown of a root, the lighter worn wood of a deck's boards, a round pebble of a bank */
export const WOOD = { bark: 0xffb890, root: 0x86502c, deck: lookMode() === "new" ? 0xdba568 : 0xa07a4e, pebble: 0x8d8478 };
/** the bark of the new look has its own colour in its sheet: nothing is laid over it */
export const WHITE_WOOD = 0xffffff;
/** stones in the earth and pebbles on the banks */
export const STONE = { dark: 0x4c4a48, body: 0x77736c, light: 0xa39e92 } as const;
/** the stones of the walls by their rock (stones.ts), each from its dark to its body: the brown of the earth they lie in, the blue-grey slate, and the rare pale one */
export const STONE_KINDS = [
  { dark: 0x57422f, body: 0xa5845f },
  { dark: 0x425164, body: 0x8499b0 },
  { dark: 0x6a665f, body: 0xb3ad9e },
] as const;
/** the green bloom of the walls by the water, and the moss of the banks */
export const MOSS = lookMode() === "new" ? { deep: 0x2f6b35, body: 0x4c9a45, light: 0x76c054, tip: 0xb0e272 } : { deep: 0x23401f, body: 0x3d6b33, light: 0x64993f, tip: 0x9cc75a };
/** a vein of crystal: its rim, its body, its facets, its core */
/** (the turquoise of the water, never white: a vein is no brighter than the river) */
export const CRYSTAL = { rim: 0x0c3640, body: 0x12707c, facet: 0x1b9aa0, core: 0x37c4c0 } as const;
/** the light a vein gives back: the tone of the middle of the water */
export const CRYSTAL_GLOW = 0x1bb6bd;
/** a crystal of a druse: dark, faceted, with one face that shines */
export const DRUSE = { body: 0x0d2a33, edge: 0x2a6f78, lit: 0x3fd0c8 } as const;

/** a board of the bridge: light honey wood, its grain, its darker worn ends, a knot, the dark inside a cut */
export const BOARD = { light: 0xe8cf9c, body: 0xd4b278, grain: 0x99703a, end: 0x8a6230, knot: 0x4a2e16, cut: 0x2a1a0c, side: 0x9c7436 } as const;
/** the poles of the bridge and the post by the first notch: old wood, paler than the water is bright; the dark ties between two notches; the planed face of the post and the cut of its 7; the light of a free notch (the water's, weaker) */
export const POLE = { cut: 0x1c120c, worn: 0xb89766, tie: 0x2b1d14, face: 0xdcc394, faceEdge: 0xa88c5e } as const;
export const NOTCH_GLOW = 0x148f96;
/** the riddle of the bridge: the ginger a board too long flashes with over the far bank, the ember of what is burnt into the rail, the dust a board put down raises */
export const BRIDGE = { over: 0xff6a1a, ember: 0xff7a22, dust: 0xcdb48a } as const;
/** the railing of the built bridge: the root of its posts (the upper part and the darker foot), the two greens of its plaited vines, its carved knob */
export const RAILING = { root: 0x7a5634, rootDark: 0x553a22, vine: 0x5f7a34, vineDark: 0x3f5a26, knob: 0xa87840 } as const;
/** the mushroom lantern: its stem, its cap from the rim to the top, the light under the cap; the little mushrooms of the walls */
export const MUSHROOM = { stem: 0xe8d9b8, stemShade: 0xb59f7c, rim: 0xffc24a, cap: 0xf59a1e, top: 0xd9690f, light: 0xffb640, small: 0x2fc9c0 } as const;
/** the dark of the way under the arch */
/** the way under the arch: its dark, the floor that goes into it, what is dimly seen deeper in, the cold light far in the way */
export const ARCH_DARK = 0x050408;
export const ARCH_DEEP = { floor: 0x1c1612, wall: 0x0c0d16, light: 0x3a5e8c } as const;
/** the chest on the ledge: its wood, its gold bands, its lock, the glint of the lock, its own dim warm light */
export const CHEST = { wood: 0x7a4c28, woodDark: 0x5a3519, band: 0xd9a938, bandLight: 0xf3cf6a, lock: 0xffe08a, glint: 0xfff4c8, warm: 0xffb85a } as const;

/** the water: at the banks, in the middle, its brightest, the threads of its current; its foam; the bed seen through it where it is shallow, and a pebble of the bed */
export const WATER = { edge: 0x06303f, bank: 0x0a6a80, middle: 0x1bb6bd, bright: 0x6fe9de, thread: 0xc9fff6, foam: 0xe4fff8, bed: 0x1d5560, pebble: 0x9fd2c4 } as const;
/** the light of the water on the walls and the vault: the even glow near it, and the net of glints, turquoise as the water is */
/** (in the new look the hall is a warm place of clay and honey: the water lights only what is by it) */
const WARM = lookMode() === "new";
/** the light the river throws on what is near it */
export const RIVER_LIGHT = WARM ? 0x2a7f86 : WATER.bright;
export const GLINT = WARM ? { glow: 0x0d3f48, net: 0x1f8f92 } : { glow: 0x145f68, net: 0x2fc9c0 };

/** the beam out of the slit: gold by day, silver by night; and the sky in the slit */
export const BEAM = { day: 0xffcf7a, night: 0xb9c8ff, skyDay: 0xfff4d0, skyNight: 0xcfdcff } as const;

/** the light of the hall that has no body: from above the dim warmth of the earth, from below the water; the even light; the lamp of the beam and of the root */
export const LIGHT = WARM
  ? { above: 0xd0946a, below: 0x74564e, even: 0xb9886a, beamDay: 0xffc86a, beamNight: 0xaebcff }
  : { above: 0x6e5644, below: 0x34d6d0, even: 0x8a7a70, beamDay: 0xffc86a, beamNight: 0xaebcff };
/** the air of the hall: what is far from the eye goes into this dark blue (glow.ts, `AIR`) */
export const AIR = 0x0a1524;
