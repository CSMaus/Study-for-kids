import { ATLAS_ROOM_IDS, ICONS, PLAN, pickTree, type Tree, VILLAGE, around, bandUnder, cellsPath, clearDeco, esc, f, fitTexts, icon, linkRuns, makeText, medalR, outlinePath, place, placed, riverY, rng, roomLabels, silhouette, sparkle, sprite, star5, wavyCircle, type AtlasRoomId, type Box, type Pt } from "./core";
import { NIGHT as C, NIGHT_BOOK, NIGHT_ENT, NIGHT_FOG, NIGHT_MARKS, ROOM_LIGHT } from "./palette";
import { mountainFinish, mountainPageOf, worldFinish, worldPageOf } from "./world";
import { villageArt } from "./village";
import { apron, battlements, courtStones, floors, moatWaves, towerRoof } from "./fort";
import { castleBeacons, castleHero, castleNotes, castleRows, markRoom, roomMarks, roomsOf, treeFree, villageBeacons, villageHero, villageNotes, type NoteStyle } from "./shared";
import type { AtlasKind, AtlasLook, AtlasPage, AtlasScene } from "./types";

/** the star atlas, by night (sketch A, approved 23.12.2026): the parchment's language of flat fills and thick outlines, in the colours of the night */

function defs(id: string): string {
  return `<defs>
    <radialGradient id="paper${id}" cx="50%" cy="40%" r="78%"><stop offset="0" stop-color="${C.paper0}"/><stop offset="0.6" stop-color="${C.paper1}"/><stop offset="1" stop-color="${C.paper2}"/></radialGradient>
    <linearGradient id="gutterL${id}" x1="1" x2="0"><stop offset="0" stop-color="${C.black}" stop-opacity="0.5"/><stop offset="0.1" stop-color="${C.black}" stop-opacity="0"/></linearGradient>
    <linearGradient id="gutterR${id}" x1="0" x2="1"><stop offset="0" stop-color="${C.black}" stop-opacity="0.5"/><stop offset="0.1" stop-color="${C.black}" stop-opacity="0"/></linearGradient>
    <filter id="haze${id}" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="24"/></filter>
    <filter id="halo${id}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter>
    <filter id="glowP${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.2"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <pattern id="lawn${id}" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M4 0H0V4" fill="none" stroke="${C.grassLine}" stroke-width="0.18"/></pattern>
  </defs>`;
}

/** the page: the blue of the night, stars (ornaments: they leave from under the labels), a frame of gold */
function paper(W: number, H: number, id: string, side: "left" | "right" | "single", seed: number): string {
  const r = rng(seed);
  let stars = "";
  for (let i = 0; i < (W * H) / 1900; i++) {
    const x = 22 + r() * (W - 44),
      y = 22 + r() * (H - 44),
      s = r();
    stars +=
      s > 0.94
        ? `<path data-deco d="${sparkle(x, y, 2 + r() * 2)}" fill="${C.star}" opacity="${f(0.35 + r() * 0.35)}"/>`
        : `<circle data-deco cx="${f(x)}" cy="${f(y)}" r="${f(0.4 + s * 0.8)}" fill="${C.dust}" opacity="${f(0.2 + r() * 0.4)}"/>`;
  }
  const m = 14,
    m2 = 20,
    rx = side === "single" ? 18 : 6;
  const corner = (x: number, y: number, sx: number, sy: number) => {
    const p: Pt[] = [
      [x + sx * 10, y + sy * 30],
      [x + sx * 20, y + sy * 16],
      [x + sx * 34, y + sy * 9],
    ];
    return `<g data-ob="box"><path d="M${p.map((q) => q.join(" ")).join("L")}" stroke="${C.border}" stroke-width="0.8" fill="none" stroke-dasharray="1 3" stroke-linecap="round" opacity="0.8"/>
      ${p.map((q, i) => `<path d="${sparkle(q[0], q[1], i === 1 ? 4.5 : 2.8)}" fill="${C.star}"/>`).join("")}</g>`;
  };
  return `<rect width="${W}" height="${H}" fill="url(#paper${id})" rx="${rx}"/>
    <ellipse cx="${W * 0.5}" cy="${H * 0.3}" rx="${W * 0.55}" ry="${H * 0.08}" fill="${C.haze}" opacity="0.18" filter="url(#haze${id})" transform="rotate(-18 ${W / 2} ${H * 0.3})"/>
    ${stars}
    <rect data-ob="stroke" x="${m}" y="${m}" width="${W - 2 * m}" height="${H - 2 * m}" rx="4" fill="none" stroke="${C.gold}" stroke-width="1.6"/>
    <rect data-ob="stroke" x="${m2}" y="${m2}" width="${W - 2 * m2}" height="${H - 2 * m2}" rx="2" fill="none" stroke="${C.border}" stroke-width="0.6" opacity="0.55"/>
    ${corner(m2, m2, 1, 1)}${corner(W - m2, m2, -1, 1)}${corner(m2, H - m2, 1, -1)}${corner(W - m2, H - m2, -1, -1)}
    ${side === "left" ? `<rect width="${W}" height="${H}" fill="url(#gutterL${id})"/>` : side === "right" ? `<rect width="${W}" height="${H}" fill="url(#gutterR${id})"/>` : ""}`;
}

/* the pages draw no corners and no bookmarks of their own (the owner's word of 23.12.2026): the leaf is turned by the book itself, by its corners, a swipe, the keys and the tabs */

/* ---------------------------------------------------------------- the castle */

function seal(cx: number, cy: number, r: number, mark = ""): string {
  return `<g data-ob="box"${mark ? ` data-mark="${mark}"` : ""}><path d="${wavyCircle(cx, cy, r, 9, 0.12)}" fill="${C.wax}" stroke="${C.ink}" stroke-width="${r * 0.16}"/>
    <path d="${star5(cx, cy, r * 0.58)}" fill="${C.seal}"/></g>`;
}
const chestMark = (cx: number, cy: number, hard: boolean) => `<g data-ob="box" data-mark="chest"${hard ? ' data-hard=""' : ""}><path d="${icon("chest", cx, cy, 0.42)}" fill="${hard ? C.hard : C.noteChest}" stroke="${C.ink}" stroke-width="0.12"/></g>`;

