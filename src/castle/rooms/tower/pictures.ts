import { ch, mix, type Rgb } from "../../kit/color";
import { edgeOf } from "../../kit/furnish";
import { hs } from "../../kit/hash";
import type { Raster } from "../../kit/raster";
import { texel } from "../../kit/textures";
import type { MaterialSpec, TextureSpec } from "../../types";
import * as C from "./palette";

/**
 * the drawings of the star tower: the textures of its walls and floor (the painted blue, the walnut board and its cap, the planks, the smooth wood, the
 * lattice of the scroll rack, the rug of the set), their materials, and everything painted on a raster with no canvas: the sky of the wall, the dome, the
 * map of the stars on the floor, the star globe, the balls of the phases of the moon, and the two small pictures over the scroll rack. the textures are
 * painted by code from the numbers of the prototype, once, and held for the page.
 */

const navy = { low: ch(C.NAVY.low), high: ch(C.NAVY.high) };
const board = { low: ch(C.BOARD.low), high: ch(C.BOARD.high), groove: ch(C.BOARD.groove), capLow: ch(C.BOARD.capLow), capHigh: ch(C.BOARD.capHigh), capLine: ch(C.BOARD.capLine) };
const plank = { low: ch(C.PLANK.low), high: ch(C.PLANK.high), seam: ch(C.PLANK.seam) };
const smooth = { low: ch(C.SMOOTH.low), high: ch(C.SMOOTH.high) };
const rack = { dark: ch(C.RACK.dark), lattice: ch(C.RACK.lattice), peg: ch(C.RACK.peg), heart: ch(C.RACK.heart) };
const rug = { field: ch(C.RUG.field), edge: ch(C.RUG.edge), gold: ch(C.RUG.gold), diamond: ch(C.RUG.diamond), bead: ch(C.RUG.bead) };

/** the blue of the wall: a slow wave of two blues, no relief */
const wallTexture: TextureSpec = {
  id: "tower.navy",
  width: 32,
  height: 32,
  strength: 0,
  noise: 2,
  flat: true,
  texel: (x, y) => texel(mix(navy.low, navy.high, 0.5 + 0.5 * Math.sin(x * 0.3 + y * 0.2)), 1),
};

/** the walnut board: planks 16 wide with a groove between them; the cap is the top five rows of the board, lighter, with a dark line under it */
function boardTexture(cap: boolean): TextureSpec {
  return {
    id: cap ? "tower.board.cap" : "tower.board",
    width: 32,
    height: 32,
    strength: 0.8,
    noise: 2,
    texel: (x, y) => {
      const groove = x % 16 === 15 || x % 16 === 0;
      const g = 0.5 + 0.5 * Math.sin(y * 0.35 + (x >> 4) * 1.9 + Math.sin(y * 0.11) * 1.2);
      let col = mix(board.low, board.high, g);
      let h = 0.8;
      if (groove) {
        col = board.groove;
        h = 0.35;
      }
      if (cap) {
        if (y < 5) {
          col = mix(board.capLow, board.capHigh, g);
          h = 1;
        } else if (y === 5 || y === 6) {
          col = board.capLine;
          h = 0.5;
        }
      }
      return texel(col, h);
    },
  };
}

/** the planks of the floor; the end ones have a butt joint */
function plankTexture(end: boolean): TextureSpec {
  return {
    id: end ? "tower.plank.end" : "tower.plank",
    width: 32,
    height: 32,
    strength: 0.45,
    noise: 3,
    texel: (x, y) => {
      const seam = y === 15 || y === 31 || (end && x === 31 && y < 16) || (end && x === 13 && y >= 16);
      const g = 0.5 + 0.5 * Math.sin(y * 0.42 + Math.sin(x * 0.11) * 1.2 + (y >> 4) * 1.7);
      return texel(seam ? plank.seam : mix(plank.low, plank.high, g), seam ? 0.6 : 1);
    },
  };
}

