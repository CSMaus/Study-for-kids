import { f, type Pt } from "./core";
import { treeAt, treePaints } from "./land";
import type { EntityPaint } from "./palette";
import { house, keep, mix, sizeOf, spriteSvg, tent, tower } from "./pix";

/**
 * the things of the illustrated map that the page draws in its own paths over the picture of the land (land.ts): the houses in elevation with their roofs and chimneys, the sites not built
 * yet as a pencil sketch of a house to come, the castle with its battlements, towers and flags, the bridges of planks with their rails, the tents of the camp, the sandbox, the trees by the
 * names. in the units of the map (blocks), each with what the labels keep off (data-ob) as before.
 */

/** the kinds of houses: of a training (violet roof), of a task (yellow roof), of a villager */
export type HouseKind = "training" | "task" | "home";

const housePaints = (E: EntityPaint, kind: HouseKind, lit: boolean): Record<string, string> => {
  const L = E.land;
  const roof = kind === "training" ? E.training : kind === "task" ? E.task : L.roof;
  return {
    o: L.outline,
    r: roof,
    R: mix(roof, L.outline, 0.32),
    b: mix(roof, L.foam, 0.35),
    s: L.wall,
    S: L.wallDark,
    n: L.door,
    y: lit ? L.window : mix(L.window, L.outline, 0.2),
    c: L.wallDark,
  };
};

const HOUSES = { small: house(7, 1), mid: house(9, 2), big: house(11, 3) };

/** a house centred at (x, y), `size` its width in blocks */
export function houseSvg(E: EntityPaint, kind: HouseKind, x: number, y: number, size: number, lit = true): string {
  const map = kind === "home" ? HOUSES.small : kind === "task" ? HOUSES.mid : HOUSES.big;
  const [w] = sizeOf(map);
  const px = size / w;
  // its shade on the ground, to the lower right
  return `<ellipse cx="${f(x + size * 0.18)}" cy="${f(y + (map.length / 2) * px - px * 0.4)}" rx="${f(size * 0.52)}" ry="${f(px * 1.3)}" fill="${E.land.outline}" opacity="0.28"/>${spriteSvg(map, x, y, px, housePaints(E, kind, lit))}`;
}
/** where the smoke of a house's chimney starts, for the moving smoke (Fx) */
export function chimneyOf(kind: HouseKind, x: number, y: number, size: number): Pt {
  const map = kind === "home" ? HOUSES.small : kind === "task" ? HOUSES.mid : HOUSES.big;
  const [w, h] = sizeOf(map);
  const px = size / w;
  for (let j = 0; j < h; j++) {
    const i = map[j].indexOf("c");
    if (i >= 0) return [f(x + (i + 0.5 - w / 2) * px), f(y + (j - h / 2) * px)];
  }
  return [x, y - size / 2];
}

/**
 * a site not built yet: a sketch in pencil of the house to come (its walls and roof in light strokes that overshoot at the corners, as a draughtsman's lines do), four pegs at its
 * corners with a string between them, and a few hatching strokes. `h` its half size in blocks
 */
