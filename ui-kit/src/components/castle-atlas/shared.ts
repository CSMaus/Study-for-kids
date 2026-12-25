import { PLAN, TREES, VILLAGE, type Tree, around, esc, f, icon, leader, makeText, medalR, place, placed, silhouette, sparkle, sprite, star5, type AtlasRoomId, type Box, type Cand, type Pt } from "./core";
import type { EntityPaint } from "./palette";
import type { AtlasBeacon, AtlasMarkPaint, AtlasRoom, AtlasScene, AtlasWords, LegendKind } from "./types";

/** what the day and the night draw alike: the signs of the kinds of things, the signs on the margin, where the beacons and the hero stand, the notes on the margins and their leaders, the list of a phone */

export const roomsOf = (scene: AtlasScene): Map<AtlasRoomId, AtlasRoom> => new Map(scene.rooms.map((r) => [r.id, r]));

/** where the beacon of a room stands, and the hero when it is in that room: the vestibule has its own place, the others stand left of their picture */
export function markPoint(id: AtlasRoomId): Pt {
  const L = PLAN.rooms[id];
  if (L.here) return L.here;
  return [L.medal[0] - medalR(id) - 4.4, L.medal[1]];
}

/* ---------------------------------------------------------------- the signs of the kinds of things, the same on every page (EntityPaint) */

/** a house of a training (violet), of a task (yellow) or of a villager */
export const houseArt = (E: EntityPaint, x: number, y: number, px: number, fill: string): string => `<path d="${icon("house", x, y, px)}" fill="${fill}" stroke="${E.ink}" stroke-width="${f(px * 0.22)}"/>`;
/** an empty site: a dashed square */
export const plotArt = (E: EntityPaint, x: number, y: number, h: number): string =>
  `<rect x="${f(x - h)}" y="${f(y - h)}" width="${f(2 * h)}" height="${f(2 * h)}" fill="${E.plotFill}" stroke="${E.plotLine}" stroke-width="${f(h * 0.08)}" stroke-dasharray="${f(h * 0.24)} ${f(h * 0.16)}"/>`;
/** a chest: orange, red when hard; an opened one has a white star on it */
export const chestArt = (E: EntityPaint, x: number, y: number, px: number, hard: boolean, done: boolean): string =>
  `<path d="${icon("chest", x, y, px)}" fill="${hard ? E.hard : E.chest}" stroke="${E.ink}" stroke-width="${f(px * 0.3)}"/>` + (done ? `<path d="${star5(x, y + px * 0.5, px * 2.2)}" fill="${E.halo === E.ink ? E.text : E.halo}" stroke="${E.ink}" stroke-width="${f(px * 0.2)}"/>` : "");
/** the finds: a pink star of four points */
export const findsArt = (E: EntityPaint, x: number, y: number, r: number): string => `<path d="${sparkle(x, y, r, 0.3)}" fill="${E.finds}" stroke="${E.ink}" stroke-width="${f(r * 0.12)}"/>`;
/** a tree of pixels with its shade */
export const treeArt = (E: EntityPaint, t: Tree, x: number, y: number, px: number): string =>
  `<path d="${silhouette(t.map, x + px * 0.75, y + px * 0.75, px)}" fill="${E.ink}" opacity="0.4"/>${sprite(t.map, x, y, px, t.fir ? E.fir : E.tree)}`;
/** a bridge of planks over the water, along x or along z */
export function bridgeArt(E: EntityPaint, x0: number, y0: number, x1: number, y1: number, alongZ: boolean, sw: number): string {
  const n = Math.max(2, Math.round((alongZ ? y1 - y0 : x1 - x0) / (sw * 4)));
  let planks = "";
  for (let i = 1; i < n; i++) {
    const t = i / n;
    planks += alongZ ? `M${f(x0)} ${f(y0 + (y1 - y0) * t)}H${f(x1)}` : `M${f(x0 + (x1 - x0) * t)} ${f(y0)}V${f(y1)}`;
  }
  return `<rect x="${f(x0)}" y="${f(y0)}" width="${f(x1 - x0)}" height="${f(y1 - y0)}" fill="${E.wood}" stroke="${E.ink}" stroke-width="${f(sw)}"/><path d="${planks}" stroke="${E.plank}" stroke-width="${f(sw * 0.5)}" opacity="0.8"/>`;
}