export const TEXTURES = {
  wall: wallTexture,
  board: boardTexture(false),
  boardCap: boardTexture(true),
  plank: plankTexture(false),
  plankEnd: plankTexture(true),
  smooth: {
    id: "tower.smooth",
    width: 32,
    height: 32,
    strength: 0.3,
    noise: 2,
    texel: (x, y) => {
      const g = 0.5 + 0.5 * Math.sin(y * 0.5 + Math.sin(x * 0.07) * 0.8);
      return texel(mix(smooth.low, smooth.high, g), 0.9 + 0.1 * g);
    },
  } as TextureSpec,
  /** the lattice of the rack: a diamond lattice of wood, and in each cell a pale peg with a darker heart */
  rack: {
    id: "tower.rack",
    width: 32,
    height: 32,
    strength: 1,
    noise: 2,
    texel: (x, y) => {
      const u = (x + y) % 16;
      const v = (x - y + 64) % 16;
      if (u === 0 || v === 0 || u === 15 || v === 15) return texel(rack.lattice, 1);
      const near = Math.hypot(((x + 8) % 16) - 8, (y % 16) - 8);
      const far = Math.hypot((x % 16) - 8, ((y + 8) % 16) - 8);
      const m = Math.min(near, far);
      if (m < 3.2) return texel(m < 1.2 ? rack.heart : rack.peg, 0.7);
      return texel(rack.dark, 0.2);
    },
  } as TextureSpec,
  /** the rug: a blue field, a dark edge, a gold band with a row of gold links, a thin gold line, small gold diamonds and blue beads; it is drawn on 256 */
  rug: {
    id: "tower.rug",
    width: 256,
    height: 256,
    strength: 1,
    noise: 4,
    texel: (px, py) => {
      const x = px / 4;
      const y = py / 4;
      const ex = Math.min(x, 63.75 - x);
      const ey = Math.min(y, 63.75 - y);
      const e = Math.min(ex, ey);
      const along = ex < ey ? y : x;
      let col = rug.field;
      let h = 0.5;
      if (e < 2) col = rug.edge;
      else if (e < 3.2) {
        col = rug.gold;
        h = 1;
      } else if (e < 7) {
        if (Math.abs((along % 8) - 4) + Math.abs(e - 5) < 1.8) {
          col = rug.gold;
          h = 1;
        }
      } else if (e < 8) {
        col = rug.gold;
        h = 1;
      } else {
        const u = (x % 16) - 8;
        const v = (y % 16) - 8;
        if (Math.abs(u) + Math.abs(v) < 2.2 && (Math.abs(u) < 0.7 || Math.abs(v) < 0.7)) {
          col = rug.diamond;
          h = 1;
        }
        if (Math.hypot(((x + 8) % 16) - 8, ((y + 8) % 16) - 8) < 0.8) {
          col = rug.bead;
          h = 0.8;
        }
      }
      return texel(col, h);
    },
  } as TextureSpec,
};

const phong = (id: string, o: Omit<MaterialSpec, "id" | "kind">): MaterialSpec => ({ id: `tower.${id}`, kind: "phong", ...o });
const glow = (id: string, color: number, shine: number, strength: number): MaterialSpec => ({ id: `tower.${id}`, kind: "glow", color, shine, strength, shininess: 90 });

/** the materials of the tower, named as the prototype named them */
export const MAT = {
  navy: phong("wall", { texture: TEXTURES.wall, shininess: 6, specular: C.NAVY_SPECULAR }),
  board: phong("board", { texture: TEXTURES.board, shininess: 22, specular: C.BOARD_SPECULAR }),
  boardCap: phong("boardCap", { texture: TEXTURES.boardCap, shininess: 22, specular: C.BOARD_SPECULAR }),
  plank: phong("plank", { texture: TEXTURES.plank, shininess: 26, specular: C.PLANK_SPECULAR }),
  plankEnd: phong("plankEnd", { texture: TEXTURES.plankEnd, shininess: 26, specular: C.PLANK_SPECULAR }),
  smooth: phong("smooth", { texture: TEXTURES.smooth, shininess: 50, specular: C.SMOOTH_SPECULAR }),
  rack: phong("rack", { texture: TEXTURES.rack, shininess: 14, specular: C.RACK_SPECULAR }),
  brass: phong("brass", { color: C.BRASS, shininess: 140, specular: C.BRASS_SPECULAR }),
  brassDark: phong("brassDark", { color: C.BRASS_DARK, shininess: 80, specular: C.BRASS_DARK_SPECULAR }),
  cream: phong("cream", { color: C.CREAM, shininess: 10 }),
  blue: phong("blue", { color: C.NAVY_PLAIN, shininess: 20 }),
  sun: glow("sun", C.SUN_BODY, C.SUN_SHINE, 0.9),
  starGlow: glow("starGlow", C.STAR_BODY, C.STAR_SHINE, 0.75),
  rock: phong("rock", { color: C.ROCK, shininess: 30, specular: C.ROCK_SPECULAR }),
} as const;

