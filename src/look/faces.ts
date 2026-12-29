import * as THREE from "three";

/**
 * the painted faces of the world's blocks in the new look: for the name of a face of the world (src/world/materials.ts, `TEXTURE_IDS`) a picture drawn on a canvas,
 * a clean cartoon drawing with soft tones, a dark joint around the face and a light upper edge, so a block reads as a block and not as a tile of pixels.
 * a face with no painter here keeps the old picture, smoothed. the pictures are made once and shared (src/world/faces.ts holds them on its shelf).
 */

const SIZE = 128;
const BLADES = 22;
const SPOTS = 14;

export type Ink = CanvasRenderingContext2D;
type Painter = (g: Ink, c: number, rnd: () => number) => void;

export const seeded = (seed: number) => {
  const state = { s: seed >>> 0 };
  return (): number => {
    state.s = (state.s * 1664525 + 1013904223) >>> 0;
    return state.s / 4294967296;
  };
};

/** a colour as css; k > 0 goes to a warm light, k < 0 to a cool dark */
export const css = (c: number, k = 0): string => {
  const [r0, g0, b0] = [(c >> 16) & 255, (c >> 8) & 255, c & 255];
  const [r, g, b] = k >= 0 ? [r0 + (255 - r0) * k, g0 + (255 - g0) * k, b0 + (255 - b0) * k * 0.8] : [r0 * (1 + k), g0 * (1 + k * 0.92), b0 * (1 + k * 0.75)];
  return ink(r | 0, g | 0, b | 0);
};
/** a colour of the canvas from its three parts (and how solid it is) */
const INK = { solid: "rgb", clear: "rgba" } as const;
const ink = (r: number, g: number, b: number, solid?: number): string => (solid === undefined ? `${INK.solid}(${r},${g},${b})` : `${INK.clear}(${r},${g},${b},${solid})`);
/** the cool dark that gathers at the foot of a side */
const FOOT_SHADE = [40, 30, 60] as const;
export const oval = (g: Ink, x: number, y: number, rx: number, ry: number, rot = 0): void => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
};
const wavy = (g: Ink, y: number, amp: number, ph: number, upright = false): void => {
  g.beginPath();
  for (let i = 0; i <= 20; i++) {
    const a = i / 20;
    const o = y + Math.sin(i * 0.65 + ph) * amp;
    if (upright) i ? g.lineTo(o, a) : g.moveTo(o, a);
    else i ? g.lineTo(a, o) : g.moveTo(a, o);
  }
};
/** the joint of a block: a dark line around the face and a light line under the upper edge (all around on a top); the sides go darker to the foot */
function seam(g: Ink, c: number, top: boolean, strong = 1): void {
  if (!top) {
    const fall = g.createLinearGradient(0, 0.45, 0, 1);
    fall.addColorStop(0, ink(...FOOT_SHADE, 0));
    fall.addColorStop(1, ink(...FOOT_SHADE, 0.13 * strong));
    g.fillStyle = fall;
    g.fillRect(0, 0, 1, 1);
  }
  const lines = (t: number, inset: number): void => {
    g.fillRect(inset, inset, 1 - inset * 2, t);
    g.fillRect(inset, 1 - inset - t, 1 - inset * 2, t);
    g.fillRect(inset, inset, t, 1 - inset * 2);
    g.fillRect(1 - inset - t, inset, t, 1 - inset * 2);
  };
  g.fillStyle = css(c, -0.6);
  g.globalAlpha = 0.14 * strong;
  lines(0.05, 0);
  g.globalAlpha = 0.5 * strong;
  lines(0.02, 0);
  g.fillStyle = css(c, 0.6);
  g.globalAlpha = 0.5 * strong;
  if (top) {
    g.globalAlpha = 0.3 * strong;
    lines(0.02, 0.04);
  } else g.fillRect(0.02, 0.035, 0.96, 0.028);
  g.globalAlpha = 1;
}