/** the pin of the hero ("you are here") about its foot at (0, 0), s its scale: a drop with a round head */
export function pinPath(s: number): string {
  const r = 7 * s,
    h = 21 * s;
  return `M0 0L${f(-r * 0.8)} ${f(-h + r * 0.62)}A${f(r)} ${f(r)} 0 1 1 ${f(r * 0.8)} ${f(-h + r * 0.62)}Z`;
}
export const pinHead = (s: number): Pt => [0, -21 * s];

/** the hero as a little man of pixels (the owner's word of 23.12.2026): a round head, a body, arms and legs, in cells, his feet at the bottom middle */
const MAN = ["..###..", ".#####.", ".#####.", "..###..", "#######", "#.###.#", "#.###.#", "..###..", "..#.#..", "..#.#..", ".##.##."];
/** the cells of the little man about his feet at (0, 0), each `c` wide, as one path; `grow` widens every cell (for his dark outline) */
export function manPath(c: number, grow = 0): string {
  const w = MAN[0].length,
    h = MAN.length;
  let d = "";
  MAN.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch !== "#") return;
      const x = (i - w / 2) * c - grow,
        y = (j - h) * c - grow,
        s = c + 2 * grow;
      d += `M${f(x)} ${f(y)}h${f(s)}v${f(s)}h${f(-s)}Z`;
    }),
  );
  return d;
}
/** the middle of his head */
export const manHead = (c: number): Pt => [0, f(-MAN.length * c + 1.5 * c)];
/** the beacon about its middle: a star of four points in a diamond ring */
export const beaconStar = (s: number): string => sparkle(0, 0, 10 * s, 0.26);
export const beaconRing = (s: number): string => `M0 ${f(-12.5 * s)}L${f(12.5 * s)} 0L0 ${f(12.5 * s)}L${f(-12.5 * s)} 0Z`;

/** the signs as the margin shows them, each in a box of about 18 points about (x, y) */
export function swatch(E: EntityPaint, M: AtlasMarkPaint, kind: LegendKind, x: number, y: number): string {
  const t = `transform="translate(${f(x)} ${f(y)})"`;
  switch (kind) {
    case "hero":
      return `<g ${t}><ellipse cy="9" rx="6" ry="2" fill="${M.heroShade}" opacity="0.45"/><g transform="translate(0 9)"><path d="${pinPath(0.8)}" fill="${M.hero}" stroke="${M.heroRim}" stroke-width="1.8"/><circle cx="0" cy="${f(pinHead(0.8)[1])}" r="2.4" fill="${M.heroRim}"/></g></g>`;
    case "beacon":
      return `<g ${t}><circle r="10" fill="${M.beaconGlow}" opacity="0.3"/><path d="${beaconRing(0.72)}" fill="none" stroke="${M.beaconRim}" stroke-width="1.2"/><path d="${beaconStar(0.72)}" fill="${M.beacon}" stroke="${M.beaconRim}" stroke-width="1"/><circle r="1.8" fill="${M.beaconCore}"/></g>`;
    case "training":
      return houseArt(E, x, y, 2.1, E.training);
    case "task":
      return houseArt(E, x, y, 2.1, E.task);
    case "plot":
      return plotArt(E, x, y, 7);
    case "roomOpen":
      return `<rect x="${f(x - 9)}" y="${f(y - 6.5)}" width="18" height="13" fill="${E.roomOpen}" stroke="${E.ink}" stroke-width="1.3"/>`;
    case "roomShut":
      return `<rect x="${f(x - 9)}" y="${f(y - 6.5)}" width="18" height="13" fill="${E.roomShut}" stroke="${E.roomShutLine}" stroke-width="1.3" stroke-dasharray="2.6 1.6"/>`;
    case "chest":
      return chestArt(E, x, y, 2.1, false, false);
    case "finds":
      return findsArt(E, x, y, 8.5);
    case "road":
      return `<rect x="${f(x - 10)}" y="${f(y - 4)}" width="20" height="8" fill="${E.road}" stroke="${E.roadEdge}" stroke-width="0.7"/>`;
    case "water":
      return `<rect x="${f(x - 10)}" y="${f(y - 6)}" width="20" height="12" rx="2" fill="${E.water}" stroke="${E.waterEdge}" stroke-width="0.8"/><path d="M${f(x - 6)} ${f(y)}q2 -2 4 0t4 0t4 0" stroke="${E.ripple}" stroke-width="1" fill="none"/>`;
    case "bridge":
      return `<rect x="${f(x - 10)}" y="${f(y - 6)}" width="20" height="12" fill="${E.water}"/>${bridgeArt(E, x - 4.5, y - 8, x + 4.5, y + 8, true, 0.9)}`;
    case "trees":
      return treeArt(E, TREES[0], x, y, 2.2);

  }
}