/* ---------- small helpers of the raster ---------- */

/** a pixel of three channels cut to whole numbers, as the prototype wrote it to its canvas */
const put = (g: Raster, x: number, y: number, a: Rgb): void => g.mixed(x, y, Math.trunc(a[0]), Math.trunc(a[1]), Math.trunc(a[2]));

/** a line of the given thickness between two points, an opacity and a colour: each pixel whose middle is within half the thickness of the line */
function stroke(g: Raster, x0: number, y0: number, x1: number, y1: number, width: number, color: number, alpha = 1): void {
  const half = width / 2;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  const px0 = Math.max(0, Math.floor(Math.min(x0, x1) - half));
  const px1 = Math.min(g.width - 1, Math.ceil(Math.max(x0, x1) + half));
  const py0 = Math.max(0, Math.floor(Math.min(y0, y1) - half));
  const py1 = Math.min(g.height - 1, Math.ceil(Math.max(y0, y1) + half));
  for (let y = py0; y <= py1; y++) {
    for (let x = px0; x <= px1; x++) {
      const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / len2));
      if (Math.hypot(x + 0.5 - (x0 + dx * t), y + 0.5 - (y0 + dy * t)) < half) g.rect(x, y, 1, 1, color, alpha);
    }
  }
}

/** a filled circle, or a ring of the given width when `width` is given */
function circle(g: Raster, cx: number, cy: number, radius: number, color: number, width = 0): void {
  const outer = radius + width / 2;
  for (let y = Math.max(0, Math.floor(cy - outer)); y <= Math.min(g.height - 1, Math.ceil(cy + outer)); y++) {
    for (let x = Math.max(0, Math.floor(cx - outer)); x <= Math.min(g.width - 1, Math.ceil(cx + outer)); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (width === 0 ? d <= radius : Math.abs(d - radius) <= width / 2) g.rect(x, y, 1, 1, color);
    }
  }
}

/** a filled triangle */
function triangle(g: Raster, a: readonly [number, number], b: readonly [number, number], c: readonly [number, number], color: number): void {
  const side = (p: readonly [number, number], q: readonly [number, number], x: number, y: number): number => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
  for (let y = Math.floor(Math.min(a[1], b[1], c[1])); y <= Math.ceil(Math.max(a[1], b[1], c[1])); y++) {
    for (let x = Math.floor(Math.min(a[0], b[0], c[0])); x <= Math.ceil(Math.max(a[0], b[0], c[0])); x++) {
      const s = [side(a, b, x + 0.5, y + 0.5), side(b, c, x + 0.5, y + 0.5), side(c, a, x + 0.5, y + 0.5)];
      if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) g.rect(x, y, 1, 1, color);
    }
  }
}

/** a four-pointed star: a cross of one colour with a point of another at its heart */
const star = (g: Raster, x: number, y: number, colour: number, heart: number): void => {
  g.rect(x - 1, y, 3, 1, colour);
  g.rect(x, y - 1, 1, 3, colour);
  g.rect(x, y, 1, 1, heart);
};

/* ---------- the sky painted round the wall ---------- */

export const MURAL_SIZE: readonly [number, number] = [1024, 128];

