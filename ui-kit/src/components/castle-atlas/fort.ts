import { PLAN, cellsPath, f, outlinePath, placed, rng, type Pt } from "./core";
import type { EntityPaint } from "./palette";
import { mix } from "./pix";
import { treeSvg } from "./sketch";
import type { AtlasScene } from "./types";

/**
 * the dress of the castle's plan (the coordinator's word of 24.12.2026: "the castle and its rooms not like plates of buttons"): the same by day and by night in their paints, laid in by the
 * look's own plan (day.ts, night.ts castleStatic) at its places: a lawn round the moat with a ragged inked edge, tufts and trees; waves and glints on the moat; flagstones in the court;
 * battlements on the walls with hatched shade inside them; pointed roofs on the towers with pennants; floors of boards or tiles in the open rooms with the shade of their walls. in units
 * of the plan; the ornaments are data-deco (they leave from under the labels).
 */

const M = PLAN.moat,
  Q = PLAN.court,
  I = PLAN.island;

/** the lawn round the moat and the island, its edge winding and inked, with tufts and a few trees at its corners (under the water and the walls) */
export function apron(E: EntityPaint): string {
  const L = E.land;
  const r = rng(23);
  const pad = 5.5;
  const x0 = M.x0 - pad,
    x1 = M.x1 + pad,
    y0 = M.y0 - pad,
    y1 = M.y1 + pad + 4;
  // the edge: round the box with its corners rounded, every point pushed in or out a little
  const pts: Pt[] = [];
  const rr = 9;
  const run = (ax: number, ay: number, bx: number, by: number) => {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 2.2);
    for (let i = 0; i < n; i++) pts.push([ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n]);
  };
  const arc = (cx: number, cy: number, a0: number) => {
    for (let i = 0; i < 5; i++) {
      const a = a0 + (i / 5) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
  };
  run(x0 + rr, y0, x1 - rr, y0);
  arc(x1 - rr, y0 + rr, -Math.PI / 2);
  // the island's bulge on the east side
  run(x1, y0 + rr, x1, I.cy - I.r - 4);
  for (let i = 0; i <= 12; i++) {
    const a = -Math.PI / 2 + (i / 12) * Math.PI;
    pts.push([I.cx + Math.cos(a) * (I.r + pad), I.cy + Math.sin(a) * (I.r + pad)]);
  }
  run(x1, I.cy + I.r + 4, x1, y1 - rr);
  arc(x1 - rr, y1 - rr, 0);
  run(x1 - rr, y1, x0 + rr, y1);
  arc(x0 + rr, y1 - rr, Math.PI / 2);
  run(x0, y1 - rr, x0, y0 + rr);
  arc(x0 + rr, y0 + rr, Math.PI);
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  const wob = pts.map(([x, y]) => {
    const d = Math.hypot(x - cx, y - cy) || 1,
      k = (r() - 0.5) * 1.3;
    return [x + ((x - cx) / d) * k, y + ((y - cy) / d) * k] as Pt;
  });
  const d = "M" + wob.map((p) => p.map(f).join(" ")).join("L") + "Z";
  let s = `<path d="${d}" fill="${E.grass}"/>`;
  // the tufts of grass: little v strokes, darker
  let tufts = "";
  for (let i = 0; i < 70; i++) {
    const x = x0 + r() * (x1 - x0),
      y = y0 + r() * (y1 - y0);
    const inMoat = x > M.x0 - 1 && x < M.x1 + 1 && y > M.y0 - 1 && y < M.y1 + 1;
    const inIsle = Math.hypot(x - I.cx, y - I.cy) < I.r + 1;
    if (inMoat || inIsle) continue;
    tufts += `M${f(x - 0.5)} ${f(y - 0.6)}L${f(x)} ${f(y)}L${f(x + 0.5)} ${f(y - 0.7)}`;
  }
  s += `<path data-deco d="${tufts}" fill="none" stroke="${L.tuft}" stroke-width="0.25" stroke-linecap="round"/>`;
  // the edge in ink, of uneven weight: drawn twice, the second a little off
  s += `<path d="${d}" fill="none" stroke="${L.outline}" stroke-width="0.55" stroke-linejoin="round" opacity="0.85"/><path d="${d}" fill="none" stroke="${L.outline}" stroke-width="0.25" opacity="0.45" transform="translate(0.35 0.4)"/>`;
  // trees at its corners, from the back row to the front
  const trees: Pt[] = [
    [x0 + 2.5, y0 + 3.5],
    [x0 + 5.5, y0 + 2.6],
    [x1 - 3, y0 + 3.2],
    [x0 + 2.4, y1 - 2.6],
    [x0 + 5.8, y1 - 1.8],
    [x1 - 2.6, y1 - 2.2],
    [x1 - 6, y1 - 1.6],
  ];
  for (const [x, y] of trees.sort((a, b) => a[1] - b[1])) s += `<g data-deco>${treeSvg(E, x, y, 0.5, 0.42)}</g>`;
  return s;
}

