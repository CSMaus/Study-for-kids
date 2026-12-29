import * as W from "@/world/palette";
import { SKY_STUB as S } from "../palette";

/**
 * the colours of what is seen out of the windows, as numbers, by day and by night: the sky and the hills of the stub the rooms had, the colours the world's own blocks have (the village, the
 * mountains), and the castle's walls seen from inside its court. a night colour is the day one gone dark, or a light that is lit (a window of a house, a lamp).
 */

export const SKY = { dayTop: S.dayTop, dayLow: S.dayLow, nightTop: S.nightTop, nightLow: S.nightLow, starWhite: S.starWhite, starPale: S.starPale, sun: W.SUN_BODY, moon: W.MOON_BODY } as const;
export const CLOUD = { day: S.cloudDay, night: S.cloudNight } as const;
export const HILL = { day: S.hillDay, night: S.hillNight, farDay: S.farDay, farNight: S.farNight } as const;
export const MEADOW = { day: S.meadowDay, night: S.meadowNight } as const;
export const TREE = { day: S.treeDay, night: S.treeNight, pink: S.treePink, trunkDay: S.trunkDay, trunkNight: S.trunkNight } as const;
export const MOUNTAIN = { rock: W.STONE, rockNight: W.STONE_SEAM, snow: W.STONE_LIGHT, snowNight: W.MOON_SPOT } as const;
export const GROUND = { grass: W.GRASS, lawn: W.LAWN, path: W.PLANKS_LIGHT, pave: W.STONE_LIGHT, earth: W.EARTH } as const;
export const WATER = { day: W.ROOF_BLUE, night: W.SKY_NIGHT } as const;
export const WALL = { stone: W.STONE, seam: W.STONE_SEAM, light: W.STONE_LIGHT, planks: W.PLANKS, log: W.LOG, banner: W.ROOF_PINK } as const;
export const HOUSE = { planks: W.PLANKS, stone: W.STONE, plaster: W.SIGN_BOARD, roofPink: W.ROOF_PINK, roofBlue: W.ROOF_BLUE, door: W.DOOR, log: W.LOG, leaves: W.LEAVES, brick: W.EARTH_LIGHT, lit: W.LAMP_LIGHT } as const;
export const GLASSHOUSE = { day: S.meadowDay, frame: W.STONE_LIGHT, lit: W.LAMP_LIGHT } as const;
/** the same places in the new look: the colours its models and its masonry have out of doors in the light of the day; what they are by night is counted from them (softScenes.ts) */
export const SOFT = {
  lawn: 0x7ccb3f,
  lawnDark: 0x66b634,
  lawnFar: 0x86c866,
  sand: 0xf0dca6,
  path: 0xe8d3a0,
  water: 0x4d9fe4,
  waterLight: 0x7cc0f2,
  brick: 0xe2d5bd,
  stone: 0xa9b0c0,
  belt: 0xcfc4b2,
  sill: 0xf08aa8,
  gold: 0xf2c14a,
  pane: 0xa9dcf5,
  lit: 0xffd98a,
  wood: 0xb9803f,
  bark: 0x8a5a33,
  leaf: 0x3f9a38,
  leafLight: 0x68ba42,
  blossom: 0xe88fb4,
  blossomLight: 0xf7b9d2,
  wall: 0xf6e6c8,
  roofPink: 0xe26e84,
  roofBlue: 0x4f7fd0,
  castleBlue: 0x3c74b8,
  castleTeal: 0x22a084,
  castleNavy: 0x3b4a9a,
  castlePurple: 0x7a5aa8,
  tile: 0xc9694a,
  banner: 0xc8233a,
  rock: 0x7f8296,
  rockWarm: 0xa79a8c,
  rockHigh: 0x8f9dc4,
  snow: 0xf2f6ff,
  cloud: 0xffffff,
  cloudUnder: 0xcfdcef,
  night: 0x10163c,
  star: 0xf4f4ff,
} as const;
export const IVY ={ day: W.LEAVES_DARK, night: S.trunkNight } as const;