/** value noise over the ring of the wall: it wraps every 64 across, so the sky has no seam where the painting begins again */
function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let fx = x - xi;
  let fy = y - yi;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const h = (a: number, b: number) => hs(((a % 64) + 64) % 64, b + 200);
  return h(xi, yi) * (1 - fx) * (1 - fy) + h(xi + 1, yi) * fx * (1 - fy) + h(xi, yi + 1) * (1 - fx) * fy + h(xi + 1, yi + 1) * fx * fy;
}

const clouds = (x: number, y: number): number => valueNoise(x, y) * 0.5 + valueNoise(x * 2.1, y * 2.1) * 0.3 + valueNoise(x * 4.3, y * 4.3) * 0.2;

/** the painting round the wall: from a deep dark above to blue below, a band of nebula in three tints, stars, five spiral galaxies, three constellations */
export function paintMural(g: Raster): void {
  const [W, H] = MURAL_SIZE;
  const M = C.MURAL;
  const top = ch(M.top);
  const bottom = ch(M.bottom);
  const tints = M.tints.map((t) => ch(t));
  const band = (x: number) => 62 + 30 * Math.sin((x / W) * Math.PI * 4 + 1);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const col = mix(top, bottom, Math.pow(y / (H - 1), 1.25));
      const n = clouds(x / 16, y / 11);
      let k = Math.exp(-Math.pow((y - band(x)) / 20, 2)) * Math.max(0, n * 1.7 - 0.35);
      const kind = valueNoise(x / 41 + 9, y / 23 + 4);
      const tint = kind < 0.4 ? tints[0] : kind < 0.68 ? tints[1] : tints[2];
      k = Math.round(k * 5) / 5;
      g.mixed(x, y, Math.min(255, col[0] + tint[0] * k * 0.5), Math.min(255, col[1] + tint[1] * k * 0.5), Math.min(255, col[2] + tint[2] * k * 0.5));
    }
  }
  const dot = (x: number, y: number, color: number, alpha = 1, size = 1): void => g.rect(((Math.round(x) % W) + W) % W, Math.round(y), size, size, color, alpha);
  for (let i = 0; i < 760; i++) dot(hs(i, 3) * W, hs(i, 7) * H, hs(i, 11) > 0.7 ? M.starBright : hs(i, 11) > 0.3 ? M.starMid : M.starDim);
  for (let i = 0; i < 620; i++) {
    const x = hs(i, 17) * W;
    const y = band(x) + (hs(i, 19) + hs(i, 23) + hs(i, 29) - 1.5) * 26;
    dot(x, y, hs(i, 31) > 0.6 ? M.dustPale : hs(i, 31) > 0.3 ? M.dustPink : M.dustBlue);
  }
  C.GALAXIES.forEach((G, gi) => {
    const cr = Math.cos(G.turn);
    const sr = Math.sin(G.turn);
    for (let a = 0; a < 2; a++) {
      for (let th = 0; th < 9.5; th += 0.07) {
        const r = 0.9 * Math.exp(0.3 * th);
        if (r > G.size) break;
        const an = th + a * Math.PI;
        const jx = (hs(gi * 97 + a, Math.round(th * 30)) - 0.5) * r * 0.3;
        const jy = (hs(gi * 89 + a, Math.round(th * 30) + 5) - 0.5) * r * 0.3;
        const ux = Math.cos(an) * r + jx;
        const uy = (Math.sin(an) * r + jy) * G.flat;
        dot(G.x + ux * cr - uy * sr, G.y + ux * sr + uy * cr, r < G.size * 0.45 ? G.heart : G.arms);
      }
    }
    for (let k = 0; k < 60; k++) {
      const rr = hs(gi * 13 + k, 41) * G.size * 0.9;
      const aa = hs(gi * 17 + k, 43) * 6.283;
      const ux = Math.cos(aa) * rr;
      const uy = Math.sin(aa) * rr * G.flat;
      if (hs(gi + k, 47) > 0.5) dot(G.x + ux * cr - uy * sr, G.y + ux * sr + uy * cr, M.haze, M.hazeAlpha);
    }
    g.rect(G.x - 2, G.y - 1, 5, 3, M.heart, M.heartAlpha);
    g.rect(G.x - 1, G.y - 2, 3, 5, M.heart, M.heartAlpha);
    g.rect(G.x - 1, G.y - 1, 3, 3, M.core);
  });
  for (let i = 0; i < 34; i++) {
    const x = Math.round(hs(i, 53) * W);
    const y = Math.round(4 + hs(i, 59) * (H - 10));
    const colour = i % 5 === 0 ? M.rayPink : i % 3 ? M.rayGold : M.rayWhite;
    g.rect(x - 1, y, 3, 1, colour);
    g.rect(x, y - 1, 1, 3, colour);
    if (i % 4 === 0) {
      g.rect(x - 2, y, 5, 1, M.rayGlow, M.rayGlowAlpha);
      g.rect(x, y - 2, 1, 5, M.rayGlow, M.rayGlowAlpha);
    }
  }
  for (const k of C.CONSTELLATIONS) {
    k.points.forEach((p, j) => {
      if (j > 0) stroke(g, k.x + k.points[j - 1][0] + 0.5, k.points[j - 1][1] + 0.5, k.x + p[0] + 0.5, p[1] + 0.5, 1, M.line, M.lineAlpha);
    });
    for (const p of k.points) {
      g.rect(k.x + p[0] - 1, p[1], 3, 1, M.point);
      g.rect(k.x + p[0], p[1] - 1, 1, 3, M.point);
    }
  }
}