function castleStatic(scene: AtlasScene, id: string): string {
  const q = PLAN.court,
    w = PLAN.moat,
    isl = PLAN.island,
    b = PLAN.bridge;
  const rooms = roomsOf(scene);
  const shown = (r: AtlasRoomId) => rooms.has(r);
  const open = (r: AtlasRoomId) => rooms.get(r)?.open === true;
  let s = apron(NIGHT_ENT);
  // the water: its edges first (the outer half of them is seen), then the water itself, and ripples
  s += `<rect data-ob="stroke" data-pass x="${w.x0}" y="${w.y0}" width="${w.x1 - w.x0}" height="${w.y1 - w.y0}" rx="${w.rx}" fill="none" stroke="${C.waterEdge}" stroke-width="1.4"/>
    <circle data-ob="stroke" data-pass cx="${isl.cx}" cy="${isl.cy}" r="${isl.r}" fill="none" stroke="${C.waterEdge}" stroke-width="1.4"/>
    <rect x="${w.x0}" y="${w.y0}" width="${w.x1 - w.x0}" height="${w.y1 - w.y0}" rx="${w.rx}" fill="${C.water}"/>
    <circle cx="${isl.cx}" cy="${isl.cy}" r="${isl.r}" fill="${C.water}"/>`;
  const ripple = (x: number, y: number) => `<path data-deco d="M${x} ${y}q0.9 -0.7 1.8 0t1.8 0" stroke="${C.ripple}" stroke-width="0.3" fill="none" opacity="0.75"/>`;
  for (let x = 20; x < 100; x += 9)
    if (Math.abs(x + 1.8 - 60) > 12) {
      s += ripple(x, 0.4);
      s += ripple(x + 3, 95.8);
    }
  for (let y = 10; y < 90; y += 10)
    if (Math.abs(y - 44) > 5) {
      s += ripple(10.6, y);
      s += ripple(105.6, y);
    }
  s += moatWaves(NIGHT_ENT);
  s += `<circle cx="${isl.cx}" cy="${isl.cy}" r="${isl.r - 3.4}" fill="${C.grass}" stroke="${C.gardenEdge}" stroke-width="0.5" stroke-opacity="0.5"/>`;
  // the court and the walls
  s += `<rect x="${q.x0}" y="${q.y0}" width="${q.x1 - q.x0}" height="${q.y1 - q.y0}" fill="${C.grass}"/>${courtStones(NIGHT_ENT, id)}
    <rect x="${q.x0}" y="${q.y0}" width="${q.x1 - q.x0}" height="${q.y1 - q.y0}" fill="none" stroke="${C.ink}" stroke-width="3.4"/>
    <rect data-ob="stroke" data-pass x="${q.x0}" y="${q.y0}" width="${q.x1 - q.x0}" height="${q.y1 - q.y0}" fill="none" stroke="${C.stone}" stroke-width="1.8"/>
    <rect x="${q.x0 + 1.6}" y="${q.y0 + 1.6}" width="${q.x1 - q.x0 - 3.2}" height="${q.y1 - q.y0 - 3.2}" fill="none" stroke="${C.stone}" stroke-width="0.25" opacity="0.45"/>${battlements(NIGHT_ENT, 3.4)}`;
  // the gate and the bridge over the moat
  s += `<rect data-ob="fill" x="${PLAN.gate.x0}" y="${q.y1 - 1.6}" width="${PLAN.gate.x1 - PLAN.gate.x0}" height="3.2" fill="${C.gate}" stroke="${C.stone}" stroke-width="0.5"/>
    <rect data-ob="both" data-part="bridge" x="${b.x0}" y="${b.y0}" width="${b.x1 - b.x0}" height="${b.y1 - b.y0}" fill="${C.wood}" stroke="${C.ink}" stroke-width="1.1"/>
    <rect x="${b.x0}" y="${b.y0}" width="${b.x1 - b.x0}" height="${b.y1 - b.y0}" fill="none" stroke="${C.woodEdge}" stroke-width="0.45"/>
    ${[...Array(7)].map((_, i) => `<path d="M${b.x0 + 0.4} ${f(b.y0 + 1.7 + i * 1.75)}H${b.x1 - 0.4}" stroke="${C.plank}" stroke-width="0.3"/>`).join("")}`;
  // the covered ways to the greenhouse and to the island
  for (const [p, room] of [
    [PLAN.passWest, "greenhouse"],
    [PLAN.passEast, "tower"],
  ] as const) {
    if (!shown(room)) continue;
    s += `<rect data-ob="both" x="${p.x0}" y="${p.y0}" width="${f(p.x1 - p.x0)}" height="${f(p.y1 - p.y0)}" fill="${C.wood}" stroke="${C.ink}" stroke-width="0.9"/>
      <rect x="${p.x0}" y="${p.y0}" width="${f(p.x1 - p.x0)}" height="${f(p.y1 - p.y0)}" fill="none" stroke="${C.woodEdge}" stroke-width="0.4"/>
      ${[...Array(Math.floor((p.x1 - p.x0) / 1.6))].map((_, i) => `<path d="M${f(p.x0 + 1.2 + i * 1.6)} ${f(p.y0 + 0.4)}V${f(p.y1 - 0.4)}" stroke="${C.plank}" stroke-width="0.28"/>`).join("")}`;
  }
  // the towers at the corners and by the gate
  for (const [x, y] of PLAN.corners)
    s += `<g data-ob="box"><circle cx="${x}" cy="${y}" r="4.8" fill="${C.tower}" stroke="${C.ink}" stroke-width="1.6"/><circle cx="${x}" cy="${y}" r="4.8" fill="none" stroke="${C.stone}" stroke-width="0.9"/>${towerRoof(NIGHT_ENT, x, y, 3.4, true)}</g>`;
  for (const [x, y] of PLAN.gateTowers)
    s += `<g data-ob="box"><circle cx="${x}" cy="${y}" r="3.1" fill="${C.tower}" stroke="${C.ink}" stroke-width="1.3"/><circle cx="${x}" cy="${y}" r="3.1" fill="none" stroke="${C.stone}" stroke-width="0.75"/>${towerRoof(NIGHT_ENT, x, y, 2, false)}</g>`;
  for (const [x, y] of PLAN.gardens)
    s += `<g data-ob="box"><circle cx="${x}" cy="${y}" r="2.9" fill="${C.garden}" stroke="${C.gardenEdge}" stroke-width="0.35" stroke-dasharray="0.7 0.5"/><circle cx="${x}" cy="${y}" r="1" fill="${C.pool}" stroke="${C.cream}" stroke-width="0.25"/></g>`;
  // the ways of the doors
  for (const l of linkRuns(shown, open)) {
    s += l.lit
      ? `<path d="${l.d}" stroke="${C.ink}" stroke-width="1.7" fill="none" opacity="0.55" stroke-linejoin="round"/><path data-ob="stroke" data-door="${l.a}-${l.b}" d="${l.d}" stroke="${C.lit}" stroke-width="0.8" fill="none" stroke-dasharray="1.6 1.1" stroke-linejoin="round"/>`
      : `<path data-ob="stroke" data-door="${l.a}-${l.b}" d="${l.d}" stroke="${C.lilacDim}" stroke-width="0.6" fill="none" stroke-dasharray="0.9 1.1" stroke-linejoin="round"/>`;
  }
  // the rooms: an open one glows with an even fill of its colour, a sealed one is dark with a dashed outline
  for (const r of scene.rooms) {
    const p = placed(r.id);
    const col = ROOM_LIGHT[r.id];
    if (r.open) {
      s += `<path d="${cellsPath(p)}" fill="${col}" opacity="0.45" filter="url(#halo${id})"/>
        <path data-ob="fill" data-floor="${r.id}" d="${cellsPath(p)}" fill="${col}"/>
        <path d="${cellsPath(p, 0)}" fill="${C.white}" opacity="0.12"/>
        <path d="${outlinePath(p)}" stroke="${C.ink}" stroke-width="1.6" fill="none" stroke-linecap="square" opacity="0.7"/>
        <path data-ob="stroke" data-floor="${r.id}" d="${outlinePath(p)}" stroke="${C.cream}" stroke-width="0.8" fill="none" stroke-linecap="square"/>`;
    } else {
      s += `<path data-ob="fill" data-floor="${r.id}" d="${cellsPath(p)}" fill="${C.sealed}"/>
        <path data-ob="stroke" data-floor="${r.id}" d="${outlinePath(p)}" stroke="${C.lilac}" stroke-width="0.75" fill="none" stroke-dasharray="1.3 0.9"/>`;
    }
  }
  s += floors(NIGHT_ENT, scene, id);
  // the round pictures of the rooms
  for (const r of scene.rooms) {
    const p = placed(r.id),
      [x, y] = p.L.medal,
      rad = medalR(r.id);
    s += r.open
      ? `<g data-ob="box"><circle cx="${x}" cy="${y}" r="${rad}" fill="${C.cream}" stroke="${C.ink}" stroke-width="0.7"/><path d="${icon(p.icon, x, y, rad * 0.21)}" fill="${C.ink}"/></g>`
      : `<g data-ob="box"><circle cx="${x}" cy="${y}" r="${rad}" fill="${C.sealRim}" stroke="${C.lilac}" stroke-width="0.5" stroke-dasharray="0.8 0.6"/><path d="${icon(p.icon, x, y, rad * 0.21)}" fill="${C.lilac}"/></g>`;
  }
  for (const r of scene.rooms) s += roomMarks(r, seal, chestMark);
  return s;
}

