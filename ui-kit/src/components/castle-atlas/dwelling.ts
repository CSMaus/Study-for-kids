import { f, type Pt } from "./core";
import type { EntityPaint } from "./palette";
import { mix, sizeOf, spriteSvg } from "./pix";
import type { AtlasEggs, AtlasMountain, AtlasWild } from "./types";

/**
 * the things past the village that the page draws in its own paths over the picture of the land: the gate of the dragons, their caves, the mouth of the mine, the nests with eggs of five
 * kinds, the three dragons on their perches; the fence of the village with its wicket gate and the old stump with its light. little pictures of letters, a letter a paint, as the houses are
 */

const GATE = [
  ".ooooooooooo.",
  "ossssssssssso",
  "oooSSSSSSSooo",
  "ofo.......ofo",
  "oso.......oso",
  "osSo.....oSso",
  "osSo.....oSso",
  "osSso...osSso",
  "ooooo...ooooo",
];
const CAVE = ["..ooooo..", ".osssSSo.", "ossnnnSSo", "osnnynnSo", "osnyyynSo", "ooooooooo"];
const PIT = ["ooooooooo", "opppppppo", "opnnnnnpo", "opnynynpo", "opnnnnnpo", "opntttnpo", "ooooooooo"];
const NEST = ["..oo.oo..", ".oeeoeeo.", "oweeoweeo", "opPpPpPpo", ".ooooooo."];
const DRAGON = ["...oo.......", "..oggo...oo.", ".oyggo..oGGo", ".oggggooGGGo", "..oogggoGGGo", "...ogggGGGo.", "...obgggGo..", "..obbgggo...", "..obbggggo..", "..obbgogggo.", "...oo.oo.oo."];
const WICKET = ["..ooooo..", "..oyyyo..", "ooooooooo", "opppppppo", "opo...opo", "opopopopo", "opopopopo", "ooo...ooo"];
const TRUNK = ["..ooooo..", ".ossssso.", "opppppppo", "opppyyppo", "oppyyyppo", "oppyyyppo", "ooooooooo"];

/** the sizes on the page, in blocks across */
const SIZE = { gate: 12, cave: 6.5, mine: 9, nest: 4.4, dragon: 9, wicket: 8, stump: 7 } as const;

/** a picture standing with its foot at a point, and its shade on the ground */
function standing(map: readonly string[], [x, z]: Pt, size: number, paints: Record<string, string>, shade: string): string {
  const [w, h] = sizeOf(map);
  const px = size / w;
  return `<ellipse cx="${f(x + size * 0.12)}" cy="${f(z)}" rx="${f(size * 0.5)}" ry="${f(px * 1.2)}" fill="${shade}" opacity="0.3"/>${spriteSvg(map, x, z - (h / 2) * px, px, paints)}`;
}

/** the paints of the eggs: as the eggs of the game, by their kinds */
const eggsOf = (E: EntityPaint): Record<AtlasEggs, string> => {
  const L = E.land;
  return { ember: L.roof, bronze: L.field2, pearl: L.wall, opal: E.training, frost: L.sea };
};

const boxed = (svg: string, part: string): string => `<g data-ob="box" data-part="${part}">${svg}</g>`;

/** the things of the mountain, from the back row to the front; `small`: the map is the whole world's, so the nests are left out and the dragons are drawn a little larger than they are */
export function dwellingSvg(E: EntityPaint, m: AtlasMountain, small: boolean): { svg: string; smoke: Pt[]; flags: Pt[] } {
  const L = E.land;
  const stone = { o: L.outline, s: L.rockLight, S: L.rock, n: mix(L.outline, L.door, 0.25), y: E.task, f: L.flag, p: E.wood, t: L.rock };
  const eggs = eggsOf(E);
  const things: { z: number; svg: string }[] = [];
  const put = (at: Pt, svg: string, part: string): void => void things.push({ z: at[1], svg: boxed(svg, part) });
  put(m.gate, standing(GATE, m.gate, SIZE.gate, stone, L.outline), "dragon-gate");
  if (!small) for (const at of m.caves) put(at, standing(CAVE, at, SIZE.cave, stone, L.outline), "cave");
  put(m.mine, standing(PIT, m.mine, SIZE.mine, stone, L.outline), "mine");
  if (!small) for (const n of m.nests) put(n.at, standing(NEST, n.at, SIZE.nest * n.size, { o: L.outline, e: eggs[n.kind], w: mix(eggs[n.kind], L.foam, 0.6), p: L.field2, P: L.field }, L.outline), "nest");
  // the three dragons, each of its own colour
  const skins = [L.roof, L.serpent, E.training];
  m.dragons.forEach((at, i) => {
    const skin = skins[i % skins.length];
    put(at, standing(DRAGON, at, SIZE.dragon * (small ? 1.25 : 1), { o: L.outline, g: skin, G: mix(skin, L.outline, 0.3), b: mix(skin, L.foam, 0.6), y: E.task }, L.outline), "dragon");
  });
  return { svg: things.sort((a, b) => a.z - b.z).map((t) => t.svg).join(""), smoke: m.pools.flatMap((p): Pt[] => [[p.at[0] - 1.5, p.at[1] - 1], [p.at[0] + 1.8, p.at[1] + 0.6]]), flags: [] };
}

/** the edge of the village: the woven fence, the wicket gate in it, and the old stump by the river */
export function edgeSvg(E: EntityPaint, w: AtlasWild): string {
  const L = E.land;
  const line = `M${w.fence.map((p) => p.map(f).join(" ")).join("L")}`;
  const wood = { o: L.outline, p: E.wood, s: L.wallDark, y: E.task };
  return `<g data-part="fence"><path d="${line}" fill="none" stroke="${L.outline}" stroke-width="1.5" stroke-linejoin="round"/><path d="${line}" fill="none" stroke="${E.wood}" stroke-width="0.9" stroke-dasharray="1.3 0.5" stroke-linejoin="round"/></g>
    ${boxed(standing(WICKET, [w.wicket[0], w.wicket[1] + 2], SIZE.wicket, wood, L.outline), "wicket")}
    ${boxed(standing(TRUNK, [w.stump[0], w.stump[1] + 1.5], SIZE.stump, wood, L.outline), "stump")}`;
}
