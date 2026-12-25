import { VILLAGE, f, icon, riverY, type Pt } from "./core";
import { landMade, wantLand, type LandSpec } from "./land";
import type { EntityPaint } from "./palette";
import { mix, sizeOf, spriteSvg, tent } from "./pix";
import { bridgeSvg, chimneyOf, houseSvg, plotSketch } from "./sketch";
import type { AtlasScene } from "./types";

/**
 * the village as an illustration (the coordinator's word of 24.12.2026), the same by day and by night in their paints: the picture of its land (land.ts: grass, the river with its waves, the
 * roads with pebbles, the paved square, fields, hills and groves) and over it in paths the bridges, the houses with roofs and smoking chimneys, the sites to come as a pencil sketch, the
 * camp's tent. in blocks of the village (x to the east, z to the south); what the labels keep off is marked as before (data-ob), and the marks the tests and the page look for
 * (data-site, data-floor, data-training, data-done, data-built, data-part="bridge") are kept.
 */

/** the sizes of its houses, in blocks */
const SIZE = { training: 6.2, site: 5.2, home: 3.8 } as const;

const ROADS = VILLAGE.roads.map((q) => ({ x0: q.x[0] - 0.5, x1: q.x[1] + 0.5, z0: q.z[0] - 0.5, z1: q.z[1] + 0.5 }));

function landSpec(E: EntityPaint, scene: AtlasScene): LandSpec {
  const V = scene.village;
  const sq = VILLAGE.square;
  return {
    key: `village|${E.grass}|${E.tree.a}|${V.sites.map((s) => (s.built ? 1 : 0)).join("")}|${V.homes.length}`,
    F: { x0: -50, x1: 50, z0: -40, z1: 54 },
    ppb: 2.5,
    seed: 5,
    water: [],
    river: { y: riverY, half: 1.7 },
    roads: ROADS,
    paved: [{ x0: sq.x0 - 0.5, x1: sq.x1 + 0.5, z0: sq.z0 - 0.5, z1: sq.z1 + 0.5 }],
    keep: [
      { x0: -3, x1: 3, z0: -36, z1: -30 },
      { x0: VILLAGE.camp[0] - 5, x1: VILLAGE.camp[0] + 5, z0: VILLAGE.camp[1] - 5, z1: VILLAGE.camp[1] + 4 },
      { x0: -3.2, x1: 3.2, z0: riverY(0) - 4, z1: riverY(0) + 4 },
      { x0: 18.8, x1: 25.2, z0: riverY(22) - 4, z1: riverY(22) + 4 },
    ],
    // round the houses room for their names
    keepAt: [...V.trainings.map((h) => ({ at: h.at, r: 7 })), ...V.sites.map((s) => ({ at: s.at, r: 6.4 })), ...V.homes.map((at) => ({ at, r: 3.6 }))],
    trees: [],
    groves: [{ x0: -49, x1: 49, z0: -39, z1: 53 }],
    fields: 3,
    hills: 2,
  };
}

/**
 * the village in blocks, `half` how far east and west it is seen; `seal` the look's own seal (by a training done), `old` the look's flat village of before (while the picture is drawn, and
 * where nothing is drawn on a canvas). gives also where its chimneys smoke
 */