const noteStyle: NoteStyle = {
  attrs: (kind, fs) => ({ "font-size": f(fs), "font-style": "italic", "font-weight": 600, fill: kind === "wait" ? C.noteChest : C.noteSeal, stroke: C.ink, "stroke-width": f(fs * 0.22), "paint-order": "stroke" }),
  line: (kind) => ({ stroke: kind === "wait" ? C.noteChest : C.noteSeal, "stroke-width": 0.45, "stroke-dasharray": "1.3 0.9", fill: "none" }),
  dot: (kind, x, y) => `<circle cx="${f(x)}" cy="${f(y)}" r="0.75" fill="${kind === "wait" ? C.noteChest : C.noteSeal}" stroke="${C.ink}" stroke-width="0.2"/>`,
};

/** the labels of the rooms and "to the village": by the one rule (under the room in the middle, else over it, right, left), with room from everything */
function castleLabels(svg: Element, g: Element, fs: number, scene: AtlasScene): void {
  const rooms = roomsOf(scene);
  roomLabels(svg, {
    g,
    fs,
    lh: fs * 1.05,
    gap: fs * 0.45,
    pad: 3,
    ids: scene.rooms.map((r) => r.id),
    boxOf: (p) => {
      // the island with its ring of water, and a little air round it, so the name stands clear of the ring
      const k = PLAN.island.r + 2.2;
      return p.id === "tower" ? { pref: p.box.pref, x0: PLAN.island.cx - k, x1: PLAN.island.cx + k, y0: PLAN.island.cy - k, y1: PLAN.island.cy + k } : p.box;
    },
    names: (id) => {
      const r = rooms.get(id);
      const name = r?.name ?? "";
      const v = [[name]];
      if (name.includes(" ")) v.push(name.split(" "));
      if (r && r.short !== name) v.push([r.short]);
      return v;
    },
    attrs: (id, inside) => {
      const open = rooms.get(id)?.open;
      return {
        "font-size": f(fs),
        "font-weight": open ? 700 : 600,
        "font-style": open ? null : "italic",
        fill: inside ? C.ink : open ? C.cream : C.lilac,
        stroke: inside ? null : C.ink,
        "stroke-width": inside ? null : f(fs * 0.28),
        "stroke-linejoin": "round",
        "paint-order": "stroke",
      };
    },
  });
  const t = makeText(g, [scene.words.toVillage], { "font-size": f(fs * 0.85), "font-style": "italic", "font-weight": 600, fill: C.cream, stroke: C.ink, "stroke-width": f(fs * 0.24), "paint-order": "stroke" });
  place(svg, t, [
    [PLAN.bridge.x1 + 1.6, PLAN.bridge.y1 - 1.2, "start"],
    [60, PLAN.bridge.y1 + fs * 0.95, "middle"],
    [PLAN.bridge.x0 - 1.6, PLAN.bridge.y1 - 1.2, "end"],
  ]);
}