const fibre = (g: Ink, c: number, rnd: () => number, upright: boolean): void => {
  g.fillStyle = css(c);
  g.fillRect(0, 0, 1, 1);
  g.lineCap = "round";
  for (let i = 0; i < 12; i++) {
    g.strokeStyle = css(c, rnd() < 0.3 ? 0.22 : -0.1 - rnd() * 0.14);
    g.globalAlpha = 0.55;
    g.lineWidth = 0.01 + rnd() * 0.012;
    wavy(g, 0.05 + (i / 12) * 0.92, 0.012, rnd() * 6, upright);
    g.stroke();
  }
  const [kx, ky] = [0.3 + rnd() * 0.4, 0.3 + rnd() * 0.4];
  g.globalAlpha = 0.8;
  for (let k = 3; k >= 1; k--) {
    g.fillStyle = css(c, k === 1 ? -0.38 : k === 2 ? -0.2 : -0.08);
    oval(g, kx, ky, upright ? 0.022 * k : 0.036 * k, upright ? 0.036 * k : 0.022 * k);
    g.fill();
  }
  g.globalAlpha = 1;
  // the board is cut in two across its grain, as two planks of a floor
  g.fillStyle = css(c, -0.5);
  g.globalAlpha = 0.45;
  if (upright) g.fillRect(0.49, 0, 0.02, 1);
  else g.fillRect(0, 0.49, 1, 0.02);
  g.globalAlpha = 1;
  seam(g, c, false, 0.8);
};

const STONE_IN_EARTH = 0xdfe4ee;
const layered = (g: Ink, c: number, rnd: () => number, roots: boolean): void => {
  const tone = g.createLinearGradient(0, 0, 0, 1);
  tone.addColorStop(0, css(c, 0.16));
  tone.addColorStop(0.5, css(c));
  tone.addColorStop(1, css(c, -0.12));
  g.fillStyle = tone;
  g.fillRect(0, 0, 1, 1);
  for (const y of [0.34, 0.6, 0.83]) {
    const ph = rnd() * 6;
    g.lineWidth = 0.05;
    g.strokeStyle = css(c, -0.14);
    g.globalAlpha = 0.6;
    wavy(g, y, 0.025, ph);
    g.stroke();
    g.lineWidth = 0.018;
    g.strokeStyle = css(c, 0.28);
    wavy(g, y + 0.036, 0.025, ph);
    g.stroke();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 5; i++) {
    const [x, y, r] = [0.1 + rnd() * 0.8, 0.28 + rnd() * 0.62, 0.026 + rnd() * 0.03];
    const rot = rnd() * 3;
    g.fillStyle = css(c, -0.34);
    oval(g, x, y + 0.012, r * 1.35, r, rot);
    g.fill();
    g.fillStyle = css(roots ? STONE_IN_EARTH : c, roots ? -0.04 : 0.45);
    oval(g, x, y, r * 1.3, r * 0.95, rot);
    g.fill();
  }
  seam(g, c, false, 0.75);
};

/** the top of grass has no joint: a meadow is one field. everything is drawn nine times, shifted by a whole picture, so no edge of the picture is seen */
const grassTop: Painter = (g, c, rnd) => {
  const around = (draw: () => void): void => {
    for (const ox of [-1, 0, 1])
      for (const oy of [-1, 0, 1]) {
        g.save();
        g.translate(ox, oy);
        draw();
        g.restore();
      }
  };
  g.fillStyle = css(c);
  g.fillRect(0, 0, 1, 1);
  for (let i = 0; i < SPOTS; i++) {
    const [x, y, rx, ry, rot] = [rnd(), rnd(), 0.08 + rnd() * 0.14, 0.06 + rnd() * 0.08, rnd() * 3];
    g.globalAlpha = 0.36;
    g.fillStyle = css(c, i % 2 ? 0.18 : -0.09);
    around(() => {
      oval(g, x, y, rx, ry, rot);
      g.fill();
    });
  }
  g.lineCap = "round";
  g.lineWidth = 0.018;
  for (let i = 0; i < BLADES; i++) {
    const [x, y] = [rnd(), rnd()];
    const light = rnd() < 0.45;
    const lens = [0, 1, 2].map(() => 0.05 + rnd() * 0.04);
    g.globalAlpha = 0.9;
    g.strokeStyle = css(c, light ? 0.34 : -0.2);
    around(() =>
      [-0.035, 0, 0.035].forEach((lean, k) => {
        g.beginPath();
        g.moveTo(x + lean * 0.3, y);
        g.quadraticCurveTo(x + lean * 0.5, y - lens[k] * 0.6, x + lean, y - lens[k]);
        g.stroke();
      }),
    );
  }
  g.globalAlpha = 1;
};

