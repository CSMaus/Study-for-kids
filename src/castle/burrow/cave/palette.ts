/** the colours of the cave behind the mine: dark warm rock, the stones of the path, the old timber, the lava from its red rim to its yellow heart, the air, and the daylight at the way out */
export const ROCK = { lit: 0x6a5560, dark: 0x3a2d3a } as const;
export const PATH = { lit: 0x9c8578, dark: 0x7a655f } as const;
export const WOOD = { lit: 0x8a5a34, dark: 0x6e4526 } as const;
export const LAVA = { rim: 0xc42a0a, body: 0xff7a1e, heart: 0xffe08a } as const;
export const AIR = 0x2a1520;
export const OUTSIDE = { day: 0xdff1ff, night: 0x33438a } as const;
/** the light on the hero: from above, and from the lava under it */
export const LIGHT = { above: 0xffd2b0, below: 0xff7a3a } as const;