/** the constellation of the open rooms: each open room lights a star of its colour */
function constellation(scene: AtlasScene, x0: number, y: number, step: number, scale: number, id: string): string {
  const open = new Set(scene.rooms.filter((r) => r.open).map((r) => r.id));
  const pts: Pt[] = ATLAS_ROOM_IDS.map((_, i) => [x0 + i * step, y + Math.sin(i * 1.9) * 6 * scale]);
  const on = pts.filter((_, i) => open.has(ATLAS_ROOM_IDS[i]));
  let s = on.length > 1 ? `<path d="M${on.map((p) => p.map(f).join(" ")).join("L")}" stroke="${C.gold}" stroke-width="0.9" stroke-dasharray="1 3" stroke-linecap="round" fill="none" opacity="0.9"/>` : "";
  ATLAS_ROOM_IDS.forEach((rid, i) => {
    const [x, yy] = pts[i];
    s += open.has(rid)
      ? `<path d="${sparkle(x, yy, 10 * scale, 0.14)}" fill="${ROOM_LIGHT[rid]}" filter="url(#glowP${id})"/><circle cx="${f(x)}" cy="${f(yy)}" r="${2 * scale}" fill="${C.medal}"/>`
      : `<path d="${sparkle(x, yy, 6.5 * scale, 0.2)}" fill="none" stroke="${C.lilacDim}" stroke-width="0.8"/>`;
  });
  return `<g data-ob="box" data-part="constellation">${s}</g>`;
}

function legend(scene: AtlasScene, x: number, y: number): string {
  const it = (dx: number, art: string, t: string) =>
    `<g transform="translate(${f(x + dx)} ${f(y)})">${art}<text data-k="label" data-ob="box" x="13" y="4.5" font-size="14" font-style="italic" fill="${C.soft}">${esc(t)}</text></g>`;
  const w = scene.words;
  return (
    it(0, `<rect x="-7" y="-6" width="14" height="11" fill="${C.legendOpen}" stroke="${C.cream}" stroke-width="1.2"/>`, w.legendOpen) +
    it(100, `<rect x="-7" y="-6" width="14" height="11" fill="${C.sealed}" stroke="${C.lilac}" stroke-width="1.2" stroke-dasharray="2.4 1.6"/>`, w.legendSealed) +
    it(222, `<path d="M-9 0H9" stroke="${C.lit}" stroke-width="2" stroke-dasharray="3 2"/>`, w.legendDoor) +
    it(300, `<path d="${wavyCircle(0, 0, 7, 9, 0.12)}" fill="${C.wax}" stroke="${C.ink}" stroke-width="1"/><path d="${star5(0, 0, 4)}" fill="${C.seal}"/>`, w.legendSeal)
  );
}

/* ---------------------------------------------------------------- the village */