const EARTH = 0xc08f62;
/** the side of a block of grass: the earth in layers, and the grass hangs over it from above in teeth of different length */
const grassSide: Painter = (g, c, rnd) => {
  layered(g, EARTH, rnd, true);
  g.fillStyle = css(c);
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, 0.2);
  const teeth = 9;
  for (let i = 0; i < teeth; i++) {
    const [x0, x1] = [i / teeth, (i + 1) / teeth];
    const deep = 0.16 + rnd() * 0.2;
    g.quadraticCurveTo(x0 + (x1 - x0) * 0.25, deep + 0.03, (x0 + x1) / 2, deep);
    g.quadraticCurveTo(x0 + (x1 - x0) * 0.75, deep + 0.03, x1, 0.2);
  }
  g.lineTo(1, 0);
  g.closePath();
  g.fill();
  g.fillStyle = css(c, 0.3);
  g.globalAlpha = 0.6;
  g.fillRect(0, 0, 1, 0.045);
  g.globalAlpha = 1;
};

const stone: Painter = (g, c, rnd) => {
  g.fillStyle = css(c, -0.3);
  g.fillRect(0, 0, 1, 1);
  const mid = [0.38 + rnd() * 0.24, 0.38 + rnd() * 0.24];
  const [t, b, l, r] = [[0.3 + rnd() * 0.4, 0], [0.3 + rnd() * 0.4, 1], [0, 0.3 + rnd() * 0.4], [1, 0.3 + rnd() * 0.4]];
  const slabs = [[[0, 0], t, mid, l], [t, [1, 0], r, mid], [mid, r, [1, 1], b], [l, mid, b, [0, 1]]];
  slabs.forEach((s, i) => {
    const at = [(s[0][0] + s[1][0] + s[2][0] + s[3][0]) / 4, (s[0][1] + s[1][1] + s[2][1] + s[3][1]) / 4];
    const shrunk = s.map(([x, y]) => [x + (at[0] - x) * 0.06, y + (at[1] - y) * 0.06]);
    g.fillStyle = css(c, [0.1, -0.05, 0.03, -0.1][i]);
    g.beginPath();
    shrunk.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
    g.strokeStyle = css(c, 0.5);
    g.lineWidth = 0.02;
    g.globalAlpha = 0.7;
    g.beginPath();
    g.moveTo(shrunk[0][0] + 0.02, shrunk[0][1] + 0.026);
    g.lineTo(shrunk[1][0] - 0.02, shrunk[1][1] + 0.026);
    g.stroke();
    g.globalAlpha = 1;
  });
  seam(g, c, false, 0.8);
};

const pathTop: Painter = (g, c, rnd) => {
  g.fillStyle = css(c, -0.2);
  g.fillRect(0, 0, 1, 1);
  const [mx, my] = [0.42 + rnd() * 0.16, 0.42 + rnd() * 0.16];
  const tiles = [[0.03, 0.03, mx - 0.045, my - 0.045], [mx + 0.015, 0.03, 0.955 - mx, my - 0.045], [0.03, my + 0.015, mx - 0.045, 0.955 - my], [mx + 0.015, my + 0.015, 0.955 - mx, 0.955 - my]];
  tiles.forEach(([x, y, w, h], i) => {
    g.fillStyle = css(c, -0.34);
    g.beginPath();
    g.roundRect(x, y + 0.014, w, h, 0.06);
    g.fill();
    g.fillStyle = css(c, [0.12, -0.03, 0.02, 0.2][i]);
    g.beginPath();
    g.roundRect(x, y, w, h - 0.004, 0.06);
    g.fill();
    g.strokeStyle = css(c, 0.6);
    g.lineWidth = 0.02;
    g.globalAlpha = 0.8;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x + 0.05, y + 0.03);
    g.lineTo(x + w - 0.05, y + 0.03);
    g.stroke();
    g.globalAlpha = 1;
  });
  seam(g, c, true, 0.6);
};

const sandTop: Painter = (g, c, rnd) => {
  g.fillStyle = css(c);
  g.fillRect(0, 0, 1, 1);
  g.lineCap = "round";
  for (let i = 0; i < 5; i++) {
    const [y, ph] = [0.14 + i * 0.18 + rnd() * 0.04, rnd() * 6];
    g.lineWidth = 0.034;
    g.strokeStyle = css(c, -0.1);
    g.globalAlpha = 0.5;
    wavy(g, y + 0.024, 0.022, ph);
    g.stroke();
    g.lineWidth = 0.022;
    g.strokeStyle = css(c, 0.5);
    g.globalAlpha = 0.8;
    wavy(g, y, 0.022, ph);
    g.stroke();
  }
  g.globalAlpha = 1;
};