/** waves on the moat: little arcs in rows along it and glints of light, ornaments */
export function moatWaves(E: EntityPaint): string {
  const L = E.land;
  const r = rng(31);
  let d = "",
    g = "";
  const arcAt = (x: number, y: number) => `M${f(x)} ${f(y)}q0.6 0.5 1.2 0t1.2 0`;
  const bands: [number, number, number, number][] = [
    [M.x0 + 1, M.y0 + 1.2, M.x1 - 1, M.y0 + 5.2],
    [M.x0 + 1, Q.y1 + 2.2, M.x1 - 1, M.y1 - 1],
    [M.x0 + 0.8, M.y0 + 6, Q.x0 - 2, M.y1 - 6],
    [Q.x1 + 2, M.y0 + 6, M.x1 - 0.8, M.y1 - 6],
  ];
  for (const [ax, ay, bx, by] of bands)
    for (let i = 0; i < ((bx - ax) * (by - ay)) / 7; i++) {
      const x = ax + r() * (bx - ax - 2.4),
        y = ay + r() * (by - ay);
      if (x > PLAN.bridge.x0 - 3 && x < PLAN.bridge.x1 + 1 && y > Q.y1) continue;
      if (y > PLAN.passWest.y0 - 1.5 && y < PLAN.passWest.y1 + 1.5 && (x < Q.x0 || x > Q.x1)) continue;
      if (r() < 0.82) d += arcAt(x, y);
      else g += `M${f(x)} ${f(y)}h0.5`;
    }
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2,
      rad = I.r - 1.6 - r() * 1.2;
    d += arcAt(I.cx + Math.cos(a) * rad - 1.2, I.cy + Math.sin(a) * rad);
  }
  return `<path data-deco d="${d}" fill="none" stroke="${mix(E.water, L.outline, 0.4)}" stroke-width="0.22" stroke-linecap="round" opacity="0.9"/>
    <path data-deco d="${g}" stroke="${L.foam}" stroke-width="0.45" stroke-linecap="round"/>`;
}

/** flagstones over the court (under the rooms), and the shade the north and west walls cast into it, hatched */
export function courtStones(E: EntityPaint, id: string): string {
  const L = E.land;
  const line = mix(E.court, L.outline, 0.4);
  let hatch = "";
  for (let x = Q.x0 + 1; x < Q.x1; x += 1.1) hatch += `M${f(x)} ${f(Q.y0 + 0.6)}l1.4 1.4`;
  for (let y = Q.y0 + 1; y < Q.y1; y += 1.1) hatch += `M${f(Q.x0 + 0.6)} ${f(y)}l1.4 1.4`;
  return `<defs><pattern id="flags${id}" width="6" height="4" patternUnits="userSpaceOnUse"><path d="M0 0H6M0 2H6M0 4H6M1.5 0V2M4.5 2V4" fill="none" stroke="${line}" stroke-width="0.14"/></pattern></defs>
    <rect x="${Q.x0}" y="${Q.y0}" width="${Q.x1 - Q.x0}" height="${Q.y1 - Q.y0}" fill="url(#flags${id})" opacity="0.5"/>
    <path d="${hatch}" stroke="${L.outline}" stroke-width="0.2" opacity="0.35"/>`;
}