function villageStatic(scene: AtlasScene, id: string, half = 48): string {
  const V = scene.village,
    r = rng(11);
  let river = `M${-half} ${f(riverY(-half))}`;
  for (let x = -half + 1; x <= half; x++) river += `L${x} ${f(riverY(x))}`;
  let s = `<rect x="-50" y="-40" width="100" height="94" fill="${C.grass}"/><rect x="-50" y="-40" width="100" height="94" fill="url(#lawn${id})" opacity="0.6"/>`;
  s += `<path data-ob="stroke" data-pass d="${river}" stroke="${C.waterEdge}" stroke-width="4.4" fill="none"/><path d="${river}" stroke="${C.water}" stroke-width="3.2" fill="none"/>`;
  for (let x = -44; x < 46; x += 8) if (Math.abs(x) > 4 && Math.abs(x - 22) > 4) s += `<path data-deco d="M${x} ${f(riverY(x))}q0.8 -0.6 1.6 0" stroke="${C.ripple}" stroke-width="0.25" fill="none" opacity="0.7"/>`;
  for (const q of VILLAGE.roads)
    s += `<rect data-ob="fill" data-pass x="${q.x[0] - 0.5}" y="${q.z[0] - 0.5}" width="${q.x[1] - q.x[0] + 1}" height="${q.z[1] - q.z[0] + 1}" fill="${C.road}" stroke="${C.roadEdge}" stroke-width="0.25"/>`;
  // the bridges: to the castle and to the camp
  const bridge = (x: number) => `<g data-ob="box" data-part="bridge"><rect x="${x - 2.4}" y="${f(riverY(x) - 3.2)}" width="4.8" height="6.4" fill="${C.wood}" stroke="${C.ink}" stroke-width="0.6"/><rect x="${x - 2.4}" y="${f(riverY(x) - 3.2)}" width="4.8" height="6.4" fill="none" stroke="${C.woodEdge}" stroke-width="0.25"/>
    ${[...Array(4)].map((_, i) => `<path d="M${x - 2.1} ${f(riverY(x) - 1.9 + i * 1.3)}H${x + 2.1}" stroke="${C.plank}" stroke-width="0.22"/>`).join("")}</g>`;
  s += bridge(0) + bridge(22);
  const q = VILLAGE.square;
  s += `<rect data-ob="stroke" x="${q.x0 - 0.5}" y="${q.z0 - 0.5}" width="${q.x1 - q.x0 + 1}" height="${q.z1 - q.z0 + 1}" fill="${C.square}" stroke="${C.squareEdge}" stroke-width="0.5"/>
    ${VILLAGE.beds.map(([x, z]) => `<rect data-ob="box" x="${x - 1.5}" y="${z - 1.5}" width="3" height="3" fill="${C.garden}" stroke="${C.gardenEdge}" stroke-width="0.25"/>`).join("")}
    <g data-ob="box"><rect x="-3" y="8" width="6" height="6" fill="${C.water}" stroke="${C.waterEdge}" stroke-width="0.4"/><circle cx="0" cy="11" r="1.1" fill="${C.cream}"/></g>`;
  s += `<path data-ob="box" d="M-2.6 -31.2L0 -35.2L2.6 -31.2" fill="none" stroke="${C.cream}" stroke-width="0.6"/>`;
  s += `<g data-ob="box">${sprite(ICONS.tent, VILLAGE.camp[0], VILLAGE.camp[1], 0.62, { "#": C.site })}</g>`;
  for (const st of V.sites) {
    const [x, z] = st.at;
    s += st.built
      ? `<g data-ob="box" data-site="${st.id}" data-floor="house-${st.id}" data-built=""><path d="${icon("house", x + 0.35, z + 0.35, 0.62)}" fill="${C.ink}" opacity="0.7"/><path d="${icon("house", x, z, 0.62)}" fill="${C.site}"/></g>
         <g data-ob="box"><path d="${icon("cat", x + 4.4, z + 2.2, 0.26)}" fill="${C.cream}"/></g>`
      : `<rect data-ob="box" data-site="${st.id}" data-floor="house-${st.id}" x="${x - 3.3}" y="${z - 3.3}" width="6.6" height="6.6" fill="${C.sealed}" stroke="${C.lilac}" stroke-width="0.35" stroke-dasharray="0.8 0.5"/>`;
  }
  for (const [x, z] of V.homes) s += `<g data-ob="box"><path d="${icon("house", x + 0.3, z + 0.3, 0.45)}" fill="${C.ink}" opacity="0.6"/><path d="${icon("house", x, z, 0.45)}" fill="${C.home}"/></g>`;
  for (const h of V.trainings) {
    const [x, z] = h.at;
    s += h.done
      ? `<circle cx="${x}" cy="${z}" r="4.4" fill="${C.built}" opacity="0.35" filter="url(#halo${id})"/><g data-ob="box" data-floor="house-${h.id}" data-training="${h.id}" data-done=""><path d="${icon("house", x + 0.4, z + 0.4, 0.72)}" fill="${C.ink}"/><path d="${icon("house", x, z, 0.72)}" fill="${C.built}"/></g>${seal(x + 4.4, z - 3.4, 1.6)}`
      : `<g data-ob="box" data-floor="house-${h.id}" data-training="${h.id}"><path d="${icon("house", x, z, 0.72)}" fill="${C.sealed}" stroke="${C.lilac}" stroke-width="0.2"/></g>`;
  }
  // the trees (ornaments): of pixels, the mixed wood, drawn from the back row to the front
  const houses = [...V.trainings.map((h) => h.at), ...V.homes, ...V.sites.map((t) => t.at)];
  const trees: { x: number; z: number; t: Tree }[] = [];
  for (let i = 0; i < 110; i++) {
    const x = -46 + r() * 92,
      z = -36 + r() * 86;
    const t = pickTree(r());
    if (treeFree(x, z, houses)) trees.push({ x, z, t });
  }
  for (const { x, z, t } of trees.sort((a, b) => a.z - b.z))
    s += `<g data-deco><path d="${silhouette(t.map, x + 0.3, z + 0.3, 0.42)}" fill="${C.ink}" opacity="0.55"/>${sprite(t.map, x, z, 0.42, t.fir ? C.fir : C.tree)}</g>`;
  return s;
}

function villageLabels(svg: Element, g: Element, fs: number, phone: boolean, scene: AtlasScene): void {
  const V = scene.village;
  const at = (fill: string, size: number, extra: Record<string, string | number> = {}) => ({ "font-size": f(size), "font-weight": 700, fill, stroke: C.ink, "stroke-width": f(size * 0.28), "paint-order": "stroke", ...extra });
  const put = (lines: string[], attrs: Record<string, string | number>, b: Box, gapK = 0.45) => {
    const size = Number(attrs["font-size"]);
    const variants = [lines];
    if (lines.length === 1 && lines[0].includes(" ")) {
      const w = lines[0].split(" ");
      variants.push([w[0], w.slice(1).join(" ")]);
    }
    for (const v of variants) {
      const el = makeText(g, v, attrs, size * 1.05);
      if (place(svg, el, around(b, v.length, size, size * 1.05, size * gapK))) return el;
      el.remove();
    }
    const el = makeText(g, lines, attrs, size * 1.05);
    place(svg, el, around(b, lines.length, size, size * 1.05, size * gapK));
    return el;
  };
  for (const h of V.trainings) {
    const [x, z] = h.at,
      k = h.done ? 3.35 : 3.1;
    put([h.name], at(h.done ? C.cream : C.lilac, fs, h.done ? {} : { "font-style": "italic" }), { x0: x - k, x1: x + k, y0: z - k, y1: z + k }, 0.25);
  }
  for (const st of V.sites) {
    if (!st.name) continue;
    const [x, z] = st.at;
    put([st.name], at(st.built ? C.cream : C.lilac, fs * 0.8, { "font-style": "italic", "font-weight": 600 }), { x0: x - 3.4, x1: x + 3.4, y0: z - 3.4, y1: z + 3.4 });
  }
  // the camp and the way to the castle stand in the wood: on a strip of the night's ink, so they are read over the trees
  bandUnder(put([phone ? scene.words.campShort : scene.words.camp], at(C.cream, fs * 0.85, { "font-weight": 600 }), { x0: 19.4, x1: 24.6, y0: -29.6, y1: -24.4 }), C.ink, 0.72);
  bandUnder(put([scene.words.toCastle], at(C.cream, fs * 0.85, { "font-style": "italic", "font-weight": 600 }), { x0: -2.6, x1: 2.6, y0: -35.2, y1: -31.2 }), C.ink, 0.72);
  const sq = makeText(g, [scene.words.square], at(C.squareWord, fs * (phone ? 0.68 : 0.75), { "font-style": "italic", "font-weight": 600 }));
  place(
    svg,
    sq,
    [
      [0, 18.2, "middle"],
      [0, 17.7, "middle"],
      [0, 17.3, "middle"],
      [0, 6.4, "middle"],
      [0, 5.9, "middle"],
    ],
    2,
  );
}