export function villageArt(E: EntityPaint, scene: AtlasScene, half: number, seal: (x: number, y: number, r: number) => string, old: () => string): { svg: string; smoke: Pt[] } {
  const V = scene.village;
  const L = E.land;
  const spec = landSpec(E, scene);
  const picture = landMade(spec.key);
  if (typeof picture !== "string") {
    if (picture === undefined) wantLand(spec, E);
    return { svg: old(), smoke: [] };
  }
  const F = spec.F;
  let river = `M${-half} ${f(riverY(-half))}`;
  for (let x = -half + 1; x <= half; x++) river += `L${x} ${f(riverY(x))}`;
  let s = `<image href="${picture}" x="${F.x0}" y="${F.z0}" width="${F.x1 - F.x0}" height="${F.z1 - F.z0}" preserveAspectRatio="none" style="image-rendering:pixelated"/>`;
  // what the labels keep off, unseen: the river, the roads, the square
  s += `<path data-ob="stroke" data-pass d="${river}" stroke="${E.water}" stroke-width="3.4" fill="none" opacity="0"/>`;
  for (const q of ROADS) s += `<rect data-ob="fill" data-pass x="${q.x0}" y="${q.z0}" width="${q.x1 - q.x0}" height="${q.z1 - q.z0}" fill="${E.road}" opacity="0"/>`;
  const q = VILLAGE.square;
  s += `<rect data-ob="stroke" x="${q.x0 - 0.5}" y="${q.z0 - 0.5}" width="${q.x1 - q.x0 + 1}" height="${q.z1 - q.z0 + 1}" fill="none" stroke="${mix(E.square, L.outline, 0.5)}" stroke-width="0.35"/>`;
  // the bridges: to the castle and to the camp
  for (const x of [0, 22]) s += `<g data-ob="box" data-part="bridge">${bridgeSvg(E, x - 2.3, riverY(x) - 3.1, x + 2.3, riverY(x) + 3.1)}</g>`;
  // the beds of flowers and the fountain on the square
  s += VILLAGE.beds
    .map(
      ([x, z]) =>
        `<g data-ob="box"><rect x="${x - 1.5}" y="${z - 1.5}" width="3" height="3" fill="${mix(E.tree.a, L.outline, 0.15)}" stroke="${L.outline}" stroke-width="0.22"/><path d="M${x - 0.8} ${z - 0.6}h0.4M${x + 0.4} ${z + 0.2}h0.4M${x - 0.3} ${z + 0.8}h0.4" stroke="${L.flower2}" stroke-width="0.5"/><path d="M${x + 0.2} ${z - 0.9}h0.4M${x - 0.9} ${z + 0.4}h0.4" stroke="${L.flower}" stroke-width="0.5"/></g>`,
    )
    .join("");
  s += `<g data-ob="box"><rect x="-3" y="8" width="6" height="6" rx="0.6" fill="${E.terrace}" stroke="${L.outline}" stroke-width="0.35"/><rect x="-2.2" y="8.8" width="4.4" height="4.4" rx="0.4" fill="${E.water}" stroke="${mix(E.water, L.outline, 0.5)}" stroke-width="0.2"/><circle cx="0" cy="11" r="1.1" fill="${E.tower}" stroke="${L.outline}" stroke-width="0.25"/><path d="M-0.9 9.7q0.9 -1.2 1.8 0" stroke="${L.foam}" stroke-width="0.25" fill="none"/></g>`;
  // the way north, to the castle
  s += `<path data-ob="box" d="M-2.6 -31.2L0 -35.2L2.6 -31.2" fill="none" stroke="${L.outline}" stroke-width="0.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  // the camp's tent
  const T = tent();
  const [tw] = sizeOf(T);
  s += `<g data-ob="box">${spriteSvg(T, VILLAGE.camp[0], VILLAGE.camp[1], 5 / tw, { o: L.outline, r: E.training, s: L.wall, S: L.wallDark, n: L.door, p: L.door, f: L.flag })}</g>`;
  const smoke: Pt[] = [];
  for (const st of V.sites) {
    const [x, z] = st.at;
    s += st.built
      ? `<g data-ob="box" data-site="${st.id}" data-floor="house-${st.id}" data-built="">${houseSvg(E, "task", x, z, SIZE.site)}</g><g data-ob="box"><path d="${icon("cat", x + 4.4, z + 2.2, 0.26)}" fill="${L.outline}"/></g>`
      : `<g data-ob="box" data-site="${st.id}" data-floor="house-${st.id}">${plotSketch(E, x, z, 3)}</g>`;
    if (st.built) smoke.push(chimneyOf("task", x, z, SIZE.site));
  }
  for (const [x, z] of V.homes) {
    s += `<g data-ob="box">${houseSvg(E, "home", x, z, SIZE.home)}</g>`;
    smoke.push(chimneyOf("home", x, z, SIZE.home));
  }
  for (const h of V.trainings) {
    const [x, z] = h.at;
    if (h.done) {
      s += `<g data-ob="box" data-floor="house-${h.id}" data-training="${h.id}" data-done="">${houseSvg(E, "training", x, z, SIZE.training)}</g>${seal(x + 4.6, z - 3.6, 1.6)}`;
      smoke.push(chimneyOf("training", x, z, SIZE.training));
    } else s += `<g data-ob="box" data-floor="house-${h.id}" data-training="${h.id}">${plotSketch(E, x, z, 3.2)}</g>`;
  }
  return { svg: s, smoke };
}