/** a rough width of a line of text (for a box the labels keep away from, before anything is measured) */
export const roughWidth = (s: string, fs: number): number => [...s].reduce((w, c) => w + (/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af\u3000-\u9fff]/.test(c) ? fs * 0.95 : fs * 0.55), 0);

/**
 * the signs on the margin of a page: its title, then each kind with its sign and its name in a grid of `cols` columns `colW` wide, a row `rowH` high; a long name is made smaller to fit
 * (fitTexts). `text`/`soft`: the paints of the names and of the title
 */
export function legendSvg(E: EntityPaint, M: AtlasMarkPaint, w: Required<Pick<AtlasWords, "legendTitle" | "legend">>, kinds: readonly LegendKind[], x: number, y: number, cols: number, colW: number, rowH: number, fs: number): string {
  let s = `<text data-k="label" data-ob="box" data-fit="${f(cols * colW - 8)}" x="${f(x)}" y="${f(y)}" font-size="${f(fs * 1.08)}" font-weight="700" fill="${E.text}">${esc(w.legendTitle)}</text>`;
  kinds.forEach((kind, i) => {
    const cx = x + (i % cols) * colW + 10,
      cy = y + rowH * 0.95 + Math.floor(i / cols) * rowH;
    s += `<g data-legend="${kind}">${swatch(E, M, kind, cx, cy)}<text data-k="label" data-ob="box" data-fit="${f(colW - 30)}" x="${f(cx + 17)}" y="${f(cy + fs * 0.36)}" font-size="${f(fs)}" font-style="italic" fill="${E.text}">${esc(w.legend[kind])}</text></g>`;
  });
  return `<g data-part="legend">${s}</g>`;
}

/** the room the labels keep from the hero ("you are here" under its pin) and from a beacon, in points of the page */
export function markRoom(hero: Pt | null, beacons: readonly AtlasBeacon[], here: string): string {
  let s = "";
  void here;
  if (hero) s += `<rect data-ob="box" data-room-of="hero" x="${f(hero[0] - 14)}" y="${f(hero[1] - 40)}" width="28" height="44" fill="none"/>`;
  for (const b of beacons) s += `<rect data-ob="box" data-room-of="beacon" x="${f(b.at[0] - 14)}" y="${f(b.at[1] - 14)}" width="28" height="28" fill="none"/>`;
  return s;
}