/* ---------------------------------------------------------------- the pages */

const CASTLE_X = [-19, 145];
const title = (W: number, big: string, small: string) => `<g text-anchor="middle">
      <text data-k="label" data-ob="box" x="${W / 2}" y="66" font-size="36" font-weight="700" fill="${C.cream}" letter-spacing="1.5">${esc(big)}</text>
      <path d="M${W / 2 - 150} 80H${W / 2 - 14}M${W / 2 + 14} 80H${W / 2 + 150}" stroke="${C.gold}" stroke-width="0.9"/><path d="${sparkle(W / 2, 80, 7)}" fill="${C.pink}"/>
      <text data-k="label" data-ob="box" x="${W / 2}" y="103" font-size="17" font-style="italic" fill="${C.soft}">${esc(small)}</text>
    </g>`;

function castlePage(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "nc";
  const y0 = -26,
    y1 = 122,
    k = Math.min((W - 64) / (CASTLE_X[1] - CASTLE_X[0]), 500 / (y1 - y0));
  const map = { x: W / 2 - ((CASTLE_X[0] + CASTLE_X[1]) / 2) * k, y: 122 - y0 * k, k };
  const bottom = 122 + (y1 - y0) * k;
  const w = scene.words;
  const hero = castleHero(scene, map),
    beacons = castleBeacons(scene, map);
  const empty = scene.rooms.length === 0 ? `<text data-k="label" data-ob="box" x="${W / 2}" y="${f(map.y + 48 * k)}" text-anchor="middle" font-size="20" font-style="italic" fill="${C.cream}">${esc(w.empty)}</text>` : "";
  return {
    map,
    hot: [],
    hero,
    beacons,
    inner: `${defs(id)}${paper(W, H, id, "right", 7)}${title(W, w.title, w.castleAbout)}
    <g class="map" transform="translate(${f(map.x)} ${f(map.y)}) scale(${f(k)})">${castleStatic(scene, id)}</g>${empty}${markRoom(hero, beacons, w.here)}
    ${constellation(scene, W / 2 - 4 * 30, bottom + 22, 30, 1, id)}
    <text data-k="label" data-ob="box" x="${W / 2}" y="${f(bottom + 58)}" text-anchor="middle" font-size="17" font-weight="600" fill="${C.cream}">${esc(w.castleCount + " · " + w.seals)}</text>
    ${legend(scene, W / 2 - 172, bottom + 86)}`,
  };
}

function villagePage(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "nv",
    vw = 96,
    vh = 90,
    k = (W - 64) / vw,
    top = 124;
  const map = { x: W / 2, y: top + 38 * k, k };
  const hero = villageHero(scene, map),
    beacons = villageBeacons(scene, map);
  const V = villageArt(NIGHT_ENT, scene, 48, (x, y, r) => seal(x, y, r), () => villageStatic(scene, id));
  return {
    map,
    hot: [],
    hero,
    beacons,
    live: { smoke: V.smoke.map(([x, z]) => [f(map.x + x * k), f(map.y + z * k)]), flags: [] },
    inner: `${defs(id)}
    <defs><clipPath id="vclip${id}"><rect x="-48" y="-38" width="${vw}" height="${vh}"/></clipPath></defs>
    ${paper(W, H, id, "left", 21)}${title(W, w(scene).villageTab, w(scene).villageAbout)}
    <g class="map" transform="translate(${f(map.x)} ${f(map.y)}) scale(${f(k)})"><g clip-path="url(#vclip${id})">${V.svg}</g></g>
    <rect data-ob="stroke" x="${f(W / 2 - 48 * k)}" y="${top}" width="${f(vw * k)}" height="${f(vh * k)}" fill="none" stroke="${C.gold}" stroke-width="1.4"/>${markRoom(hero, beacons, w(scene).here)}
    <text data-k="label" data-ob="box" x="${W / 2}" y="${f(top + vh * k + 40)}" text-anchor="middle" font-size="17" font-weight="600" fill="${C.cream}">${esc(w(scene).villageCount)}</text>`,
  };
}
const w = (scene: AtlasScene) => scene.words;

/** the soft edge of the map on a phone: the map fades into the page, and between it and the list is the light shade of a spine instead of a frame */
/** how wide the soft edge of a map on a phone is, where it fades into the page */
const FADE = 34;
function softEdge(id: string, x: number, y: number, wd: number, h: number, fade = 52): string {
  return `<defs>
    <linearGradient id="softG${id}" gradientUnits="userSpaceOnUse" x1="${f(x + wd - fade - 4)}" x2="${f(x + wd - 4)}" y1="0" y2="0"><stop offset="0" stop-color="${C.white}"/><stop offset="1" stop-color="${C.black}"/></linearGradient>
    <linearGradient id="softT${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${y}" y2="${f(y + h)}"><stop offset="0" stop-color="${C.black}"/><stop offset="0.03" stop-color="${C.white}"/><stop offset="0.97" stop-color="${C.white}"/><stop offset="1" stop-color="${C.black}"/></linearGradient>
    <mask id="soft${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${f(x + wd + 10)}" height="${f(y + h + 10)}"><rect x="0" y="0" width="${f(x + wd + 10)}" height="${f(y + h + 10)}" fill="url(#softG${id})"/></mask>
    <mask id="softV${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${f(x + wd + 10)}" height="${f(y + h + 10)}"><rect x="0" y="0" width="${f(x + wd + 10)}" height="${f(y + h + 10)}" fill="url(#softT${id})"/></mask>
    <linearGradient id="spine${id}" x1="0" x2="1"><stop offset="0" stop-color="${C.shade}" stop-opacity="0"/><stop offset="0.6" stop-color="${C.shade}" stop-opacity="0.3"/><stop offset="1" stop-color="${C.shade}" stop-opacity="0"/></linearGradient>
  </defs>`;
}

