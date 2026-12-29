import { c } from "../../palette";

/**
 * the colours of the place the castle will stand on: the pictures on the sign, the rope, the benches' bolts, the flowers of the wood and the lantern's glow.
 * the stones, the logs, the leaves, the planks and the tiles are the world's own (its materials), so the little wood is of the same kinds as the village's.
 */

/** the board of the sign, the pixels of the castle drawn on it, and the little stone it stands on */
export const BOARD = 0xf0e2c4;
export const SIGN_PIXEL = { stone: c(120, 116, 140), roof: c(62, 110, 160), flag: 0xd9435a, window: 0xf3c64a, gate: 0x3a3344, ground: c(110, 168, 90) } as const;

/** the rope that is strung between the pegs */
export const ROPE = c(222, 204, 160);

/** the flowers scattered in the wood and round the castle (the prototype's bloom: a stem and a head, pink, white or gold in turn) */
export const BLOOM = { stem: 0x4f9a3f, heads: [0xff9cc2, 0xffffff, 0xf3c64a] } as const;

/** the blades of grass in front of the bridge: the lowest colour of a blade and how much each channel may rise (the prototype's) */
export const BLADE = { low: [0.42, 0.74, 0.34], rise: [0.14, 0.14, 0.1] } as const;

/**
 * the old stump by the river (stump.ts). its bark is the wood's log a step darker, in three tones (the furrow, the bark, the ridge) with a grey bloom; the cut is light wood with darker
 * rings; its moss is the crowns' green a tone darker. the mushrooms by its root, the earth of the molehills and of the trodden way, the grey board grown into its side with the worn
 * picture of a watering can, and the thick grass at its slit. its light is the sandbox's amber (world/palette.ts, BLOCK_AMBER...), so no colour of light is named here
 */
export const STUMP = {
  // the bark is the log of the wood's trees a step lighter and warmer (world/palette.ts, LOG...), so the stump stands out of the wood: its furrows, its body, the light marks of its
  // ridges, the grey bloom that lies on it in patches
  furrow: 0x4a2e1a,
  bark: 0x8c633a,
  ridge: 0xab8553,
  bloom: 0xa09a90,
  // the dark of the slit's walls and of its top
  hollow: 0x140c07,
  wood: 0xd6b888,
  ring: 0xa98556,
  heart: 0x7d5a36,
  moss: 0x3a7f3a,
  mossLight: 0x58a046,
  rootlet: 0x2a1c13,
  rootletLight: 0x3d2a1c,
  cap: 0xd9522b,
  capDark: 0xb03a20,
  spot: 0xfff1d6,
  stalk: 0xf0e4cb,
  earth: 0x4b3727,
  earthLight: 0x654a33,
  // the board: light old wood, its darker frame, the dark of the carved can and the thin light edge of the carving
  plank: 0xd9cfb4,
  plankDark: 0x9c8f76,
  ink: 0x35261b,
  inkFaint: 0x7a7772,
  inkEdge: 0xf6eed8,
  blade: 0x4f9a3f,
  bladeLight: 0x6cb553,
} as const;

/**
 * the wattle fence of the world's edge (fence.ts): old dark wood, darker than the bark of the stump, with the light cuts of the stakes' tops and moss at their feet; the hazel rods woven
 * between the stakes, lighter and warmer; the ivy; the stones of the arch over the river, the castle walls' grey with moss; its roots; the jar with the firefly and the bird's house
 */
export const FENCE = {
  stake: 0x5a3f28,
  stakeDark: 0x3d2a1a,
  stakeLight: 0x73543a,
  cut: 0xcfae7c,
  cutRing: 0xa98556,
  moss: 0x3a7f3a,
  mossLight: 0x58a046,
  rod: 0x8a623c,
  rodLight: 0xb08a58,
  rodDark: 0x5c3f26,
  ivy: 0x2f7a36,
  ivyLight: 0x58a94a,
  ivyDark: 0x1f5a2b,
  ivyBloom: 0xfff1d6,
  // the tones a stake or a post is tinted by (its painted wood is multiplied by one of them)
  tones: [0xffffff, 0xe6dccf, 0xd2c4b4, 0xf2e2c8],
  cap: 0x4a3423,
  knob: 0x6b4d33,
  stone: 0xb4b6be,
  stoneDark: 0x8d8f9a,
  stoneLight: 0xd6d8df,
  stoneMoss: 0x58a046,
  root: 0x2a1c13,
  rootLight: 0x4a3323,
  glass: 0xe9f3d8,
  lid: 0x3d2a1a,
  firefly: 0xffd978,
  glow: 0x8f6a30,
  core: 0xfff0c0,
  water: 0x7fd8ff,
  house: 0xe8c48c,
  houseDark: 0x35261b,
  roofs: [0xd9435a, 0x3e6ea0, 0xf3c64a],
} as const;

/** a spark over a bowl of fire of the dragons */
export const FIRE_SPARK = 0xffc247;
/** the mine of the dragons: its timbers, its iron, the dark of the shaft, and the stone that glows (its colour and its light) */
export const DRAGON_MINE = { wood: 0x8a5a34, woodDark: 0x6e4526, iron: 0x5d6478, wheel: 0x2c2a33, dark: 0x140d16, ember: 0xff9a3c, light: 0xff6a1a, rock: 0x4a3a46, rim: 0xc42a0a, body: 0xff7a1e, heart: 0xffe08a, air: 0x2a1520 } as const;
/** the hot springs of the dragons: the light in the warm water */
export const DRAGON_SPRING = 0x1a6a70;
/** the honey stones the ways of the dragons' mountain and the road to it are paved with */
export const DRAGON_PAVING = [0xe9b070, 0xf3c486, 0xdfa364] as const;
/** the lantern's bulb: the colour of the glass and the colour it shines with; and the glow round it by night */
export const BULB = { body: 0xffe9a0, shine: 0xffb347, halo: 0xffcf70 } as const;