export function plotSketch(E: EntityPaint, x: number, y: number, h: number): string {
  const L = E.land;
  const sw = f(h * 0.07);
  const x0 = x - h * 0.62,
    x1 = x + h * 0.62,
    yb = y + h * 0.55,
    ye = y - h * 0.05,
    yt = y - h * 0.68;
  const o = h * 0.12;
  const lines = [
    // the walls, each stroke a little past its corner
    `M${f(x0 - o)} ${f(yb)}H${f(x1 + o)}`,
    `M${f(x0)} ${f(yb + o)}V${f(ye - o)}`,
    `M${f(x1)} ${f(yb + o)}V${f(ye - o)}`,
    `M${f(x0 - o)} ${f(ye)}H${f(x1 + o)}`,
    // the roof
    `M${f(x0 - o * 1.4)} ${f(ye + o * 0.5)}L${f(x)} ${f(yt)}L${f(x1 + o * 1.4)} ${f(ye + o * 0.5)}`,
    // the door
    `M${f(x - h * 0.14)} ${f(yb)}V${f(y + h * 0.18)}H${f(x + h * 0.14)}V${f(yb)}`,
  ].join("");
  const hatch = [0, 1, 2, 3]
    .map((i) => {
      const a = x0 + h * 0.12 + i * h * 0.12;
      return `M${f(a)} ${f(ye + h * 0.12)}l${f(h * 0.2)} ${f(h * 0.2)}`;
    })
    .join("");
  const pegs: Pt[] = [
    [x - h, y + h * 0.85],
    [x + h, y + h * 0.85],
    [x - h, y - h * 0.1],
    [x + h, y - h * 0.1],
  ];
  return `<g>
    <path d="M${pegs.map((p) => p.map(f).join(" ")).join("L")}" fill="none" stroke="${L.pencil}" stroke-width="${f(h * 0.035)}" stroke-dasharray="${f(h * 0.1)} ${f(h * 0.08)}" opacity="0.6"/>
    ${pegs.map(([px, py]) => `<path d="M${f(px)} ${f(py - h * 0.16)}V${f(py + h * 0.06)}" stroke="${L.door}" stroke-width="${f(h * 0.08)}" stroke-linecap="round"/>`).join("")}
    <path d="${lines}" fill="none" stroke="${L.pencil}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>
    <path d="${hatch}" fill="none" stroke="${L.pencil}" stroke-width="${f(h * 0.04)}" stroke-linecap="round" opacity="0.55"/>
  </g>`;
}

/** a bridge of planks over the water (along z), with its rails and posts in ink */
export function bridgeSvg(E: EntityPaint, x0: number, y0: number, x1: number, y1: number): string {
  const L = E.land;
  const w = x1 - x0,
    sw = Math.max(0.12, w * 0.07);
  const n = Math.max(3, Math.round((y1 - y0) / (w * 0.22)));
  let planks = "";
  for (let i = 1; i < n; i++) planks += `M${f(x0 + sw)} ${f(y0 + ((y1 - y0) * i) / n)}H${f(x1 - sw)}`;
  const posts = [y0, (y0 + y1) / 2, y1].flatMap((y) => [
    [x0, y],
    [x1, y],
  ]);
  return `<rect x="${f(x0 + w * 0.12)}" y="${f(y0 + w * 0.1)}" width="${f(w)}" height="${f(y1 - y0)}" fill="${L.outline}" opacity="0.25"/>
    <rect x="${f(x0)}" y="${f(y0)}" width="${f(w)}" height="${f(y1 - y0)}" fill="${E.wood}" stroke="${L.outline}" stroke-width="${f(sw)}"/>
    <path d="${planks}" stroke="${mix(E.wood, L.outline, 0.45)}" stroke-width="${f(sw * 0.55)}"/>
    <path d="M${f(x0 + sw * 0.4)} ${f(y0)}V${f(y1)}M${f(x1 - sw * 0.4)} ${f(y0)}V${f(y1)}" stroke="${mix(E.wood, L.outline, 0.6)}" stroke-width="${f(sw * 1.3)}"/>
    ${posts.map(([x, y]) => `<rect x="${f(x - sw)}" y="${f(y - sw)}" width="${f(sw * 2)}" height="${f(sw * 2)}" fill="${L.outline}"/>`).join("")}`;
}

/** the tents of the camp in its yard, with a little fence; the box of the yard is what the labels keep off */
export function campSvg(E: EntityPaint, x0: number, y0: number, x1: number, y1: number): string {
  const L = E.land;
  const map = tent();
  const [w] = sizeOf(map);
  const size = Math.min(x1 - x0, y1 - y0) * 0.55;
  const px = size / w;
  const paints = { o: L.outline, r: E.training, s: L.wall, S: L.wallDark, n: L.door, p: L.door, f: L.flag };
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  const fence = `M${f(x0)} ${f(y0)}H${f(x1)}V${f(y1)}H${f(x0)}Z`;
  return `<rect x="${f(x0)}" y="${f(y0)}" width="${f(x1 - x0)}" height="${f(y1 - y0)}" fill="${E.camp}" opacity="0.7"/>
    <path d="${fence}" fill="none" stroke="${L.door}" stroke-width="${f(px * 0.7)}" stroke-dasharray="${f(px * 1.2)} ${f(px * 0.8)}"/>
    ${spriteSvg(map, cx - size * 0.28, cy, px, paints)}${spriteSvg(map, cx + size * 0.34, cy + size * 0.18, px * 0.78, paints)}`;
}