/* a phone held sideways: the map on the left the whole height, on the right the title and the list */

/** the whole map on a wide screen: one map over the whole spread, both pages, across the spine; only its beacons are pressed (a press on the map takes nowhere and shows nothing nearer) */
function worldPage(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "nw";
  const P = worldPageOf(NIGHT_ENT, scene, { x0: 34, x1: W - 34, y0: 118, y1: H - 30 });
  return {
    map: P.map,
    hot: [],
    hero: P.hero,
    beacons: P.beacons,
    fog: P.fog,
    live: P.live,
    over: P.over,
    inner: `${defs(id)}${paper(W, H, id, "single", 3)}${title(W, scene.words.worldTab, scene.words.worldAbout)}${P.art}${markRoom(P.hero, P.beacons, scene.words.here)}`,
  };
}

/** the whole map on a phone: the world over the whole page; the title small in the corner by the cross */
function phoneWorld(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "npw";
  const w = scene.words;
  const P = worldPageOf(NIGHT_ENT, scene, { x0: 10, x1: W - 10, y0: 52, y1: H - 8 });
  return {
    map: P.map,
    hot: [],
    hero: P.hero,
    beacons: P.beacons,
    fog: P.fog,
    live: P.live,
    over: P.over,
    inner: `${defs(id)}${paper(W, H, id, "single", 3)}${P.art}${markRoom(P.hero, P.beacons, w.here)}
    <text data-k="label" data-ob="box" x="58" y="32" font-size="18" font-weight="700" fill="${C.cream}" letter-spacing="1">${esc(w.worldTab)}</text>`,
  };
}

/** the mountain of the dragons over the whole spread, as the whole map is laid, with the old map's words under its name */
function mountainPage(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "nm";
  const { art, ...P } = mountainPageOf(NIGHT_ENT, scene, { x0: 34, x1: W - 34, y0: 118, y1: H - 30 });
  return { ...P, inner: `${defs(id)}${paper(W, H, id, "single", 3)}${title(W, scene.words.mountain ?? "", scene.words.dragons ?? "")}${art}${markRoom(P.hero, P.beacons, scene.words.here)}` };
}
function phoneMountain(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "npm";
  const { art, ...P } = mountainPageOf(NIGHT_ENT, scene, { x0: 10, x1: W - 10, y0: 52, y1: H - 8 });
  return {
    ...P,
    inner: `${defs(id)}${paper(W, H, id, "single", 3)}${art}${markRoom(P.hero, P.beacons, scene.words.here)}
    <text data-k="label" data-ob="box" x="58" y="32" font-size="18" font-weight="700" fill="${C.cream}" letter-spacing="1">${esc(scene.words.mountain ?? "")}</text>`,
  };
}
function phoneRow(x: number, y: number, art: string, name: string, note: string, nameCol: string, noteCol: string, fit: number): string {
  // a long name or note (the door of the greenhouse in English) is narrowed to the width left beside the map, not run past the page
  return `<g transform="translate(${f(x)} ${f(y)})">${art}
    <text data-k="label" data-ob="box" data-fit="${f(fit)}" x="20" y="-2" font-size="15" font-weight="700" fill="${nameCol}">${esc(name)}</text>
    <text data-k="label" data-ob="box" data-fit="${f(fit)}" x="20" y="15" font-size="13.5" font-style="italic" fill="${noteCol}">${esc(note)}</text></g>`;
}
const roomArt = (id: AtlasRoomId, on: boolean) =>
  on
    ? `<circle r="12" fill="${ROOM_LIGHT[id]}" stroke="${C.cream}" stroke-width="1.4"/><circle r="8" fill="${C.cream}"/><path d="${icon(placed(id).icon, 0, 0, 1.7)}" fill="${C.ink}"/>`
    : `<circle r="12" fill="${C.sealed}" stroke="${C.lilac}" stroke-width="1.3" stroke-dasharray="3 2"/><path d="${icon(placed(id).icon, 0, 0, 2.2)}" fill="${C.lilac}"/>`;

function phoneCastle(W: number, H: number, scene: AtlasScene): AtlasPage {
  // the map ends a little beyond the island of the tower, so the list beside it stands apart
  const PX = [-23, 148];
  const id = "npc",
    y0 = -6,
    y1 = 112,
    // the plan keeps clear of the frames of the page at its top (the nest touched them, 24.12.2026)
    k = (H - 44) / (y1 - y0),
    mapW = (PX[1] - PX[0]) * k;
  const map = { x: 14 - PX[0] * k, y: 32 - y0 * k, k };
  const colX = 14 + mapW + 14;
  const rows = castleRows(scene, Math.floor((H - 130 - 70) / 37) + 1);
  const hero = castleHero(scene, map),
    beacons = castleBeacons(scene, map);
  let s = `${defs(id)}${paper(W, H, id, "single", 7)}
    <g class="map" transform="translate(${f(map.x)} ${f(map.y)}) scale(${f(k)})">${castleStatic(scene, id)}</g>${markRoom(hero, beacons, scene.words.here)}
    <text data-k="label" data-ob="box" data-fit="${f(W - 60 - colX)}" x="${f(colX)}" y="70" font-size="27" font-weight="700" fill="${C.cream}" letter-spacing="1">${esc(scene.words.title)}</text>
    <text data-k="label" data-ob="box" data-fit="${f(W - 24 - colX)}" x="${f(colX)}" y="93" font-size="15" font-style="italic" fill="${C.soft}">${esc(scene.words.castleCount + " · " + scene.words.seals)}</text>
    <path d="M${f(colX)} 106H${W - 30}" stroke="${C.gold}" stroke-width="0.7" opacity="0.7"/>`;
  if (scene.rooms.length === 0) s += `<text data-k="label" data-ob="box" x="${f(colX)}" y="134" font-size="15" font-style="italic" fill="${C.soft}">${esc(scene.words.empty)}</text>`;
  rows.forEach((r, i) => (s += phoneRow(colX + 13, 130 + i * 37, roomArt(r.id, r.open), r.short, r.row?.text ?? "", r.open ? C.cream : C.lilac, r.row?.kind === "wait" ? C.noteChest : C.soft, W - 24 - (colX + 13) - 20)));
  return { map, hot: [], inner: s, hero, beacons };
}

