import { TEXTURE as T } from "../palette";
import type { Texel, TextureSpec } from "../types";
import { ch, mix, type Rgb } from "./color";

/**
 * the painted textures of the kit, from the prototype (castle-inner.html, "текстуры с рельефом"): colour and relief together.
 * each has a name, and a name is painted once. a room that needs a texture of its own paints it from a spec of its own.
 */

const HALF_TURN = Math.PI;
const SLIGHT = 0.5;

/** a texel from a colour as three channels, the relief and the opacity */
export const texel = (c: Rgb, relief: number, opacity?: number): Texel => (opacity === undefined ? [c[0], c[1], c[2], relief] : [c[0], c[1], c[2], relief, opacity]);

function brick(id: string, c: { base: number; seam: number; high: number }): TextureSpec {
  const base = ch(c.base);
  const lo = ch(c.seam);
  const hi = ch(c.high);
  return {
    id,
    width: 16,
    height: 16,
    strength: 1.2,
    noise: 8,
    texel: (x, y) => {
      const row = Math.floor(y / 5);
      const off = row % 2 ? 4 : 0;
      const seam = y % 5 === 4 || (x + off) % 8 === 7;
      return texel(seam ? lo : y % 5 === 0 ? hi : base, seam ? 0 : 1);
    },
  };
}

/** a carpet with a border of gold on a dark band and a diamond in the middle, as the prototype's carpetTex */
export function carpetTexture(id: string, c: { field: number; field2: number; dark: number; gold: number; pink: number }): TextureSpec {
  const F = ch(c.field);
  const F2 = ch(c.field2);
  const D = ch(c.dark);
  const G = ch(c.gold);
  const P = ch(c.pink);
  return {
    id,
    width: 64,
    height: 64,
    strength: 1.6,
    noise: 7,
    texel: (x, y) => {
      const bx = Math.min(x, 63 - x);
      let col: Rgb;
      let h = 0.45;
      if (bx < 2) col = D;
      else if (bx < 8) {
        col = G;
        h = 1;
        if (Math.abs((y % 8) - 4) + Math.abs(bx - 4.5) < 2.6) {
          col = F;
          h = 0.4;
        }
        if (bx === 2 || bx === 7) {
          col = mix(G, D, 0.45);
          h = 0.7;
        }
      } else if (bx < 10) col = D;
      else {
        col = F;
        const dx = Math.abs(x - 31.5);
        const dy = Math.abs(y - 31.5);
        const d = dx + dy;
        if (d < 20.5) {
          col = F2;
          h = 0.6;
        }
        if (d > 18.5 && d < 20.5) {
          col = G;
          h = 1;
        }
        if (d > 10 && d < 12) {
          col = P;
          h = 0.8;
        }
        if (d < 8) {
          col = dx < 1.6 || dy < 1.6 ? G : mix(F2, P, 0.5);
          h = dx < 1.6 || dy < 1.6 ? 1 : 0.7;
        }
        const d2 = Math.abs(dx - 16) + Math.min(y, 63 - y);
        if (d2 < 5.5) {
          col = d2 > 3.5 ? G : F2;
          h = d2 > 3.5 ? 1 : 0.6;
        }
        if (d > 23 && x % 8 === 3 && y % 8 === 3) {
          col = mix(F, P, 0.45);
          h = 0.7;
        }
      }
      return texel(col, h);
    },
  };
}

const marble = (id: string, c: { body: number; vein: number; edge: number; corner: number }, vein: (x: number, y: number) => number): TextureSpec => {
  const body = ch(c.body);
  const veinColour = ch(c.vein);
  const edgeColour = ch(c.edge);
  const corner = ch(c.corner);
  return {
    id,
    width: 32,
    height: 32,
    strength: 1.4,
    noise: 4,
    texel: (x, y) => {
      const e = Math.min(x, y, 31 - x, 31 - y);
      let col = body;
      if (vein(x, y) < 0.07) col = veinColour;
      if (e < 1) col = edgeColour;
      const k = Math.min(x, 31 - x) + Math.min(y, 31 - y);
      if (k < 3) col = corner;
      return texel(col, e < 1 ? 0 : e < 2 ? 0.6 : 1);
    },
  };
};