/** a plot of the sandbox: sand in a frame of boards, a few grains, a little heap */
export function sandSvg(E: EntityPaint, x0: number, y0: number, x1: number, y1: number): string {
  const L = E.land;
  const w = x1 - x0,
    sw = Math.max(0.15, w * 0.08);
  let grains = "";
  for (let i = 0; i < 6; i++) grains += `M${f(x0 + w * (0.2 + ((i * 37) % 60) / 100))} ${f(y0 + (y1 - y0) * (0.25 + ((i * 53) % 55) / 100))}h${f(sw * 0.6)}`;
  return `<rect x="${f(x0)}" y="${f(y0)}" width="${f(w)}" height="${f(y1 - y0)}" fill="${E.sand}" stroke="${mix(E.wood, L.outline, 0.3)}" stroke-width="${f(sw)}"/>
    <path d="${grains}" stroke="${E.sandEdge}" stroke-width="${f(sw * 0.6)}"/>
    <path d="M${f(x0 + w * 0.55)} ${f(y1 - sw * 1.2)}q${f(w * 0.15)} ${f(-w * 0.3)} ${f(w * 0.3)} 0Z" fill="${mix(E.sand, E.sandEdge, 0.4)}" stroke="${L.outline}" stroke-width="${f(sw * 0.4)}"/>`;
}

const TOWER = tower(5, 5),
  TOWER_S = tower(4, 4, false),
  KEEP = keep();

