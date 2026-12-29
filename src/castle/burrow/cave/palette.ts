/** the colours of the cave behind the mine: dark warm rock, the stones of the path, the old timber, the lava from its red rim to its yellow heart, the air, and the daylight at the way out */
export const ROCK = { lit: 0x6a5560, dark: 0x3a2d3a } as const;
export const PATH = { lit: 0x9c8578, dark: 0x7a655f } as const;
export const WOOD = { lit: 0x8a5a34, dark: 0x6e4526 } as const;
export const LAVA = { rim: 0xc42a0a, body: 0xff7a1e, heart: 0xffe08a } as const;
/** the rune gate: its cut stone, the figures burning on it (as a page writes colours: they are painted on a sheet), its lamps, and the crystals behind it */
export const GATE = { lit: 0x86748a, dark: 0x5b4a66 } as const;
export const RUNE = { hollow: "#2a1b2c", stone: "#4b3a52", cut: "#24141f", rim: "#d8480f", body: "#ff8a2a", heart: "#ffe9a8", lampOff: 0x3b2c44, lampOn: 0xffd76a } as const;
export const CRYSTAL = { warm: { deep: 0xd9581f, top: 0xffe39a }, cool: { deep: 0x7a3fc0, top: 0xf2b6ff } } as const;
export const AIR = 0x2a1520;
export const OUTSIDE = { day: 0xdff1ff, night: 0x33438a } as const;
/** what is seen through the way out: the sky from its height to the horizon, the far mountains, the wood before them, the stone of the yard */
export const VIEW = {
  zenith: { day: 0x6fb4ee, night: 0x141c4a },
  low: { day: 0xdff1ff, night: 0x33438a },
  far: { day: 0xa9bfd6, night: 0x26326c },
  near: { day: 0x5f9a7c, night: 0x182650 },
  ground: { day: 0xcfd3dc, night: 0x3a4478 },
} as const;
/** the light on the hero: from above, and from the lava under it */
export const LIGHT = { above: 0xffd2b0, below: 0xff7a3a } as const;