/* ---------- the dome ---------- */

export const DOME_SIZE: readonly [number, number] = [256, 96];
const DOME_CONSTELLATIONS = 9;
const DOME_POINTS = 5;

/** the inside of the dome: a gradient, small stars, nine constellations of five stars joined by a gold line, and a gold band at its foot */
export function paintDome(g: Raster): void {
  const D = C.DOME;
  const top = ch(D.top);
  const bottom = ch(D.bottom);
  for (let y = 0; y < DOME_SIZE[1]; y++) for (let x = 0; x < DOME_SIZE[0]; x++) put(g, x, y, mix(top, bottom, y / (DOME_SIZE[1] - 1)));
  for (let i = 0; i < 220; i++) g.rect(Math.trunc(hs(i, 11) * 256), Math.trunc(hs(i, 13) * 84), 1, 1, hs(i, 3) > 0.6 ? D.starBright : D.starDim);
  for (let k = 0; k < DOME_CONSTELLATIONS; k++) {
    const bx = 14 + k * 27;
    const by = 18 + hs(k, 41) * 40;
    const pts: (readonly [number, number])[] = [];
    for (let j = 0; j < DOME_POINTS; j++) pts.push([bx + (hs(k * 7 + j, 43) - 0.5) * 24, by + (hs(k * 7 + j, 47) - 0.5) * 26]);
    pts.forEach((p, j) => {
      if (j > 0) stroke(g, pts[j - 1][0], pts[j - 1][1], p[0], p[1], 1, D.line, D.lineAlpha);
    });
    pts.forEach((p, j) => {
      const colour = (k + j) % 4 ? D.gold : D.pink;
      g.rect(Math.round(p[0]) - 1, Math.round(p[1]), 3, 1, colour);
      g.rect(Math.round(p[0]), Math.round(p[1]) - 1, 1, 3, colour);
    });
  }
  g.rect(0, 88, 256, 3, D.band);
}

/* ---------- the map of the stars on the floor ---------- */

export const STAR_MAP_SIZE = 256;
const MAP_MIDDLE = 128;
const MAP_RINGS = [28, 44, 62, 80, 98, 112] as const;
const MAP_SPOKES = 24;
const MAP_POINTS = 8;
const MAP_STARS = 60;