function phoneVillage(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "npv",
    vw = 86,
    vh = 78,
    // the whole village (86 blocks) stands clear of the soft edge where the map fades into the page; the land goes on under the fade (the houses on the right, their names, the
    // field and the bridge sank into it, 24.12.2026)
    k0 = (H - 28) / vh,
    k = (vw * k0 - FADE) / vw,
    mapW = vw * k0,
    colX = 14 + mapW + 18,
    top = 14 + ((H - 28) - vh * k) / 2,
    half = Math.min(48, 43 + FADE / k);
  const map = { x: 14 + 43 * k, y: top + 38 * k, k };
  const hero = villageHero(scene, map),
    beacons = villageBeacons(scene, map, 43);
  const V = villageArt(NIGHT_ENT, scene, half, (x, y, r) => seal(x, y, r), () => villageStatic(scene, id, half));
  let s = `${defs(id)}
    <defs><clipPath id="vclip${id}"><rect x="-43" y="-38" width="${f(43 + half)}" height="${vh}"/></clipPath></defs>
    ${paper(W, H, id, "single", 21)}
    ${softEdge(id, 14, top, mapW, vh * k, FADE - 4)}
    <g mask="url(#soft${id})"><g mask="url(#softV${id})"><g class="map" transform="translate(${f(map.x)} ${f(map.y)}) scale(${f(k)})"><g clip-path="url(#vclip${id})">${V.svg}</g></g></g></g>
    <rect data-ob="stroke" data-seen="" x="14" y="${f(top)}" width="${f(vw * k)}" height="${f(vh * k)}" fill="none" stroke="transparent" stroke-width="1"/>
    <rect x="${f(14 + mapW - FADE)}" y="${f(top)}" width="${FADE + 14}" height="${f(vh * k)}" fill="url(#spine${id})"/>${markRoom(hero, beacons, scene.words.here)}
    <text data-k="label" data-ob="box" data-fit="${f(W - 40 - colX)}" x="${f(colX)}" y="70" font-size="27" font-weight="700" fill="${C.cream}" letter-spacing="1">${esc(scene.words.villageTab)}</text>
    <text data-k="label" data-ob="box" data-fit="${f(W - 24 - colX)}" x="${f(colX)}" y="93" font-size="15" font-style="italic" fill="${C.soft}">${esc(scene.words.villageCount)}</text>
    <path d="M${f(colX)} 106H${W - 30}" stroke="${C.gold}" stroke-width="0.7" opacity="0.7"/>`;
  const art = (col: string, dashed: boolean, ic: "house" | "tent" = "house") =>
    `<circle r="12" fill="${dashed ? C.sealed : col}" stroke="${dashed ? col : C.cream}" stroke-width="1.3" ${dashed ? 'stroke-dasharray="3 2"' : ""}/><path d="${icon(ic, 0, 0, dashed ? 2.2 : 1.9)}" fill="${dashed ? col : C.ink}"/>`;
  scene.village.trainings.forEach((h, i) => {
    s += phoneRow(colX + 13, 134 + i * 38, art(h.done ? C.built : C.lilac, !h.done), h.name, h.row, h.done ? C.cream : C.lilac, h.done ? C.soft : C.noteChest, W - 24 - (colX + 13) - 20);
  });
  s += phoneRow(colX + 13, 134 + scene.village.trainings.length * 38, art(C.site, false, "tent"), scene.words.camp, scene.words.campRow, C.cream, C.soft, W - 24 - (colX + 13) - 20);
  return { map, hot: [], inner: s, hero, beacons, live: { smoke: V.smoke.filter(([x]) => Math.abs(x) < 40).map(([x, z]) => [f(map.x + x * k), f(map.y + z * k)]), flags: [] } };
}

function finish(svg: SVGSVGElement, kind: AtlasKind, k: number, phone: boolean, scene: AtlasScene): void {
  fitTexts(svg);
  const g = svg.querySelector("g.map");
  if (!g) return;
  const lab = document.createElementNS("http://www.w3.org/2000/svg", "g");
  lab.setAttribute("data-part", "labels");
  g.appendChild(lab);
  const px = (p: number) => p / k;
  if (kind === "world") worldFinish(svg, lab, px(phone ? 12.5 : 14), scene, NIGHT_ENT, phone);
  else if (kind === "mountain") mountainFinish(svg, lab, px(phone ? 13 : 15), scene, NIGHT_ENT);
  else if (kind === "castle") {
    castleLabels(svg, lab, px(phone ? 14 : 13.5), scene);
    if (!phone) castleNotes(svg, lab, px(13), scene, noteStyle);
  } else {
    villageLabels(svg, lab, px(phone ? 12.5 : 13), phone, scene);
    if (!phone) villageNotes(svg, lab, px(13), scene, noteStyle);
  }
  clearDeco(svg);
}

export const NIGHT_LOOK: AtlasLook = { worldPage, castlePage, villagePage, phoneWorld, phoneCastle, phoneVillage, mountainPage, phoneMountain, finish, marks: NIGHT_MARKS, fog: NIGHT_FOG, book: NIGHT_BOOK };