const goldLow = ch(T.gold.low);
const goldHigh = ch(T.gold.high);
const goldGroove = ch(T.gold.groove);
const goldSpark = ch(T.gold.spark);
const goldBead = ch(T.gold.bead);
const velvetLow = ch(T.velvet.low);
const velvetHigh = ch(T.velvet.high);
const cushionLow = ch(T.cushion.low);
const cushionHigh = ch(T.cushion.high);
const cushionButton = ch(T.cushion.button);
const woodLow = ch(T.wood.low);
const woodHigh = ch(T.wood.high);
const carvedLow = ch(T.carved.low);
const carvedHigh = ch(T.carved.high);
const carvedGroove = ch(T.carved.groove);
const carvedRaised = ch(T.carved.raised);
const carvedSunk = ch(T.carved.sunk);
const carvedBoss = ch(T.carved.boss);
const doorLow = ch(T.door.low);
const doorHigh = ch(T.door.high);
const doorRim = ch(T.door.rim);
const doorFrame = ch(T.door.frame);
const doorGroove = ch(T.door.groove);
const doorPanel = ch(T.door.panel);
const doorKnob = ch(T.door.knob);
const doorCross = ch(T.door.cross);
const ivory = ch(T.ivory);
const fluteLow = ch(T.flute.low);
const fluteHigh = ch(T.flute.high);
const stoneBody = ch(T.stone.body);
const stoneSeam = ch(T.stone.seam);
const trimBody = ch(T.trim.body);
const trimSeam = ch(T.trim.seam);
const trimGold = ch(T.trim.gold);
const ironPlate = ch(T.iron.plate);
const ironSeam = ch(T.iron.seam);
const ironRivet = ch(T.iron.rivet);
const ceramicBody = ch(T.ceramic.body);
const ceramicBlue = ch(T.ceramic.blue);
const ceramicLight = ch(T.ceramic.light);

/** the studs of a panelled door and of a cabinet are cut on the same grid: a dot at three places of a pattern */
const FLUTE_DOTS: readonly (readonly [number, number])[] = [
  [3.2, 16],
  [4.4, 20],
  [3.2, 24],
];