/** the disc of the floor: a blue circle with a gold rim, six gold rings, twenty-four spokes, sixty small stars and eight gold points about the middle */
export function paintStarMap(g: Raster): void {
  const S = C.STAR_MAP;
  circle(g, MAP_MIDDLE, MAP_MIDDLE, 126, S.disc);
  circle(g, MAP_MIDDLE, MAP_MIDDLE, 124, S.gold, 3);
  for (const r of MAP_RINGS) circle(g, MAP_MIDDLE, MAP_MIDDLE, r, S.gold, 1.2);
  for (let k = 0; k < MAP_SPOKES; k++) {
    const an = (k / MAP_SPOKES) * 6.283;
    const to = k % 2 ? 118 : 124;
    stroke(g, MAP_MIDDLE + Math.cos(an) * 112, MAP_MIDDLE + Math.sin(an) * 112, MAP_MIDDLE + Math.cos(an) * to, MAP_MIDDLE + Math.sin(an) * to, 1.2, S.gold);
  }
  for (let k = 0; k < MAP_STARS; k++) {
    const an = hs(k, 5) * 6.283;
    const r = 20 + hs(k, 9) * 96;
    g.rect(MAP_MIDDLE + Math.cos(an) * r, MAP_MIDDLE + Math.sin(an) * r, 2, 2, k % 5 ? S.star : S.pink);
  }
  for (let k = 0; k < MAP_POINTS; k++) {
    const an = (k / MAP_POINTS) * 6.283;
    triangle(
      g,
      [MAP_MIDDLE + Math.cos(an) * 20, MAP_MIDDLE + Math.sin(an) * 20],
      [MAP_MIDDLE + Math.cos(an + 0.25) * 8, MAP_MIDDLE + Math.sin(an + 0.25) * 8],
      [MAP_MIDDLE + Math.cos(an - 0.25) * 8, MAP_MIDDLE + Math.sin(an - 0.25) * 8],
      S.gold,
    );
  }
}

/* ---------- the star globe ---------- */

export const GLOBE_SIZE: readonly [number, number] = [128, 64];

/** the map of the globe: a blue field, ninety stars (a few larger and pink), seven gold lines of three points */
export function paintGlobe(g: Raster): void {
  const G = C.GLOBE;
  g.rect(0, 0, GLOBE_SIZE[0], GLOBE_SIZE[1], G.sea);
  for (let i = 0; i < 90; i++) {
    const size = i % 9 ? 1 : 2;
    g.rect(Math.trunc(hs(i, 3) * 128), Math.trunc(hs(i, 7) * 64), size, size, i % 6 ? G.star : G.pink);
  }
  for (let k = 0; k < 7; k++) {
    const a: readonly [number, number] = [hs(k, 21) * 128, hs(k, 23) * 64];
    const b: readonly [number, number] = [hs(k, 25) * 128, hs(k, 27) * 64];
    const c: readonly [number, number] = [hs(k, 29) * 128, hs(k, 31) * 64];
    stroke(g, a[0], a[1], b[0], b[1], 1, G.line, G.lineAlpha);
    stroke(g, b[0], b[1], c[0], c[1], 1, G.line, G.lineAlpha);
  }
}

/* ---------- the balls of the model of the moon's phases ---------- */

export const MOON_SIZE: readonly [number, number] = [32, 16];
export const MOON_BALLS = 7;

/** the ball of the phase k of seven: a dark blue ball with the light part as wide as the phase says, from a thin sickle to the full moon and back */
export function paintMoon(g: Raster, k: number): void {
  const L = C.MOON;
  const fraction = k <= 3 ? (k + 1) / 4 : (MOON_BALLS - k) / 4;
  const width = Math.round(16 * fraction);
  g.rect(0, 0, MOON_SIZE[0], MOON_SIZE[1], L.dark);
  g.rect(k <= 3 ? 24 - width : 8, 0, width, MOON_SIZE[1], L.light);
}

/* ---------- the two small pictures over the scroll rack ---------- */

export const PICTURE_SIZE: readonly [number, number] = [64, 44];