/** the beacons of the castle's page: each open room that can be pressed (not the one the hero is in), and the bridge to the village when the page can set the hero down */
export function castleBeacons(scene: AtlasScene, m: { x: number; y: number; k: number }): AtlasBeacon[] {
  const at = (p: Pt): Pt => [f(m.x + p[0] * m.k), f(m.y + p[1] * m.k)];
  const out: AtlasBeacon[] = scene.rooms.filter((r) => r.pressable && !r.here).map((r) => ({ id: `room-${r.id}`, at: at(markPoint(r.id)), go: { room: r.id }, name: r.name }));
  if (scene.places) out.push({ id: "to-village", at: at([60, PLAN.bridge.y1 + 3.6]), go: { place: "village" }, name: scene.words.toVillage });
  return out;
}
/** where the hero is on the castle's page: by the room it is in */
export function castleHero(scene: AtlasScene, m: { x: number; y: number; k: number }): Pt | null {
  const here = scene.rooms.find((r) => r.here);
  const p: Pt | null = here ? markPoint(here.id) : null;
  return p ? [f(m.x + p[0] * m.k), f(m.y + p[1] * m.k)] : null;
}
/** the beacons of the village's page: the road north (to the castle), and the places of the village the hero can be taken to (the square, the sandbox, the camp) */
export function villageBeacons(scene: AtlasScene, m: { x: number; y: number; k: number }, half = 48): AtlasBeacon[] {
  if (!scene.places) return [];
  const seen = (p: Pt) => Math.abs(p[0]) < half - 1 && p[1] > -37 && p[1] < (half === 48 ? 51 : 39.5);
  return [
    { id: "to-castle", at: [f(m.x), f(m.y - 33.4 * m.k)], go: { place: "castle" }, name: scene.words.toCastle },
    ...(scene.village.spots ?? []).filter((s) => seen(s.at)).map((s) => ({ id: s.id, at: [f(m.x + s.at[0] * m.k), f(m.y + s.at[1] * m.k)] as Pt, go: { place: s.place }, name: s.name })),
  ];
}
export const villageHero = (scene: AtlasScene, m: { x: number; y: number; k: number }): Pt | null => (scene.village.hero ? [f(m.x + scene.village.hero[0] * m.k), f(m.y + scene.village.hero[1] * m.k)] : null);

/** the marks over the picture of a room: a seal for an opened chest and one for the finds found, a small chest for one still shut (red when hard) */
export function roomMarks(r: AtlasRoom, seal: (cx: number, cy: number, r: number, mark: string) => string, chest: (cx: number, cy: number, hard: boolean) => string): string {
  if (!r.open) return "";
  const [x, y] = PLAN.rooms[r.id].medal,
    rad = medalR(r.id);
  let s = "",
    k = 0;
  const at = () => [x + rad + 1.6 + k++ * 3.8, y - rad + 0.8] as const;
  if (r.chest === "done") s += seal(...at(), 1.75, "chest-open");
  if (r.chest === "shut" || r.chest === "hard") s += chest(...at(), r.chest === "hard");
  if (r.found) s += seal(...at(), 1.75, "finds");
  return s;
}

/** the places on the margins where a note of a room may stand: its own first, then any of the free corners */
const NOTE_SPOTS: Partial<Record<AtlasRoomId, Cand[]>> = {
  kitchen: [
    [45.2, -19, "end"],
    [44.5, -19, "end"],
    [26, -19, "middle"],
  ],
  library: [
    [74.4, -19, "start"],
    [74.8, -19, "start"],
    [84, -19, "middle"],
  ],
  greenhouse: [
    [-14, 108, "start"],
    [-12, 108, "start"],
    [-14, 104, "start"],
  ],
  music: [
    [131, 80, "end"],
    [131, 76, "end"],
    [131, 84, "end"],
  ],
  tower: [
    [145, 106, "end"],
    [145, 104, "end"],
    [145, 108, "end"],
  ],
  bedroom: [
    [-16, 72, "start"],
    [-16, 76, "start"],
  ],
  throne: [
    [145, 14, "end"],
    [145, 10, "end"],
  ],
};
const NOTE_POOL: Cand[] = [
  [-16, 72, "start"],
  [145, 80, "end"],
  [145, 14, "end"],
  [-16, -19, "start"],
  [145, -19, "end"],
  [-14, 108, "start"],
  [145, 106, "end"],
];

export type NoteStyle = {
  attrs: (kind: "door" | "wait", fs: number) => Record<string, string | number>;
  line: (kind: "door" | "wait") => Record<string, string | number>;
  dot: (kind: "door" | "wait", x: number, y: number) => string;
};