/** the castle on the whole map: its terrace of stone, its court, its walls with battlements, its towers in elevation with roofs and flags, its keep in the middle */
export function castleSvg(
  E: EntityPaint,
  terrace: { x0: number; x1: number; z0: number; z1: number },
  court: { x0: number; x1: number; z0: number; z1: number },
  towers: { at: Pt; r: number }[],
  at: Pt,
): { svg: string; flags: Pt[] } {
  const L = E.land;
  const stone = E.tower,
    stoneD = mix(E.tower, L.outline, 0.3);
  const wall = Math.max(0.9, (court.x1 - court.x0) * 0.05);
  let s = `<rect x="${f(terrace.x0 + 0.8)}" y="${f(terrace.z0 + 0.8)}" width="${f(terrace.x1 - terrace.x0)}" height="${f(terrace.z1 - terrace.z0)}" fill="${L.outline}" opacity="0.3"/>
    <rect data-place="castle" x="${f(terrace.x0)}" y="${f(terrace.z0)}" width="${f(terrace.x1 - terrace.x0)}" height="${f(terrace.z1 - terrace.z0)}" fill="${E.terrace}" stroke="${L.outline}" stroke-width="${f(wall * 0.35)}"/>`;
  // the stones of the terrace: rows of short strokes
  let stones = "";
  for (let z = terrace.z0 + 1.2; z < terrace.z1 - 0.4; z += 1.6)
    for (let x = terrace.x0 + 0.6 + ((Math.round(z * 10) % 2) * 0.9); x < terrace.x1 - 0.8; x += 1.8) stones += `M${f(x)} ${f(z)}h${f(0.9)}`;
  s += `<path d="${stones}" stroke="${stoneD}" stroke-width="${f(wall * 0.12)}" opacity="0.55"/>`;
  // the court is the floor the castle's name may be written on (world.ts `worldLabels`), as on an old map
  s += `<rect data-ob="fill" data-floor="castle-court" x="${f(court.x0)}" y="${f(court.z0)}" width="${f(court.x1 - court.x0)}" height="${f(court.z1 - court.z0)}" fill="${E.court}"/>`;
  // the walls: a band of stone round the court, battlements on its outer side, hatched shade on its south and east
  const { x0, x1, z0, z1 } = court;
  s += `<path d="M${f(x0)} ${f(z0)}H${f(x1)}V${f(z1)}H${f(x0)}Z" fill="none" stroke="${stone}" stroke-width="${f(wall)}"/>`;
  let merlons = "";
  const m = wall * 0.7;
  for (let x = x0; x < x1 - m; x += m * 2) merlons += `M${f(x)} ${f(z0 - wall / 2 - m * 0.6)}h${f(m)}v${f(m * 0.6)}h${f(-m)}zM${f(x)} ${f(z1 + wall / 2)}h${f(m)}v${f(m * 0.6)}h${f(-m)}z`;
  for (let z = z0; z < z1 - m; z += m * 2) merlons += `M${f(x0 - wall / 2 - m * 0.6)} ${f(z)}h${f(m * 0.6)}v${f(m)}h${f(-m * 0.6)}zM${f(x1 + wall / 2)} ${f(z)}h${f(m * 0.6)}v${f(m)}h${f(-m * 0.6)}z`;
  s += `<path d="${merlons}" fill="${stone}" stroke="${L.outline}" stroke-width="${f(wall * 0.18)}"/>`;
  s += `<path d="M${f(x0 - wall / 2)} ${f(z0 - wall / 2)}H${f(x1 + wall / 2)}V${f(z1 + wall / 2)}H${f(x0 - wall / 2)}Z" fill="none" stroke="${L.outline}" stroke-width="${f(wall * 0.3)}"/>
    <path d="M${f(x0 + wall / 2)} ${f(z0 + wall / 2)}H${f(x1 - wall / 2)}V${f(z1 - wall / 2)}H${f(x0 + wall / 2)}Z" fill="none" stroke="${L.outline}" stroke-width="${f(wall * 0.2)}"/>`;
  let hatch = "";
  for (let x = x0; x < x1; x += wall * 0.45) hatch += `M${f(x)} ${f(z1 + wall * 0.05)}l${f(wall * 0.4)} ${f(wall * 0.4)}`;
  for (let z = z0; z < z1; z += wall * 0.45) hatch += `M${f(x1 + wall * 0.05)} ${f(z)}l${f(wall * 0.4)} ${f(wall * 0.4)}`;
  s += `<path d="${hatch}" stroke="${stoneD}" stroke-width="${f(wall * 0.1)}"/>`;
  const paints = { o: L.outline, r: E.roof, R: mix(E.roof, L.outline, 0.35), s: stone, S: stoneD, n: L.door, p: L.door, f: L.flag, y: L.window };
  const flags: Pt[] = [];
  // the towers, back row first, each standing on its own place with its foot there
  for (const t of [...towers].sort((a, b) => a.at[1] - b.at[1])) {
    const big = t.r > 2.4;
    const map = big ? TOWER : TOWER_S;
    const [w, h] = sizeOf(map);
    const size = t.r * 2.6;
    const px = size / w;
    const cy = t.at[1] - (h / 2) * px + t.r * 0.6;
    s += `<ellipse cx="${f(t.at[0])}" cy="${f(t.at[1] + t.r * 0.4)}" rx="${f(t.r * 1.1)}" ry="${f(t.r * 0.55)}" fill="${stone}" stroke="${L.outline}" stroke-width="${f(px * 0.6)}"/>`;
    s += spriteSvg(map, t.at[0], cy, px, paints);
    if (big) flags.push([f(t.at[0] + px * 1.5), f(cy - (h / 2) * px + px * 1.5)]);
  }
  // the keep
  const [kw, kh] = sizeOf(KEEP);
  const size = (court.x1 - court.x0) * 0.5;
  const px = size / kw;
  s += `<ellipse cx="${f(at[0] + size * 0.12)}" cy="${f(at[1] + (kh / 2) * px - px)}" rx="${f(size * 0.5)}" ry="${f(px * 1.6)}" fill="${L.outline}" opacity="0.3"/>${spriteSvg(KEEP, at[0], at[1], px, paints)}`;
  for (let i = 0; i < kw; i++) if (KEEP[0][i] === "f" && KEEP[0][i - 1] === "p") flags.push([f(at[0] + (i + 0.5 - kw / 2) * px), f(at[1] - (kh / 2) * px + px * 0.5)]);
  return { svg: s, flags };
}

/** a tree by a name, in paths (it leaves from under the labels); its foot at (x, z), px the size of a cell */
export function treeSvg(E: EntityPaint, x: number, z: number, depth: number, px: number): string {
  const t = treeAt(x, z, depth);
  const [w, h] = sizeOf(t.map);
  return `<ellipse cx="${f(x + w * px * 0.22)}" cy="${f(z)}" rx="${f(w * px * 0.5)}" ry="${f(px * 1.3)}" fill="${E.land.outline}" opacity="0.28"/>${spriteSvg(t.map, x, z - (h / 2) * px + px / 2, px, treePaints(E, t))}`;
}
