// the icons of the game for the home screen of a phone (public/manifest.webmanifest, index.html): the face of the red dragon of the game, drawn here by squares in the dragon's own
// colours (src/castle/dragon/palette.ts) on the dusk of the menu (ui-kit/src/components/game-menu.css, --g-main-2 and --g-night). no library: a PNG is written by hand (zlib of node).
//   node scripts/make-icons.mjs        out: public/icons/icon-192.png, icon-512.png, maskable-192.png, maskable-512.png, apple-touch-icon.png
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const OUT = new URL("../public/icons/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

// the face, seen from the front: the horns with amber tips, the dark red crown, the red cheeks, the amber eyes, the sandy muzzle with its nostrils and teeth
const FACE = [
  ".A............A.",
  ".K............K.",
  ".KK..........KK.",
  "..KK.DDDDDD.KK..",
  "..KDDDDDDDDDDK..",
  "..DDRRRRRRRRDD..",
  ".DRRRRRRRRRRRRD.",
  ".DREPERRRREPERD.",
  ".DREPERRRREPERD.",
  ".DRRRRRRRRRRRRD.",
  "..RRRSSSSSSRRR..",
  "..RRSSNSSNSSRR..",
  "..RSSSSSSSSSSR..",
  "...STSTSSTSTS...",
  "...SSSSSSSSSS...",
  "....SSSSSSSS....",
];
// a pair is the two shades of a chequer of blocks, as on the dragon itself
const INK = {
  A: [0xffc23a, 0xffc23a],
  K: [0x2c1a22, 0x2c1a22],
  D: [0x5e0c18, 0x4a0812],
  R: [0xc21d2b, 0xa61523],
  E: [0xffc23a, 0xffa200],
  P: [0x160a0e, 0x160a0e],
  S: [0xf1d19a, 0xddb87e],
  N: [0x160a0e, 0x160a0e],
  T: [0xe6dcc2, 0xe6dcc2],
};
const GROUND_IN = 0x4d45ad;
const GROUND_OUT = 0x282360;
const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (bytes) => {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "latin1");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
};
/** a PNG of `size` by `size` from the colours of its points (red, green, blue, opacity) */
function png(size, pixels) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) pixels.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

/**
 * the icon: the ground lit in its middle, and the face `share` of the side wide in the middle of it. `round`: the corners of the ground are cut round and left clear (a plain icon);
 * without it the ground fills the whole square (a maskable icon and the iPhone's, which cut their own shape)
 */
function icon(size, share, round) {
  const pixels = Buffer.alloc(size * size * 4);
  const cell = Math.floor((size * share) / FACE.length);
  const left = Math.floor((size - cell * FACE[0].length) / 2);
  const top = Math.floor((size - cell * FACE.length) / 2);
  const radius = round * size;
  const [in0, out0] = [rgb(GROUND_IN), rgb(GROUND_OUT)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (y * size + x) * 4;
      // the rounded corner: outside it nothing is drawn
      const cx = Math.min(x + 0.5, size - x - 0.5);
      const cy = Math.min(y + 0.5, size - y - 0.5);
      if (cx < radius && cy < radius && Math.hypot(radius - cx, radius - cy) > radius) continue;
      const far = Math.min(1, Math.hypot(x - size / 2, y - size * 0.55) / (size * 0.62));
      let colour = in0.map((v, i) => Math.round(v + (out0[i] - v) * far * far));
      const fx = Math.floor((x - left) / cell);
      const fy = Math.floor((y - top) / cell);
      const mark = x >= left && y >= top ? FACE[fy]?.[fx] : undefined;
      if (mark && mark !== ".") {
        colour = rgb(INK[mark][(fx + fy) % 2]);
        // the right and the lower edge of a block are a little darker, as the blocks of the dragon are
        if (cell >= 8 && ((x - left) % cell >= cell - Math.max(1, Math.round(cell / 10)) || (y - top) % cell >= cell - Math.max(1, Math.round(cell / 10)))) colour = colour.map((v) => Math.round(v * 0.86));
      }
      pixels.set([...colour, 255], at);
    }
  }
  return png(size, pixels);
}

const files = [
  ["icon-192.png", 192, 0.74, 0.2],
  ["icon-512.png", 512, 0.74, 0.2],
  // a maskable icon is cut to a circle or a rounded square by the system: the face keeps inside the middle four fifths
  ["maskable-192.png", 192, 0.56, 0],
  ["maskable-512.png", 512, 0.56, 0],
  ["apple-touch-icon.png", 180, 0.68, 0],
];
for (const [name, size, share, round] of files) {
  const data = icon(size, share, round);
  writeFileSync(`${OUT}${name}`, data);
  console.log(`${name}: ${size}x${size}, ${data.length} bytes`);
}