/** the battlements on the outer side of the walls, between the towers */
export function battlements(E: EntityPaint, wall: number): string {
  const L = E.land;
  const m = 1.3,
    o = wall / 2;
  let d = "";
  const skip = (x: number) => (x > PLAN.gate.x0 - 6 && x < PLAN.gate.x1 + 6) || false;
  for (let x = Q.x0 + 5.5; x < Q.x1 - 6; x += m * 2) {
    d += `M${f(x)} ${f(Q.y0 - o - m * 0.7)}h${m}v${f(m * 0.7)}h${-m}z`;
    if (!skip(x)) d += `M${f(x)} ${f(Q.y1 + o)}h${m}v${f(m * 0.7)}h${-m}z`;
  }
  for (let y = Q.y0 + 5.5; y < Q.y1 - 6; y += m * 2) {
    if (y > PLAN.passWest.y0 - 1.5 && y < PLAN.passWest.y1 + 1) continue;
    d += `M${f(Q.x0 - o - m * 0.7)} ${f(y)}h${f(m * 0.7)}v${m}h${f(-m * 0.7)}z`;
    d += `M${f(Q.x1 + o)} ${f(y)}h${f(m * 0.7)}v${m}h${f(-m * 0.7)}z`;
  }
  return `<path d="${d}" fill="${E.tower}" stroke="${L.outline}" stroke-width="0.22"/>`;
}

/** a pointed roof on a round tower seen from above: its slates in wedges, light and shaded, a finial and a pennant */
export function towerRoof(E: EntityPaint, x: number, y: number, r: number, flag: boolean): string {
  const L = E.land;
  const n = 10;
  let light = "",
    dark = "";
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2,
      a1 = ((i + 1) / n) * Math.PI * 2;
    const p = `M${f(x)} ${f(y)}L${f(x + Math.cos(a0) * r)} ${f(y + Math.sin(a0) * r)}L${f(x + Math.cos(a1) * r)} ${f(y + Math.sin(a1) * r)}Z`;
    // the light comes from the upper left: the wedges facing it are light
    const mid = (a0 + a1) / 2;
    if (Math.cos(mid - Math.PI * 1.25) > 0) light += p;
    else dark += p;
  }
  const pen = flag ? `<path d="M${f(x)} ${f(y)}V${f(y - r * 1.5)}" stroke="${L.door}" stroke-width="${f(r * 0.09)}"/><path d="M${f(x)} ${f(y - r * 1.5)}l${f(r * 0.8)} ${f(r * 0.2)}l${f(-r * 0.8)} ${f(r * 0.25)}z" fill="${L.flag}" stroke="${L.outline}" stroke-width="${f(r * 0.05)}"/>` : "";
  return `<path d="${light}" fill="${E.roof}"/><path d="${dark}" fill="${mix(E.roof, L.outline, 0.35)}"/>
    <circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="none" stroke="${L.outline}" stroke-width="${f(r * 0.08)}"/>
    <circle cx="${f(x)}" cy="${f(y)}" r="${f(r * 0.16)}" fill="${L.flag}" stroke="${L.outline}" stroke-width="${f(r * 0.04)}"/>${pen}`;
}

/** the floors of the open rooms: boards or tiles by the room, and the shade of their walls inside their edge */
export function floors(E: EntityPaint, scene: AtlasScene, id: string): string {
  const L = E.land;
  const line = L.outline;
  let s = `<defs>
    <pattern id="boards${id}" width="6" height="1.4" patternUnits="userSpaceOnUse"><path d="M0 1.4H6M2 0V1.4" fill="none" stroke="${line}" stroke-width="0.1"/></pattern>
    <pattern id="tiles${id}" width="2.4" height="2.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0H2.4V2.4" fill="none" stroke="${line}" stroke-width="0.1"/></pattern>`;
  const open = scene.rooms.filter((r) => r.open);
  for (const r of open) s += `<clipPath id="room${id}${r.id}"><path d="${cellsPath(placed(r.id))}"/></clipPath>`;
  s += "</defs>";
  for (const r of open) {
    const p = placed(r.id);
    const tiles = r.id === "throne" || r.id === "vestibule" || r.id === "greenhouse" || r.id === "nest";
    s += `<g clip-path="url(#room${id}${r.id})"><path d="${cellsPath(p)}" fill="url(#${tiles ? "tiles" : "boards"}${id})" opacity="0.32"/><path d="${outlinePath(p)}" stroke="${line}" stroke-width="1.6" fill="none" opacity="0.2"/><path d="${outlinePath(p)}" stroke="${line}" stroke-width="0.7" fill="none" opacity="0.18" transform="translate(0.35 0.35)"/></g>`;
  }
  return s;
}
