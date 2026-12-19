/**
 * the colours of the dragon, as the prototype wrote them (docs/story-pack-k2-cas/prototypes/castle-inner.html, "дракон"): the back dark red, the sides red, the
 * belly sandy in bands, the horns dark with amber tips, the wing's skin from dark to orange. a pair is the two shades of a chequer of blocks.
 */

export const BACK: readonly [number, number] = [0x5e0c18, 0x4a0812];
export const SIDE: readonly [number, number] = [0xc21d2b, 0xa61523];
export const BELLY: readonly [number, number] = [0xf1d19a, 0xddb87e];
export const BONE: readonly [number, number, number] = [0x2c1a22, 0x6b4a3c, 0xcf9a62];
export const DARK_EYE = 0x160a0e;
export const TOOTH = 0xe6dcc2;
/** the line of sandy blocks along the belly every eighth step, and the tip of a spike of the crest */
export const BELLY_LINE = 0xc49c64;
export const SPIKE_TIP = 0x8a1a26;
/** the skin of a wing from the bone to the edge */
export const MEMBRANE: readonly [number, number, number, number] = [0x6a0d1a, 0x8c1622, 0xb02a28, 0xcc4530];

/** the body shines faintly red by night, tinted by the colour of each block */
export const BODY_EMISSIVE = 0xff1c10;
/** the glowing blocks: eyes, embers (horn tips, the tip of the tail), claws, scales: the colour, what it shines with, and how strongly by day */
export const GLOW_PARTS: readonly (readonly [number, number, number])[] = [
  [0xffc23a, 0xffa200, 0.95],
  [0xff8a3c, 0xff5a12, 0.75],
  [0xffb060, 0xff7a1e, 0.6],
  [0xff9a4a, 0xff6a18, 0.65],
];

/** the glow around the eyes, the horn tips and the tail's tip: three stops of a radial gradient, red, green, blue and opacity from the middle outward */
export const HALO_STOPS: readonly (readonly [number, number, number, number, number])[] = [
  [0, 255, 190, 90, 1],
  [0.35, 255, 120, 40, 0.45],
  [1, 255, 90, 20, 0],
];
/** the shade of the edge of a block (the right and the lower edge are darker by this much) */
export const EDGE_SHADE: readonly [number, number, number] = [40, 0, 10];

/** the stand of the dragon's page in the world: the tower, the plate on it, the ring of the landing */
export const STAND = { stone: 0xa89a8c, plate: 0xc8bca8, mark: 0xffd24a };

export const SMOKE = 0xffffff;
export const LID = BACK[1];
export const FIRE_LIGHT = 0xff8a30;
export const FIRE_WHITE = 0xffffff;
/** the flame from the mouth: the colour of a block at the quarters of its life, light yellow to a dark ash */
export const FIRE_RAMP: readonly (readonly [number, number, number])[] = [
  [1, 0.97, 0.62],
  [1, 0.78, 0.2],
  [1, 0.45, 0.08],
  [0.82, 0.16, 0.05],
  [0.28, 0.2, 0.2],
];