/** the notes of the castle: what opens a sealed door, and what still waits; a note that finds no free place, or no clean leader, is not shown */
export function castleNotes(svg: Element, g: Element, fs: number, scene: AtlasScene, style: NoteStyle): void {
  // what waits first, then the doors: when the margins are full it is the doors that go
  const notes = scene.rooms.filter((r) => r.note).sort((a, b) => (a.note?.kind === b.note?.kind ? 0 : a.note?.kind === "wait" ? -1 : 1));
  for (const r of notes) {
    const note = r.note;
    if (!note) continue;
    const el = makeText(g, note.lines, style.attrs(note.kind, fs), fs * 1.12);
    el.dataset.owner = "note-" + r.id;
    el.dataset.k = "note";
    el.dataset.ob = "box";
    if (!place(svg, el, [...(NOTE_SPOTS[r.id] ?? []), ...NOTE_POOL], 3)) {
      el.remove();
      continue;
    }
    if (!leader(svg, g, el, placed(r.id).box, r.id, style.line(note.kind), (x, y) => style.dot(note.kind, x, y))) el.remove();
  }
}

/** the places on the margins of the village where a note may stand */
const VNOTE_POOL: Cand[] = [
  [-36, 44, "start"],
  [24, 44, "middle"],
  [46, 44, "end"],
  [-46, 44, "start"],
  [-22, 46, "middle"],
  [46, -2, "end"],
  [-46, -2, "start"],
  [-46, -30, "start"],
];

/** the notes of the village: a training that still waits, a site where a house will stand */
export function villageNotes(svg: Element, g: Element, fs: number, scene: AtlasScene, style: NoteStyle): void {
  const things: { id: string; at: Pt; lines: string[]; kind: "door" | "wait" }[] = [
    ...scene.village.trainings.flatMap((t) => (t.note ? [{ id: t.id, at: t.at, lines: t.note, kind: "wait" as const }] : [])),
    ...scene.village.sites.flatMap((s) => (s.note ? [{ id: s.id, at: s.at, lines: s.note, kind: "door" as const }] : [])),
  ];
  for (const n of things) {
    const el = makeText(g, n.lines, style.attrs(n.kind, fs), fs * 1.12);
    el.dataset.owner = "note-" + n.id;
    el.dataset.k = "note";
    el.dataset.ob = "box";
    const b: Box = { x0: n.at[0] - 3.4, x1: n.at[0] + 3.4, y0: n.at[1] - 3.4, y1: n.at[1] + 3.4 };
    // first the places round the house itself, a little away from it so a short leader shows which house is meant, then farther out, then the free margins of the sheet
    const lh = fs * 1.12;
    const near = [...around(b, n.lines.length, fs, lh, 4), ...around(b, n.lines.length, fs, lh, 9)];
    // a clear margin round the note, so it never sits tight on the name of a house (ko, 24.12.2026)
    if (!place(svg, el, [...near, ...VNOTE_POOL], 7)) {
      el.remove();
      continue;
    }
    if (!leader(svg, g, el, b, "house-" + n.id, style.line(n.kind), (x, y) => style.dot(n.kind, x, y))) el.remove();
  }
}

/** the lines of the list beside the castle on a phone: what waits, then the doors, then what is done; as many as fit */
export function castleRows(scene: AtlasScene, max: number): AtlasRoom[] {
  const rank = { wait: 0, door: 1, done: 2 } as const;
  return scene.rooms
    .filter((r) => r.row)
    .sort((a, b) => rank[a.row?.kind ?? "done"] - rank[b.row?.kind ?? "done"])
    .slice(0, Math.max(0, max));
}

/** a box of the map (in its own units) as a box of the page */
export const onPage = (m: { x: number; y: number; k: number }, b: Box): Box => ({ x0: m.x + b.x0 * m.k, x1: m.x + b.x1 * m.k, y0: m.y + b.y0 * m.k, y1: m.y + b.y1 * m.k });

/** the trees of the village: none on a road, by a house, in the river, at the camp or on the square */
export function treeFree(x: number, z: number, houses: readonly Pt[]): boolean {
  const near = VILLAGE.roads.some((q) => x > q.x[0] - 3.5 && x < q.x[1] + 3.5 && z > q.z[0] - 3.5 && z < q.z[1] + 3.5) || houses.some((h) => Math.abs(h[0] - x) < 7 && Math.abs(h[1] - z) < 7);
  const ry = VILLAGE.river + 1.6 * Math.sin(x / 9) + 0.8 * Math.sin(x / 3.7);
  return !(near || Math.abs(z - ry) < 4.5 || (Math.abs(x - 22) < 9 && z < -20) || (Math.abs(x) < 13 && z > 1 && z < 21));
}
