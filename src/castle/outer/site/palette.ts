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

/** the lantern's bulb: the colour of the glass and the colour it shines with; and the glow round it by night */
export const BULB = { body: 0xffe9a0, shine: 0xffb347, halo: 0xffcf70 } as const;