const bark: Painter = (g, c, rnd) => {
  g.fillStyle = css(c);
  g.fillRect(0, 0, 1, 1);
  g.lineCap = "round";
  for (let i = 0; i < 6; i++) {
    const [x, ph] = [(i + 0.5) / 6, rnd() * 6];
    g.strokeStyle = css(c, -0.3);
    g.lineWidth = 0.04;
    g.globalAlpha = 0.85;
    wavy(g, x, 0.02, ph, true);
    g.stroke();
    g.strokeStyle = css(c, 0.3);
    g.lineWidth = 0.02;
    g.globalAlpha = 0.7;
    wavy(g, x + 0.04, 0.02, ph, true);
    g.stroke();
  }
  g.globalAlpha = 1;
};

const rings: Painter = (g, c) => {
  g.fillStyle = css(c, 0.12);
  g.fillRect(0, 0, 1, 1);
  for (let k = 5; k >= 1; k--) {
    g.strokeStyle = css(c, -0.24);
    g.lineWidth = 0.02;
    oval(g, 0.5, 0.5, k * 0.085, k * 0.085);
    g.stroke();
  }
  seam(g, c, true, 0.8);
};

/** leaves: a dark depth and many leaves over it, the light ones above; drawn nine times so the picture has no edge */
const leaves: Painter = (g, c, rnd) => {
  g.fillStyle = css(c, -0.3);
  g.fillRect(0, 0, 1, 1);
  for (let i = 0; i < 46; i++) {
    const [x, y, r, rot] = [rnd(), rnd(), 0.05 + rnd() * 0.04, rnd() * 6];
    const k = i < 16 ? -0.16 : i < 34 ? 0.02 : 0.24;
    for (const ox of [-1, 0, 1])
      for (const oy of [-1, 0, 1]) {
        g.fillStyle = css(c, k - 0.2);
        oval(g, x + ox, y + oy + 0.012, r, r * 0.6, rot);
        g.fill();
        g.fillStyle = css(c, k);
        oval(g, x + ox, y + oy, r, r * 0.6, rot);
        g.fill();
      }
  }
};

const roofTile: Painter = (g, c, rnd) => {
  g.fillStyle = css(c, -0.3);
  g.fillRect(0, 0, 1, 1);
  for (let row = 4; row >= 0; row--)
    for (let i = -1; i < 4; i++) {
      const x = (i + (row % 2 ? 0.5 : 0)) * 0.25;
      const y = row * 0.25 - 0.12;
      const scale = (dy: number, inset: number): void => {
        g.beginPath();
        g.moveTo(x + inset, y + dy);
        g.lineTo(x + inset, y + dy + 0.2);
        g.arc(x + 0.125, y + dy + 0.2, 0.125 - inset, Math.PI, 0, true);
        g.lineTo(x + 0.25 - inset, y + dy);
        g.closePath();
      };
      g.fillStyle = css(c, -0.34);
      scale(0.02, 0.004);
      g.fill();
      g.fillStyle = css(c, [0, 0.14, -0.08][Math.floor(rnd() * 3)]);
      scale(0, 0.01);
      g.fill();
    }
};

/** a wall of bricks: four courses, the joints of a course half a brick from the next, every brick of its own tone with a light upper edge */
const bricks = (courses: number, across: number): Painter => (g, c, rnd) => {
  g.fillStyle = css(c, -0.36);
  g.fillRect(0, 0, 1, 1);
  const [h, w, gap] = [1 / courses, 1 / across, 0.022];
  for (let row = 0; row < courses; row++)
    for (let i = -1; i <= across; i++) {
      const x = (i + (row % 2 ? 0.5 : 0)) * w;
      const y = row * h;
      g.fillStyle = css(c, (rnd() - 0.5) * 0.24);
      g.beginPath();
      g.roundRect(x + gap / 2, y + gap / 2, w - gap, h - gap, 0.018);
      g.fill();
      g.fillStyle = css(c, 0.5);
      g.globalAlpha = 0.5;
      g.fillRect(x + gap, y + gap / 2 + 0.008, w - gap * 2, 0.016);
      g.fillStyle = css(c, -0.5);
      g.globalAlpha = 0.25;
      g.fillRect(x + gap, y + h - gap / 2 - 0.022, w - gap * 2, 0.016);
      g.globalAlpha = 1;
    }
};