export const TX = {
  wall: brick("kit.wall", T.wall),
  base: brick("kit.base", T.base),
  marbleA: marble("kit.marbleA", T.marbleA, (x, y) => Math.abs(Math.sin(x * 0.33 + Math.sin(y * 0.19) * 3.1 + 1))),
  marbleB: marble("kit.marbleB", T.marbleB, (x, y) => Math.abs(Math.sin(y * 0.31 + Math.sin(x * 0.23) * 2.7 + 4))),
  gold: {
    id: "kit.gold",
    width: 32,
    height: 32,
    strength: 1.1,
    noise: 3,
    texel: (x, y) => {
      const e = Math.min(y, 31 - y);
      let c = mix(goldLow, goldHigh, SLIGHT + SLIGHT * Math.sin((y / 32) * HALF_TURN * 2));
      let h = 0.8;
      const dx = Math.abs((x % 16) - 7.5);
      const dy = Math.abs(y - 15.5);
      if (e === 2) {
        c = goldGroove;
        h = 0.3;
      }
      if (dx + dy * 1.6 < 3) {
        c = goldSpark;
        h = 1;
      }
      if (dy < 0.6 && dx > 4 && dx < 7) {
        c = goldBead;
        h = 0.4;
      }
      return texel(c, h);
    },
  } satisfies TextureSpec,
  velvet: {
    id: "kit.velvet",
    width: 32,
    height: 32,
    strength: 1.3,
    noise: 4,
    texel: (x, y) => {
      const u = (x + y) % 32;
      const v = (x - y + 64) % 32;
      const p = Math.sin((HALF_TURN * u) / 32) * Math.sin((HALF_TURN * v) / 32);
      return texel(mix(velvetLow, velvetHigh, p), p);
    },
  } satisfies TextureSpec,
  cushion: {
    id: "kit.cushion",
    width: 32,
    height: 32,
    strength: 1.3,
    noise: 3,
    texel: (x, y) => {
      const p = Math.sin((HALF_TURN * x) / 32) * Math.sin((HALF_TURN * y) / 32);
      const d = Math.abs(x - 15.5) + Math.abs(y - 15.5);
      return texel(d < 1.6 ? cushionButton : mix(cushionLow, cushionHigh, p), d < 1.6 ? 0.6 : p);
    },
  } satisfies TextureSpec,
  wood: {
    id: "kit.wood",
    width: 32,
    height: 32,
    strength: 1.2,
    noise: 8,
    texel: (x, y) => {
      const g = SLIGHT + SLIGHT * Math.sin(y * 1.1 + Math.sin(x * 0.2) * 1.6);
      return texel(mix(woodLow, woodHigh, g), g * SLIGHT + 0.3);
    },
  } satisfies TextureSpec,
  carved: {
    id: "kit.carved",
    width: 32,
    height: 32,
    strength: 1.6,
    noise: 5,
    texel: (x, y) => {
      const g = SLIGHT + SLIGHT * Math.sin(x * 1.1 + Math.sin(y * 0.2) * 1.4);
      let c = mix(carvedLow, carvedHigh, g);
      let h = 0.7;
      const e = Math.min(x, y, 31 - x, 31 - y);
      const dx = Math.abs(x - 15.5);
      const ay = 7 + dx * dx * 0.11;
      if (e === 2) {
        c = carvedGroove;
        h = 0.25;
      }
      if (dx < 10.5 && y > 4 && y < 28) {
        if (Math.abs(y - ay) < 0.8 && y <= 20) {
          c = carvedRaised;
          h = 1;
        }
        if (dx > 9.2 && y > 20) {
          c = carvedRaised;
          h = 1;
        }
        if (y > ay + 1 && dx < 9.2) {
          h = SLIGHT;
          c = mix(c, carvedSunk, SLIGHT);
        }
      }
      if (dx < 0.7 && y > 11 && y < 27) {
        c = carvedRaised;
        h = 0.9;
      }
      if (Math.abs(dx - 1) + Math.abs(y - 6) < 1.3) {
        c = carvedBoss;
        h = 1;
      }
      return texel(c, h);
    },
  } satisfies TextureSpec,
  door: {
    id: "kit.door",
    width: 32,
    height: 32,
    strength: 2.4,
    noise: 6,
    texel: (x, y) => {
      const g = SLIGHT + SLIGHT * Math.sin(y * 1.1 + Math.sin(x * 0.2) * 1.6);
      let c = mix(doorLow, doorHigh, g);
      let h = 0.7;
      const dx = Math.abs(x - 15.5);
      const dy = Math.abs(y - 15.5);
      const d = dx + dy;
      const e = Math.min(x, y, 31 - x, 31 - y);
      if (e < 2) {
        c = doorRim;
        h = 0.2;
      } else if (e < 4) {
        c = doorFrame;
        h = 1;
      }
      if (d > 9 && d < 11.5) {
        c = doorGroove;
        h = 0.15;
      } else if (d <= 9) {
        h = 0.95;
        c = mix(c, doorPanel, SLIGHT);
      }
      if (d < 3.5) {
        c = doorKnob;
        h = 1;
      }
      if (Math.abs(dx - dy) < 1 && d < 9 && d > 4) {
        c = doorCross;
        h = 0.3;
      }
      return texel(c, h);
    },
  } satisfies TextureSpec,
  ivory: {
    id: "kit.ivory",
    width: 32,
    height: 32,
    strength: 0.95,
    noise: 2,
    texel: (x, y) => {
      const e = Math.min(x, y, 31 - x, 31 - y);
      const dx = Math.abs(x - 15.5);
      const ay = 6 + dx * dx * 0.13;
      let h = SLIGHT;
      if (e < 1) h = 0.15;
      else if (e < 3) h = 0.85;
      else if (e < 4) h = 0.3;
      if (dx < 9.5 && y > 4 && y < 28) {
        if (Math.abs(y - ay) < 1 && y <= 20) h = 1;
        if (dx > 8.4 && y > 18) h = 1;
        if (y > ay + 1.2 && dx < 8.4) h = 0.38;
      }
      if (dx < 0.8 && y > 12 && y < 27) h = 0.8;
      FLUTE_DOTS.forEach((q) => {
        if (Math.abs(dx - q[0]) + Math.abs(y - q[1]) * 0.8 < 1.7) h = 0.85;
      });
      if (Math.abs(dx) + Math.abs(y - 8.5) < 1.8) h = 1;
      return texel(ivory, h);
    },
  } satisfies TextureSpec,
  ivoryFlute: {
    id: "kit.ivoryFlute",
    width: 32,
    height: 32,
    strength: 0.7,
    noise: 2,
    texel: (x, y) => {
      let h = SLIGHT + SLIGHT * Math.cos((x / 32) * HALF_TURN * 4);
      const b = y % 32;
      if (b < 2 || b > 29) h = 1;
      else if (b < 4 || b > 27) h = 0.2;
      return texel(ivory, SLIGHT + (h - SLIGHT) * 0.6);
    },
  } satisfies TextureSpec,
  flute: {
    id: "kit.flute",
    width: 32,
    height: 32,
    strength: 2.6,
    noise: 3,
    texel: (x) => {
      const h = SLIGHT + SLIGHT * Math.cos((x / 32) * HALF_TURN * 8);
      return texel(mix(fluteLow, fluteHigh, h), h);
    },
  } satisfies TextureSpec,
  stone: {
    id: "kit.stone",
    width: 16,
    height: 16,
    strength: 1.2,
    noise: 5,
    texel: (x, y) => {
      const e = Math.min(x, y, 15 - x, 15 - y);
      return texel(e < 1 ? stoneSeam : stoneBody, e < 1 ? 0 : 1);
    },
  } satisfies TextureSpec,
  trim: {
    id: "kit.trim",
    width: 16,
    height: 16,
    strength: 1.6,
    noise: 3,
    texel: (x, y) => {
      const e = Math.min(y, 15 - y);
      let c = trimBody;
      let h = 1;
      if (e < 1) {
        c = trimSeam;
        h = 0.2;
      }
      if (y > 5 && y < 10 && (x + y) % 4 === 0) {
        c = trimGold;
        h = 0.6;
      }
      return texel(c, h);
    },
  } satisfies TextureSpec,
  iron: {
    id: "kit.iron",
    width: 16,
    height: 16,
    strength: 1.8,
    noise: 5,
    texel: (x, y) => {
      const seam = x % 8 === 0 || y % 8 === 0;
      let c = seam ? ironSeam : ironPlate;
      if (x % 8 === 2 && y % 8 === 2) c = ironRivet;
      return texel(c, seam ? 0 : 1);
    },
  } satisfies TextureSpec,
  ceramic: {
    id: "kit.ceramic",
    width: 16,
    height: 16,
    strength: 0.6,
    noise: 2,
    texel: (x, y) => {
      let c = ceramicBody;
      const d = Math.abs(x - 7.5) + Math.abs((y % 8) - 3.5);
      if (d < 2.5) c = ceramicBlue;
      else if (y % 8 === 7) c = ceramicBlue;
      else if (d > 3.5 && d < 4.5) c = ceramicLight;
      return texel(c, 1);
    },
  } satisfies TextureSpec,
  carpet: carpetTexture("kit.carpet", T.carpet),
  tapestry: carpetTexture("kit.tapestry", T.tapestry),
  banner: bannerTexture("kit.banner"),
} as const;

