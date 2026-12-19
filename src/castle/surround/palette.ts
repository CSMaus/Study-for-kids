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
export const IVY = { day: W.LEAVES_DARK, night: S.trunkNight } as const;