/** the planets on their orbits about the sun, seen from above: five gold ellipses, a planet on each, a ringed one, one with a moon, two small stars */
export function paintOrbits(g: Raster): void {
  const O = C.ORBITS;
  const top = ch(O.top);
  const bottom = ch(O.bottom);
  const glow = ch(O.glow);
  for (let y = 0; y < 44; y++) {
    for (let x = 0; x < 64; x++) {
      const d = Math.hypot(x - 32, (y - 22) * 1.5);
      const l = Math.pow(Math.max(0, 1 - d / 20), 2) * 0.7;
      put(g, x, y, mix(mix(top, bottom, y / 43), glow, l));
    }
  }
  for (let i = 0; i < 34; i++) g.rect(Math.trunc(hs(i, 11) * 64), Math.trunc(hs(i, 13) * 44), 1, 1, hs(i, 3) > 0.6 ? O.starPale : O.starDim);
  const radii: readonly (readonly [number, number])[] = [[7, 4.5], [12, 7.5], [18, 11], [24, 15], [30, 19]];
  const angles = [0.6, 2.5, 4.4, 1.5, 5.4] as const;
  const sizes = [1, 1, 2, 1, 2] as const;
  radii.forEach((r, i) => {
    for (let t = 0; t < 220; t++) {
      const an = (t / 220) * 6.283;
      g.rect(Math.round(32 + Math.cos(an) * r[0]), Math.round(22 + Math.sin(an) * r[1]), 1, 1, O.orbit, O.orbitAlpha);
    }
    const x = Math.round(32 + Math.cos(angles[i]) * r[0]);
    const y = Math.round(22 + Math.sin(angles[i]) * r[1]);
    const sz = sizes[i];
    g.rect(x - sz + 1, y - sz + 1, sz * 2 - 1, sz * 2 - 1, O.planets[i]);
    g.rect(x, y, 1, 1, O.white);
    if (i === 4) g.rect(x - 4, y, 9, 1, O.ring);
    if (i === 2) g.rect(x + 3, y - 2, 1, 1, O.moon);
  });
  g.rect(30, 20, 5, 5, O.sun);
  g.rect(29, 21, 7, 3, O.sun);
  g.rect(31, 19, 3, 7, O.sun);
  g.rect(31, 21, 3, 3, O.sunHeart);
  star(g, 8, 6, O.starPink, O.starPinkCore);
  star(g, 56, 37, O.starGold, O.starGoldCore);
  edgeOf(g, PICTURE_SIZE[0], PICTURE_SIZE[1]);
}

/** the phases of the moon from a thin sickle to the full moon over night hills, with a small house and one lit window */
export function paintPhases(g: Raster): void {
  const P = C.PHASES;
  const top = ch(P.top);
  const bottom = ch(P.bottom);
  for (let y = 0; y < 44; y++) for (let x = 0; x < 64; x++) put(g, x, y, mix(top, bottom, Math.min(1, y / 36)));
  for (let i = 0; i < 30; i++) g.rect(Math.trunc(hs(i, 11) * 64), Math.trunc(hs(i, 13) * 30), 1, 1, hs(i, 3) > 0.6 ? P.starPale : P.starDim);
  for (let k = 0; k < 5; k++) {
    const cx = 8 + k * 12;
    const cy = Math.round(20 - 7 * Math.sin(((k + 0.5) / 5) * Math.PI));
    const f = (k + 1) / 5;
    for (let y = -5; y <= 5; y++) {
      for (let x = -5; x <= 5; x++) {
        if (x * x + y * y > 27) continue;
        const lim = 5.2 * (1 - 2 * f) * Math.sqrt(Math.max(0, 1 - (y * y) / 27.5));
        g.rect(cx + x, cy + y, 1, 1, x >= lim ? P.light : P.dark);
      }
    }
  }
  for (let x = 0; x < 64; x++) g.rect(x, Math.trunc(36 - 3 * Math.sin(x * 0.16 + 0.4) - 1.6 * Math.sin(x * 0.4)), 1, 12, P.hill);
  g.rect(28, 29, 5, 9, P.house);
  g.rect(27, 27, 7, 2, P.house);
  g.rect(30, 32, 1, 2, P.window);
  edgeOf(g, PICTURE_SIZE[0], PICTURE_SIZE[1]);
}