/** a banner: a red field with a gold border that narrows to a point, a crown, three jewels, a diamond; the cloth is cut out round its edge by its opacity */
function bannerTexture(id: string): TextureSpec {
  const low = ch(T.banner.low);
  const high = ch(T.banner.high);
  const trimLow = ch(T.banner.trimLow);
  const trimHigh = ch(T.banner.trimHigh);
  const line = ch(T.banner.line);
  const gold = ch(T.banner.gold);
  const pink = ch(T.banner.pink);
  const blue = ch(T.banner.blue);
  const crown: readonly (readonly [number, number])[] = [
    [-10, 0],
    [0, -6],
    [10, 0],
  ];
  const jewels: readonly (readonly [number, number])[] = [
    [-10, 38],
    [0, 32],
    [10, 38],
  ];
  const studs: readonly (readonly [number, number])[] = [
    [-14, 72],
    [14, 72],
    [0, 86],
    [-9, 84],
    [9, 84],
  ];
  return {
    id,
    width: 64,
    height: 128,
    strength: 3.2,
    noise: 5,
    clamp: true,
    texel: (x, y) => {
      const lim = 101 + Math.abs(x - 31.5) * 0.72;
      const a = x >= 3 && x <= 60 && y < lim ? 1 : 0;
      const fold = SLIGHT + SLIGHT * Math.sin((x / 64) * HALF_TURN * 5 + 0.6);
      let c: Rgb = mix(low, high, fold);
      const bx = Math.min(x - 3, 60 - x);
      const ed = lim - y;
      if (bx < 4 || y < 5 || ed < 4) c = mix(trimLow, trimHigh, fold);
      if (bx === 4 || y === 5 || (ed >= 4 && ed < 5)) c = line;
      const cx = x - 31.5;
      if (y >= 50 && y <= 56 && Math.abs(cx) < 12) c = gold;
      crown.forEach((p) => {
        const dx = Math.abs(cx - p[0]);
        const top = 40 + p[1];
        if (y >= top && y < 50 && dx < (y - top) * 0.5 + 0.8) c = gold;
      });
      jewels.forEach((p) => {
        if (Math.abs(cx - p[0]) + Math.abs(y - p[1]) < 2.5) c = pink;
      });
      if (y >= 52 && y <= 54 && Math.abs(Math.abs(cx) - 6) < 1.5) c = blue;
      if (y >= 52 && y <= 54 && Math.abs(cx) < 1.5) c = pink;
      const dd = Math.abs(cx) + Math.abs(y - 72);
      if (dd < 7) c = gold;
      if (dd < 4) c = pink;
      studs.forEach((p) => {
        if (Math.abs(cx - p[0]) + Math.abs(y - p[1]) < 2) c = gold;
      });
      return texel(c, fold, a);
    },
  };
}