/** the colours of the new look by the name of the face of the world, and what paints it */
const FACES: Record<string, { c: number; by: Painter; seed: number }> = {
  "grass.top": { c: 0x8ed95b, by: grassTop, seed: 11 },
  "grass.cap": { c: 0x8ed95b, by: grassTop, seed: 23 },
  "grass.side": { c: 0x8ed95b, by: grassSide, seed: 31 },
  earth: { c: EARTH, by: (g, c, rnd) => layered(g, c, rnd, true), seed: 41 },
  stone: { c: 0xc3c9d6, by: stone, seed: 53 },
  planks: { c: 0xe0a86a, by: (g, c, rnd) => fibre(g, c, rnd, false), seed: 61 },
  porch: { c: 0xd49a5c, by: (g, c, rnd) => fibre(g, c, rnd, false), seed: 67 },
  "log.side": { c: 0xb07a4e, by: bark, seed: 71 },
  "log.top": { c: 0xd9a871, by: rings, seed: 73 },
  leaves: { c: 0x5cc05e, by: leaves, seed: 83 },
  blossom: { c: 0xffa8c9, by: leaves, seed: 89 },
  roofPink: { c: 0xf48aa8, by: roofTile, seed: 97 },
  roofBlue: { c: 0x6fb2e6, by: roofTile, seed: 101 },
  plaster: { c: 0xf3ead8, by: bricks(4, 2), seed: 103 },
  brick: { c: 0xd8845f, by: bricks(4, 2), seed: 107 },
  slab: { c: 0xd9d4c8, by: bricks(2, 1), seed: 109 },
  pathTile: { c: 0xf1d8a4, by: pathTop, seed: 113 },
  squareTile: { c: 0xdcd6cc, by: pathTop, seed: 127 },
  sand: { c: 0xf6e2a6, by: sandTop, seed: 131 },
  // the stuffs of the castle (src/castle/outer/castle/materials.ts): light dressed stone laid in courses, grey footing, roofs of scales, wood
  "castle.wall": { c: 0xf7f1e6, by: bricks(4, 2), seed: 137 },
  "castle.base": { c: 0xb9bfcc, by: bricks(2, 1), seed: 139 },
  "castle.trim": { c: 0xe9e1d0, by: bricks(2, 1), seed: 149 },
  "castle.pave": { c: 0xdcd6cc, by: pathTop, seed: 151 },
  "castle.roofBlue": { c: 0x5f86d6, by: roofTile, seed: 157 },
  "castle.roofTeal": { c: 0x3fb8a6, by: roofTile, seed: 163 },
  "castle.wood": { c: 0xb9814f, by: (g, c, rnd) => fibre(g, c, rnd, true), seed: 167 },
  "castle.plank": { c: 0xe0a86a, by: (g, c, rnd) => fibre(g, c, rnd, false), seed: 173 },
  "castle.log": { c: 0xb07a4e, by: bark, seed: 179 },
  "castle.leaf": { c: 0x5cc05e, by: leaves, seed: 181 },
  "castle.leafPink": { c: 0xffa8c9, by: leaves, seed: 191 },
  "castle.hedge": { c: 0x3fa154, by: leaves, seed: 193 },
};

/** whether the new look has its own picture of this face */
export const paintedFace = (id: string): boolean => id in FACES;

/** the picture of a face of the world in the new look, or null where there is none (no such face here, or no canvas to draw on: then the old picture stays) */
export function paintedTexture(id: string, anisotropy: number, repeat = false): THREE.CanvasTexture | null {
  const face = FACES[id];
  return face ? drawnFace(face, anisotropy, repeat) : null;
}

/** the stuffs of the rooms of the castle by the name of their old texture (src/castle/kit): the drawing is of the new look, the colour is the room's own */
const ROOM_FACES: Record<string, { by: Painter; seed: number }> = {
  "kit.wood": { by: (g, c, rnd) => fibre(g, c, rnd, false), seed: 211 },
  "kit.stone": { by: stone, seed: 223 },
  "kit.wall16": { by: bricks(4, 2), seed: 227 },
  "kit.base16": { by: bricks(2, 1), seed: 229 },
};

/** whether a texture of the rooms has a drawing of the new look */
export const roomFace = (id: string): boolean => id in ROOM_FACES;

/** the drawing of a stuff of a room in this colour; the rooms show their colours as they are written, so the picture is not taken through the curve of the screen */
export function roomTexture(id: string, colour: number, anisotropy: number): THREE.CanvasTexture | null {
  const face = ROOM_FACES[id];
  const map = face ? drawnFace({ ...face, c: colour }, anisotropy, true) : null;
  if (map) map.colorSpace = THREE.NoColorSpace;
  return map;
}

function drawnFace(face: { c: number; by: Painter; seed: number }, anisotropy: number, repeat: boolean): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext("2d");
  if (!g) return null;
  g.scale(SIZE, SIZE);
  face.by(g, face.c, seeded(face.seed));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  map.anisotropy = anisotropy;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}
