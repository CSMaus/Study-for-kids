import { ATLAS_ROOM_IDS, PLAN, pickTree, type Tree, VILLAGE, around, bandUnder, cellsPath, clearDeco, esc, f, fitTexts, icon, linkRuns, makeText, medalR, outlinePath, place, placed, riverY, rng, roomLabels, silhouette, sprite, star5, wavyCircle, type AtlasRoomId, type Box, type Pt } from "./core";
import { DAY as C, DAY_BOOK, DAY_ENT, DAY_FOG, DAY_MARKS, ROOM_WASH } from "./palette";
import { mountainFinish, mountainPageOf, worldFinish, worldPageOf } from "./world";
import { villageArt } from "./village";
import { apron, battlements, courtStones, floors, moatWaves, towerRoof } from "./fort";
import { castleBeacons, castleHero, castleNotes, castleRows, markRoom, roomMarks, roomsOf, treeFree, villageBeacons, villageHero, villageNotes, type NoteStyle } from "./shared";
import type { AtlasKind, AtlasLook, AtlasPage, AtlasScene } from "./types";

/** the cartographer's parchment, by day (sketch B, approved 23.12.2026 with its fixes: the bridge over the river to the castle, trees of pixels, "‹ Castle" on the page of the village, labels set by one rule with room round them) */

function defs(id: string): string {
  return `<defs>
    <radialGradient id="parch${id}" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="${C.parch0}"/><stop offset="0.7" stop-color="${C.parch1}"/><stop offset="1" stop-color="${C.parch2}"/></radialGradient>
    <filter id="grain${id}" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="3" seed="9" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.45  0 0 0 0 0.32  0 0 0 0 0.18  0 0 0 0.11 0"/>
    </filter>
    <filter id="stains${id}" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="3" result="n"/>
      <feColorMatrix in="n" type="matrix" values="0 0 0 0 0.62  0 0 0 0 0.45  0 0 0 0 0.25  0 0 0 0.9 -0.42"/>
    </filter>
    <filter id="wash${id}" x="-20%" y="-20%" width="140%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="2" seed="5" result="t"/>
      <feDisplacementMap in="SourceGraphic" in2="t" scale="1.4" result="d"/>
      <feGaussianBlur in="d" stdDeviation="0.25"/>
    </filter>
    <pattern id="pencil${id}" width="1.3" height="1.3" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
      <line x1="0" y1="0" x2="0" y2="1.3" stroke="${C.pencil}" stroke-width="0.22" stroke-opacity="0.65"/>
    </pattern>
    <pattern id="grid${id}" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M4 0H0V4" fill="none" stroke="${C.gridLine}" stroke-width="0.1" opacity="0.35"/></pattern>
    <linearGradient id="gl${id}"><stop offset="0" stop-color="${C.stain}" stop-opacity="0"/><stop offset="1" stop-color="${C.stain}" stop-opacity="0.35"/></linearGradient>
    <linearGradient id="gr${id}"><stop offset="0" stop-color="${C.stain}" stop-opacity="0.35"/><stop offset="1" stop-color="${C.stain}" stop-opacity="0"/></linearGradient>
  </defs>`;
}

function paper(W: number, H: number, id: string, side: "left" | "right" | "single"): string {
  const rx = side === "single" ? 14 : 4;
  return `<rect width="${W}" height="${H}" fill="url(#parch${id})" rx="${rx}"/>
    <rect width="${W}" height="${H}" filter="url(#stains${id})" rx="${rx}" opacity="0.55"/>
    <rect width="${W}" height="${H}" filter="url(#grain${id})" rx="${rx}"/>
    ${side === "left" ? `<rect x="${W - 46}" width="46" height="${H}" fill="url(#gl${id})"/>` : ""}
    ${side === "right" ? `<rect width="46" height="${H}" fill="url(#gr${id})"/>` : ""}
    <rect data-ob="stroke" x="18" y="18" width="${W - 36}" height="${H - 36}" fill="none" stroke="${C.ink}" stroke-width="1.1" opacity="0.7"/>
    <rect data-ob="stroke" x="23" y="23" width="${W - 46}" height="${H - 46}" fill="none" stroke="${C.ink}" stroke-width="0.5" opacity="0.5"/>
    ${(
      [
        [23, 23],
        [W - 23, 23],
        [23, H - 23],
        [W - 23, H - 23],
      ] as Pt[]
    )
      .map(([x, y]) => `<path data-ob="box" d="${star5(x, y, 6)}" fill="${C.gold}" stroke="${C.ink}" stroke-width="0.6"/>`)
      .join("")}`;
}

/** the title on a ribbon */
function banner(W: number, y: number, text: string, w: number): string {
  const x0 = W / 2 - w / 2,
    x1 = W / 2 + w / 2;
  return `<g data-ob="box">
    <path d="M${x0 - 26} ${y + 8}L${x0 - 6} ${y + 8}L${x0 - 6} ${y + 36}L${x0 - 26} ${y + 36}L${x0 - 16} ${y + 22}Z" fill="${C.ribbon}" stroke="${C.ink}" stroke-width="1"/>
    <path d="M${x1 + 26} ${y + 8}L${x1 + 6} ${y + 8}L${x1 + 6} ${y + 36}L${x1 + 26} ${y + 36}L${x1 + 16} ${y + 22}Z" fill="${C.ribbon}" stroke="${C.ink}" stroke-width="1"/>
    <path d="M${x0} ${y}Q${W / 2} ${y - 8} ${x1} ${y}V${y + 30}Q${W / 2} ${y + 22} ${x0} ${y + 30}Z" fill="${C.ribbonFace}" stroke="${C.ink}" stroke-width="1.2"/>
    <text x="${W / 2}" y="${y + 21}" text-anchor="middle" font-size="25" font-weight="700" fill="${C.ribbonText}" letter-spacing="1" paint-order="stroke" stroke="${C.ink}" stroke-width="0.6">${esc(text)}</text>
  </g>`;
}
/** the width of a ribbon for its word */
const ribbonW = (text: string) => Math.max(150, Math.min(330, text.length * 15 + 50));

function compass(x: number, y: number, r: number): string {
  return `<g data-ob="box" transform="translate(${x} ${y})">
    <circle r="${r}" fill="none" stroke="${C.ink}" stroke-width="0.6" opacity="0.7"/><circle r="${f(r * 0.82)}" fill="none" stroke="${C.ink}" stroke-width="0.3" stroke-dasharray="1 1.4" opacity="0.7"/>
    <path d="M0 ${f(-r * 1.15)}L${f(r * 0.18)} 0L0 ${f(r * 0.8)}L${f(-r * 0.18)} 0Z" fill="${C.ink}"/><path d="M${f(-r * 0.8)} 0L0 ${f(r * 0.14)}L${f(r * 0.8)} 0L0 ${f(-r * 0.14)}Z" fill="${C.ink}" opacity="0.6"/>
    <path d="M0 ${f(-r * 1.15)}L${f(r * 0.18)} 0L0 0Z" fill="${C.gold}"/>
  </g>`;
}

function seal(cx: number, cy: number, r: number, mark = ""): string {
  return `<g data-ob="box"${mark ? ` data-mark="${mark}"` : ""}><path d="${wavyCircle(cx + r * 0.08, cy + r * 0.12, r, 9, 0.12)}" fill="${C.waxDark}" opacity="0.35"/>
    <path d="${wavyCircle(cx, cy, r, 9, 0.12)}" fill="${C.wax}"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 0.68)}" fill="none" stroke="${C.waxRim}" stroke-width="${f(r * 0.08)}"/>
    <path d="${star5(cx, cy, r * 0.55)}" fill="${C.waxStar}"/></g>`;
}
const chestMark = (cx: number, cy: number, hard: boolean) =>
  `<g data-ob="box" data-mark="chest"${hard ? ' data-hard=""' : ""}><path d="${icon("chest", cx, cy, 0.42)}" fill="${hard ? C.hard : C.chest}" stroke="${C.ink}" stroke-width="0.12"/></g>`;

/* ---------------------------------------------------------------- the castle in ink (the same plan as the night's) */

function castleStatic(scene: AtlasScene, id: string): string {
  const q = PLAN.court,
    w = PLAN.moat,
    isl = PLAN.island,
    b = PLAN.bridge;
  const rooms = roomsOf(scene);
  const shown = (r: AtlasRoomId) => rooms.has(r);
  const open = (r: AtlasRoomId) => rooms.get(r)?.open === true;
  let s = apron(DAY_ENT);
  s += `<rect data-ob="stroke" data-pass x="${w.x0}" y="${w.y0}" width="${w.x1 - w.x0}" height="${w.y1 - w.y0}" rx="${w.rx}" fill="none" stroke="${C.ink}" stroke-width="0.9"/>
    <circle data-ob="stroke" data-pass cx="${isl.cx}" cy="${isl.cy}" r="${isl.r}" fill="none" stroke="${C.ink}" stroke-width="0.9"/>
    <rect x="${w.x0}" y="${w.y0}" width="${w.x1 - w.x0}" height="${w.y1 - w.y0}" rx="${w.rx}" fill="${C.water}"/>
    <circle cx="${isl.cx}" cy="${isl.cy}" r="${isl.r}" fill="${C.water}"/>`;
  const ripple = (x: number, y: number) => `<path data-deco d="M${x} ${y}q0.9 -0.7 1.8 0t1.8 0" stroke="${C.ripple}" stroke-width="0.28" fill="none" opacity="0.8"/>`;
  for (let x = 20; x < 100; x += 9)
    if (Math.abs(x + 1.8 - 60) > 12) {
      s += ripple(x, 0.4);
      s += ripple(x + 3, 95.8);
    }
  for (let y = 10; y < 90; y += 10)
    if (Math.abs(y - 43) > 5) {
      s += ripple(10.6, y);
      s += ripple(105.6, y);
    }
  s += moatWaves(DAY_ENT);
  s += `<circle cx="${isl.cx}" cy="${isl.cy}" r="${isl.r - 3.4}" fill="${C.islandGrass}" stroke="${C.ink}" stroke-width="0.4" stroke-dasharray="1.2 0.7"/>`;
  s += `<rect x="${q.x0}" y="${q.y0}" width="${q.x1 - q.x0}" height="${q.y1 - q.y0}" fill="${C.court}"/>${courtStones(DAY_ENT, id)}
    <rect data-ob="stroke" data-pass x="${q.x0}" y="${q.y0}" width="${q.x1 - q.x0}" height="${q.y1 - q.y0}" fill="none" stroke="${C.tower}" stroke-width="1.6"/>
    <rect x="${q.x0 - 0.8}" y="${q.y0 - 0.8}" width="${q.x1 - q.x0 + 1.6}" height="${q.y1 - q.y0 + 1.6}" fill="none" stroke="${C.ink}" stroke-width="0.4"/>
    <rect x="${q.x0 + 0.8}" y="${q.y0 + 0.8}" width="${q.x1 - q.x0 - 1.6}" height="${q.y1 - q.y0 - 1.6}" fill="none" stroke="${C.ink}" stroke-width="0.3"/>${battlements(DAY_ENT, 1.6)}`;
  s += `<rect data-ob="fill" x="${PLAN.gate.x0}" y="${q.y1 - 1.5}" width="${PLAN.gate.x1 - PLAN.gate.x0}" height="3" fill="${C.gate}" stroke="${C.ink}" stroke-width="0.5"/>
    <rect data-ob="both" data-part="bridge" x="${b.x0}" y="${b.y0}" width="${b.x1 - b.x0}" height="${b.y1 - b.y0}" fill="${C.wood}" stroke="${C.ink}" stroke-width="0.7"/>
    ${[...Array(7)].map((_, i) => `<path d="M${b.x0 + 0.3} ${f(b.y0 + 1.7 + i * 1.75)}H${b.x1 - 0.3}" stroke="${C.ink}" stroke-width="0.22" opacity="0.7"/>`).join("")}`;
  for (const [p, room] of [
    [PLAN.passWest, "greenhouse"],
    [PLAN.passEast, "tower"],
  ] as const) {
    if (!shown(room)) continue;
    s += `<rect data-ob="both" x="${p.x0}" y="${p.y0}" width="${f(p.x1 - p.x0)}" height="${f(p.y1 - p.y0)}" fill="${C.wood}" stroke="${C.ink}" stroke-width="0.6"/>
      ${[...Array(Math.floor((p.x1 - p.x0) / 1.6))].map((_, i) => `<path d="M${f(p.x0 + 1.2 + i * 1.6)} ${f(p.y0 + 0.3)}V${f(p.y1 - 0.3)}" stroke="${C.ink}" stroke-width="0.2" opacity="0.7"/>`).join("")}`;
  }
  for (const [x, y] of PLAN.corners) s += `<g data-ob="box"><circle cx="${x + 0.6}" cy="${y + 0.7}" r="4.8" fill="${C.ink}" opacity="0.25"/><circle cx="${x}" cy="${y}" r="4.8" fill="${C.tower}" stroke="${C.ink}" stroke-width="0.9"/>${towerRoof(DAY_ENT, x, y, 3.5, true)}</g>`;
  for (const [x, y] of PLAN.gateTowers) s += `<g data-ob="box"><circle cx="${x}" cy="${y}" r="3.1" fill="${C.tower}" stroke="${C.ink}" stroke-width="0.75"/>${towerRoof(DAY_ENT, x, y, 2.1, false)}</g>`;
  for (const [x, y] of PLAN.gardens)
    s += `<g data-ob="box"><circle cx="${x}" cy="${y}" r="2.9" fill="${C.garden}" stroke="${C.ink}" stroke-width="0.3" stroke-dasharray="0.7 0.6"/><circle cx="${x}" cy="${y}" r="1" fill="${C.pool}" stroke="${C.ink}" stroke-width="0.2"/></g>`;
  for (const l of linkRuns(shown, open)) {
    s += l.lit
      ? `<path data-ob="stroke" data-door="${l.a}-${l.b}" d="${l.d}" stroke="${C.ribbon}" stroke-width="0.6" fill="none" stroke-dasharray="1.3 0.9" stroke-linejoin="round"/>`
      : `<path data-ob="stroke" data-door="${l.a}-${l.b}" d="${l.d}" stroke="${C.pencil}" stroke-width="0.45" fill="none" stroke-dasharray="0.7 0.9" stroke-linejoin="round"/>`;
  }
  // the rooms by their real cells: the open ones in watercolour and ink, the shut ones in pencil
  for (const r of scene.rooms) {
    const p = placed(r.id);
    if (r.open) {
      s += `<path data-ob="fill" data-floor="${r.id}" d="${cellsPath(p)}" fill="${ROOM_WASH[r.id]}" opacity="0.85"/>
        <path d="${cellsPath(p, 0)}" fill="${C.white}" opacity="0.14"/>
        <path data-ob="stroke" data-floor="${r.id}" d="${outlinePath(p)}" stroke="${C.ink}" stroke-width="0.85" fill="none" stroke-linecap="square"/>`;
    } else {
      s += `<path data-ob="fill" data-floor="${r.id}" d="${cellsPath(p)}" fill="${C.sealed}"/><path d="${cellsPath(p)}" fill="url(#pencil${id})"/>
        <path data-ob="stroke" data-floor="${r.id}" d="${outlinePath(p)}" stroke="${C.pencil}" stroke-width="0.6" fill="none" stroke-dasharray="1.2 0.8"/>`;
    }
  }
  s += floors(DAY_ENT, scene, id);
  for (const r of scene.rooms) {
    const p = placed(r.id),
      [x, y] = p.L.medal,
      rad = medalR(r.id);
    s += r.open
      ? `<g data-ob="box"><circle cx="${x}" cy="${y}" r="${rad}" fill="${C.medal}" stroke="${C.ink}" stroke-width="0.55"/><path d="${icon(p.icon, x, y, rad * 0.2)}" fill="${C.ink}"/></g>`
      : `<g data-ob="box"><circle cx="${x}" cy="${y}" r="${rad}" fill="${C.sealed}" stroke="${C.pencil}" stroke-width="0.35" stroke-dasharray="0.8 0.5"/><path d="${icon(p.icon, x, y, rad * 0.2)}" fill="${C.pencil}"/></g>`;
  }
  for (const r of scene.rooms) s += roomMarks(r, seal, chestMark);
  return s;
}

const noteStyle: NoteStyle = {
  attrs: (kind, fs) => ({ "font-size": f(fs), "font-style": "italic", fill: kind === "wait" ? C.ribbon : C.note, stroke: C.paper, "stroke-width": f(fs * 0.2), "paint-order": "stroke" }),
  line: (kind) => ({ stroke: kind === "wait" ? C.ribbon : C.note, "stroke-width": 0.32, "stroke-dasharray": "1.1 0.8", fill: "none" }),
  dot: (kind, x, y) => `<circle cx="${f(x)}" cy="${f(y)}" r="0.6" fill="${kind === "wait" ? C.ribbon : C.note}"/>`,
};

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
        "font-style": "italic",
        fill: open ? C.ink : C.pencil,
        stroke: inside ? null : C.paper,
        "stroke-width": inside ? null : f(fs * 0.24),
        "stroke-linejoin": "round",
        "paint-order": "stroke",
      };
    },
  });
  const t = makeText(g, [scene.words.toVillage], { "font-size": f(fs * 0.85), "font-style": "italic", "font-weight": 600, fill: C.ink, stroke: C.paper, "stroke-width": f(fs * 0.22), "paint-order": "stroke" });
  place(svg, t, [
    [PLAN.bridge.x1 + 1.6, PLAN.bridge.y1 - 1.2, "start"],
    [60, PLAN.bridge.y1 + fs * 0.95, "middle"],
    [PLAN.bridge.x0 - 1.6, PLAN.bridge.y1 - 1.2, "end"],
  ]);
}

/* ---------------------------------------------------------------- the village */

function villageStatic(scene: AtlasScene, id: string, half = 48): string {
  const V = scene.village,
    r = rng(5);
  let river = `M${-half} ${f(riverY(-half))}`;
  for (let x = -half + 1; x <= half; x++) river += `L${x} ${f(riverY(x))}`;
  let s = `<rect x="-50" y="-40" width="100" height="94" fill="${C.grass}"/><rect x="-50" y="-40" width="100" height="94" fill="${C.grassWash}" opacity="0.45" filter="url(#wash${id})"/>`;
  s += `<path data-ob="stroke" data-pass d="${river}" stroke="${C.ink}" stroke-width="3.6" fill="none"/><path d="${river}" stroke="${C.river}" stroke-width="3" fill="none"/>`;
  for (let x = -44; x < 46; x += 8) if (Math.abs(x) > 4 && Math.abs(x - 22) > 4) s += `<path data-deco d="M${x} ${f(riverY(x))}q0.8 -0.6 1.6 0" stroke="${C.ripple}" stroke-width="0.22" fill="none" opacity="0.8"/>`;
  for (const q of VILLAGE.roads)
    s += `<rect data-ob="fill" data-pass x="${q.x[0] - 0.5}" y="${q.z[0] - 0.5}" width="${q.x[1] - q.x[0] + 1}" height="${q.z[1] - q.z[0] + 1}" fill="${C.road}" stroke="${C.ink}" stroke-width="0.15" stroke-opacity="0.7"/>`;
  // the bridges: to the castle (the sketch had none at first) and to the camp
  const bridge = (x: number) => `<g data-ob="box" data-part="bridge"><rect x="${x - 2.4}" y="${f(riverY(x) - 3.2)}" width="4.8" height="6.4" fill="${C.wood}" stroke="${C.ink}" stroke-width="0.4"/>
    ${[...Array(4)].map((_, i) => `<path d="M${x - 2.1} ${f(riverY(x) - 1.9 + i * 1.3)}H${x + 2.1}" stroke="${C.ink}" stroke-width="0.15" opacity="0.7"/>`).join("")}
    <path d="M${x - 2.4} ${f(riverY(x) - 3.2)}V${f(riverY(x) + 3.2)}M${x + 2.4} ${f(riverY(x) - 3.2)}V${f(riverY(x) + 3.2)}" stroke="${C.ink}" stroke-width="0.5"/></g>`;
  s += bridge(0) + bridge(22);
  const q = VILLAGE.square;
  s += `<rect data-ob="stroke" x="${q.x0 - 0.5}" y="${q.z0 - 0.5}" width="${q.x1 - q.x0 + 1}" height="${q.z1 - q.z0 + 1}" fill="${C.square}" stroke="${C.ink}" stroke-width="0.4"/>
    <rect x="${q.x0 - 0.5}" y="${q.z0 - 0.5}" width="${q.x1 - q.x0 + 1}" height="${q.z1 - q.z0 + 1}" fill="url(#grid${id})" opacity="0.6"/>
    ${VILLAGE.beds.map(([x, z]) => `<rect data-ob="box" x="${x - 1.5}" y="${z - 1.5}" width="3" height="3" fill="${C.bed}" stroke="${C.ink}" stroke-width="0.2"/>`).join("")}
    <g data-ob="box"><rect x="-3" y="8" width="6" height="6" fill="${C.fountain}" stroke="${C.ink}" stroke-width="0.35"/><circle cx="0" cy="11" r="1.1" fill="${C.tower}" stroke="${C.ink}" stroke-width="0.25"/></g>`;
  s += `<path data-ob="box" d="M-2.6 -31.2L0 -35.2L2.6 -31.2" fill="none" stroke="${C.ink}" stroke-width="0.45"/>`;
  s += `<g data-ob="box"><path d="${icon("tent", VILLAGE.camp[0], VILLAGE.camp[1], 0.6)}" fill="${C.ribbonFace}" stroke="${C.ink}" stroke-width="0.1"/></g>`;
  for (const st of V.sites) {
    const [x, z] = st.at;
    s += st.built
      ? `<g data-ob="box" data-site="${st.id}" data-floor="house-${st.id}" data-built=""><path d="${icon("house", x, z, 0.62)}" fill="${C.site}" stroke="${C.ink}" stroke-width="0.12"/></g><g data-ob="box"><path d="${icon("cat", x + 4.4, z + 2.2, 0.26)}" fill="${C.ink}"/></g>`
      : `<rect data-ob="box" data-site="${st.id}" data-floor="house-${st.id}" x="${x - 3.3}" y="${z - 3.3}" width="6.6" height="6.6" fill="url(#pencil${id})" stroke="${C.pencil}" stroke-width="0.25" stroke-dasharray="0.8 0.5"/>`;
  }
  for (const [x, z] of V.homes) s += `<g data-ob="box"><path d="${icon("house", x, z, 0.45)}" fill="${C.home}" stroke="${C.ink}" stroke-width="0.08"/></g>`;
  for (const h of V.trainings) {
    const [x, z] = h.at;
    s += h.done
      ? `<rect x="${x - 4}" y="${z - 4}" width="8" height="8" fill="${C.ribbonFace}" opacity="0.3" filter="url(#wash${id})"/><g data-ob="box" data-floor="house-${h.id}" data-training="${h.id}" data-done=""><path d="${icon("house", x, z, 0.72)}" fill="${C.ribbonFace}" stroke="${C.ink}" stroke-width="0.14"/></g>` +
        seal(x + 4.6, z - 3.6, 1.6)
      : `<g data-ob="box" data-floor="house-${h.id}" data-training="${h.id}"><path d="${icon("house", x, z, 0.72)}" fill="url(#pencil${id})" stroke="${C.pencil}" stroke-width="0.14"/><path d="${icon("house", x, z, 0.72)}" fill="${C.sealed}" opacity="0.5"/></g>`;
  }
  // trees of pixels (ornaments), the mixed wood, with a shade in ink, drawn from the back row to the front
  const houses = [...V.trainings.map((h) => h.at), ...V.homes, ...V.sites.map((t) => t.at)];
  const trees: { x: number; z: number; t: Tree }[] = [];
  for (let i = 0; i < 110; i++) {
    const x = -46 + r() * 92,
      z = -36 + r() * 86;
    const t = pickTree(r());
    if (treeFree(x, z, houses)) trees.push({ x, z, t });
  }
  for (const { x, z, t } of trees.sort((a, b) => a.z - b.z))
    s += `<g data-deco><path d="${silhouette(t.map, x + 0.32, z + 0.32, 0.42)}" fill="${C.ink}" opacity="0.35"/>${sprite(t.map, x, z, 0.42, t.fir ? C.fir : C.tree)}</g>`;
  return s;
}

function villageLabels(svg: Element, g: Element, fs: number, phone: boolean, scene: AtlasScene): void {
  const V = scene.village;
  const at = (fill: string, size: number, extra: Record<string, string | number> = {}) => ({
    "font-size": f(size),
    "font-weight": 700,
    "font-style": "italic",
    fill,
    stroke: C.paper,
    "stroke-width": f(size * 0.24),
    "paint-order": "stroke",
    ...extra,
  });
  const put = (lines: string[], attrs: Record<string, string | number>, b: Box, gapK = 0.45) => {
    const size = Number(attrs["font-size"]);
    const variants = [lines];
    if (lines.length === 1 && lines[0].includes(" ")) {
      const w = lines[0].split(" ");
      variants.push([w[0], w.slice(1).join(" ")]);
    }
    // as it is, broken in two, then a little smaller (on a phone the village is drawn smaller, clear of the soft edge)
    for (const s of [1, 0.88])
      for (const v of variants) {
        const el = makeText(g, v, { ...attrs, "font-size": f(size * s), "stroke-width": f(size * s * 0.24) }, size * s * 1.05);
        if (place(svg, el, around(b, v.length, size * s, size * s * 1.05, size * s * gapK))) return el;
        el.remove();
      }
    const el = makeText(g, lines, attrs, size * 1.05);
    place(svg, el, around(b, lines.length, size, size * 1.05, size * gapK));
    return el;
  };
  for (const h of V.trainings) {
    const [x, z] = h.at,
      k = h.done ? 3.1 : 3.25;
    put([h.name], at(h.done ? C.ink : C.pencil, fs), { x0: x - k, x1: x + k, y0: z - k, y1: z + k }, 0.25);
  }
  for (const st of V.sites) {
    if (!st.name) continue;
    const [x, z] = st.at;
    put([st.name], at(st.built ? C.ink : C.pencil, fs * 0.8, { "font-weight": 500 }), { x0: x - 3.4, x1: x + 3.4, y0: z - 3.4, y1: z + 3.4 });
  }
  // the camp and the way to the castle stand in the wood: on a strip of paper, so they are read over the trees
  bandUnder(put([phone ? scene.words.campShort : scene.words.camp], at(C.ink, fs * 0.85, { "font-weight": 500 }), { x0: 19.4, x1: 24.6, y0: -29.6, y1: -24.4 }), C.paper, 0.82);
  bandUnder(put([scene.words.toCastle], at(C.ink, fs * 0.9), { x0: -2.6, x1: 2.6, y0: -35.2, y1: -31.2 }), C.paper, 0.82);
}

/* ---------------------------------------------------------------- the pages */

const CASTLE_X = [-19, 145],
  // on a phone the map ends a little beyond the island of the tower, so the list beside it stands apart
  PHONE_X = [-23, 148];

function castlePage(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "dc";
  const y0 = -26,
    y1 = 122,
    k = Math.min((W - 64) / (CASTLE_X[1] - CASTLE_X[0]), 480 / (y1 - y0));
  const map = { x: W / 2 - ((CASTLE_X[0] + CASTLE_X[1]) / 2) * k, y: 112 - y0 * k, k };
  const bottom = 112 + (y1 - y0) * k;
  const w = scene.words;
  const open = new Set(scene.rooms.filter((r) => r.open).map((r) => r.id));
  const hero = castleHero(scene, map),
    beacons = castleBeacons(scene, map);
  let s = `${defs(id)}${paper(W, H, id, "right")}${banner(W, 44, w.title, ribbonW(w.title))}${compass(64, 70, 15)}
    <g class="map" transform="translate(${f(map.x)} ${f(map.y)}) scale(${f(k)})">${castleStatic(scene, id)}</g>${markRoom(hero, beacons, w.here)}`;
  if (scene.rooms.length === 0) s += `<text data-k="label" data-ob="box" x="${W / 2}" y="${f(map.y + 48 * k)}" text-anchor="middle" font-size="20" font-style="italic" fill="${C.ink}">${esc(w.empty)}</text>`;
  // the sky over the castle: the open rooms make a constellation
  const yc = bottom + 6;
  s += `<text data-k="label" data-ob="box" x="46" y="${f(yc + 10)}" font-size="17" font-weight="700" font-style="italic" fill="${C.ink}">${esc(w.constellation)}</text>
    <text data-k="label" data-ob="box" x="46" y="${f(yc + 28)}" font-size="14" font-style="italic" fill="${C.pencil}">${esc(w.castleAbout)}</text>`;
  const pts: Pt[] = ATLAS_ROOM_IDS.map((_, i) => [60 + i * 24 + (i % 2) * 6, yc + 58 + Math.sin(i * 1.7) * 10]);
  const lit = pts.filter((_, i) => open.has(ATLAS_ROOM_IDS[i]));
  s += `<g data-ob="box" data-part="constellation">${lit.length > 1 ? `<path d="M${lit.map((p) => p.map(f).join(" ")).join("L")}" stroke="${C.gold}" stroke-width="1" stroke-dasharray="2 2" fill="none"/>` : ""}`;
  ATLAS_ROOM_IDS.forEach((rid, i) => {
    const [x, y] = pts[i];
    s += open.has(rid) ? `<path d="${star5(x, y, 8)}" fill="${ROOM_WASH[rid]}" stroke="${C.ink}" stroke-width="0.8"/>` : `<path d="${star5(x, y, 6)}" fill="none" stroke="${C.pencil}" stroke-width="0.8" stroke-dasharray="2 1.5"/>`;
  });
  s += `</g><g transform="translate(${W - 220} ${f(yc + 40)})">${seal(14, 14, 14)}<text data-k="label" data-ob="box" x="36" y="10" font-size="17" font-weight="700" fill="${C.ink}">${esc(w.seals)}</text><text data-k="label" data-ob="box" x="36" y="28" font-size="14" font-style="italic" fill="${C.pencil}">${esc(w.castleCount)}</text></g>`;
  return { map, hot: [], inner: s, hero, beacons };
}

function villagePage(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "dv",
    vw = 96,
    vh = 90,
    k = (W - 64) / vw,
    top = 100;
  const map = { x: W / 2, y: top + 38 * k, k };
  const w = scene.words;
  const hero = villageHero(scene, map),
    beacons = villageBeacons(scene, map);
  const V = villageArt(DAY_ENT, scene, 48, (x, y, r) => seal(x, y, r), () => villageStatic(scene, id));
  return {
    map,
    hot: [],
    hero,
    beacons,
    live: { smoke: V.smoke.map(([x, z]) => [f(map.x + x * k), f(map.y + z * k)]), flags: [] },
    inner: `${defs(id)}
    <defs><clipPath id="vc${id}"><rect x="-48" y="-38" width="${vw}" height="${vh}"/></clipPath></defs>
    ${paper(W, H, id, "left")}${banner(W, 44, w.villageTab, ribbonW(w.villageTab))}
    <g class="map" transform="translate(${f(map.x)} ${f(map.y)}) scale(${f(k)})"><g clip-path="url(#vc${id})">${V.svg}</g></g>
    <rect data-ob="stroke" x="${f(W / 2 - 48 * k)}" y="${top}" width="${f(vw * k)}" height="${f(vh * k)}" fill="none" stroke="${C.ink}" stroke-width="0.8"/>${markRoom(hero, beacons, w.here)}
    <text data-k="label" data-ob="box" x="${W / 2}" y="${f(top + vh * k + 44)}" text-anchor="middle" font-size="17" font-style="italic" fill="${C.ink}">${esc(w.villageCount)}</text>`,
  };
}

/* the pages draw no corners and no bookmarks of their own (the owner's word of 23.12.2026): the leaf is turned by the book itself, by its corners, a swipe, the keys and the tabs */
/** a line of the list beside the map on a phone; `right`: where the line must end, a long one is made smaller to fit (fitTexts) */
function noteRow(x: number, y: number, kind: "seal" | "icon", ic: "house" | "tent" | AtlasRoomId, text: string, col: string | undefined, right: number): string {
  const glyph = ic === "house" || ic === "tent" ? ic : placed(ic).icon;
  return (
    (kind === "seal"
      ? seal(x, y - 5, 10)
      : `<g data-ob="box"><circle cx="${f(x)}" cy="${f(y - 5)}" r="11" fill="${C.sealed}" stroke="${C.pencil}" stroke-dasharray="2 1.5"/><path d="${icon(glyph, x, y - 5, 2.2)}" fill="${col || C.pencil}"/></g>`) +
    `<text data-k="label" data-ob="box" data-fit="${f(right - x - 20)}" x="${f(x + 20)}" y="${f(y)}" font-size="15" font-style="italic" fill="${kind === "seal" ? C.ink : C.note}">${esc(text)}</text>`
  );
}
/** the soft edge of the map on a phone: the map fades into the paper, by the spine a light shade instead of a frame */
/** how wide the soft edge of a map on a phone is, where it fades into the page */
const FADE = 34;
function softEdge(id: string, x: number, y: number, w: number, h: number, fade = 52): string {
  return `<defs>
    <linearGradient id="softG${id}" gradientUnits="userSpaceOnUse" x1="${f(x + w - fade - 4)}" x2="${f(x + w - 4)}" y1="0" y2="0"><stop offset="0" stop-color="${C.white}"/><stop offset="1" stop-color="${C.black}"/></linearGradient>
    <linearGradient id="softT${id}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${y}" y2="${f(y + h)}"><stop offset="0" stop-color="${C.black}"/><stop offset="0.03" stop-color="${C.white}"/><stop offset="0.97" stop-color="${C.white}"/><stop offset="1" stop-color="${C.black}"/></linearGradient>
    <mask id="soft${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${f(x + w + 10)}" height="${f(y + h + 10)}"><rect x="0" y="0" width="${f(x + w + 10)}" height="${f(y + h + 10)}" fill="url(#softG${id})"/></mask>
    <mask id="softV${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${f(x + w + 10)}" height="${f(y + h + 10)}"><rect x="0" y="0" width="${f(x + w + 10)}" height="${f(y + h + 10)}" fill="url(#softT${id})"/></mask>
    <linearGradient id="spine${id}" x1="0" x2="1"><stop offset="0" stop-color="${C.stain}" stop-opacity="0"/><stop offset="0.6" stop-color="${C.stain}" stop-opacity="0.22"/><stop offset="1" stop-color="${C.stain}" stop-opacity="0"/></linearGradient>
  </defs>`;
}

function phoneCastle(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "dpc",
    y0 = -6,
    y1 = 112,
    // the plan keeps clear of the frames of the page at its top (the nest touched them, 24.12.2026)
    k = (H - 44) / (y1 - y0),
    mapW = (PHONE_X[1] - PHONE_X[0]) * k;
  const map = { x: 14 - PHONE_X[0] * k, y: 32 - y0 * k, k };
  const colX = 14 + mapW + 16;
  const w = scene.words;
  const hero = castleHero(scene, map),
    beacons = castleBeacons(scene, map);
  let s = `${defs(id)}${paper(W, H, id, "single")}
    <g class="map" transform="translate(${f(map.x)} ${f(map.y)}) scale(${f(k)})">${castleStatic(scene, id)}</g>${markRoom(hero, beacons, w.here)}
    <text data-k="label" data-ob="box" data-fit="${f(W - 26 - colX)}" x="${f(colX)}" y="70" font-size="26" font-weight="700" fill="${C.ink}">${esc(w.title)}</text>
    <text data-k="label" data-ob="box" data-fit="${f(W - 26 - colX)}" x="${f(colX)}" y="93" font-size="14.5" font-style="italic" fill="${C.pencil}">${esc(w.castleCount + " · " + w.seals)}</text>
    <path d="M${f(colX)} 106H${W - 40}" stroke="${C.ink}" stroke-width="0.6" opacity="0.5"/>`;
  if (scene.rooms.length === 0) s += `<text data-k="label" data-ob="box" x="${f(colX)}" y="134" font-size="15" font-style="italic" fill="${C.note}">${esc(w.empty)}</text>`;
  castleRows(scene, Math.floor((H - 124 - 80) / 27.5) + 1).forEach((r, i) => {
    const kind = r.row?.kind === "done" ? "seal" : "icon";
    s += noteRow(colX + 12, 124 + i * 27.5, kind, r.id, `${r.short}: ${r.row?.text ?? ""}`, r.row?.kind === "wait" ? C.ribbon : undefined, W - 26);
  });
  return { map, hot: [], inner: s, hero, beacons };
}

function phoneVillage(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "dpv",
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
  const w = scene.words;
  const hero = villageHero(scene, map),
    beacons = villageBeacons(scene, map, 43);
  const V = villageArt(DAY_ENT, scene, half, (x, y, r) => seal(x, y, r), () => villageStatic(scene, id, half));
  let s = `${defs(id)}
    <defs><clipPath id="vc${id}"><rect x="-43" y="-38" width="${f(43 + half)}" height="${vh}"/></clipPath></defs>
    ${paper(W, H, id, "single")}
    ${softEdge(id, 14, top, mapW, vh * k, FADE - 4)}
    <g mask="url(#soft${id})"><g mask="url(#softV${id})"><g class="map" transform="translate(${f(map.x)} ${f(map.y)}) scale(${f(k)})"><g clip-path="url(#vc${id})">${V.svg}</g></g></g></g>
    <rect data-ob="stroke" data-seen="" x="14" y="${f(top)}" width="${f(vw * k)}" height="${f(vh * k)}" fill="none" stroke="transparent" stroke-width="1"/>
    <rect x="${f(14 + mapW - FADE)}" y="${f(top)}" width="${FADE + 14}" height="${f(vh * k)}" fill="url(#spine${id})"/>${markRoom(hero, beacons, w.here)}
    <text data-k="label" data-ob="box" data-fit="${f(W - 26 - colX)}" x="${f(colX)}" y="70" font-size="26" font-weight="700" fill="${C.ink}">${esc(w.villageTab)}</text>
    <text data-k="label" data-ob="box" data-fit="${f(W - 26 - colX)}" x="${f(colX)}" y="93" font-size="14.5" font-style="italic" fill="${C.pencil}">${esc(w.villageCount)}</text>
    <path d="M${f(colX)} 106H${W - 40}" stroke="${C.ink}" stroke-width="0.6" opacity="0.5"/>`;
  scene.village.trainings.forEach((h, i) => {
    s += noteRow(colX + 12, 140 + i * 36, h.done ? "seal" : "icon", "house", `${h.name}: ${h.row}`, h.done ? undefined : C.building, W - 26);
  });
  s += noteRow(colX + 12, 140 + scene.village.trainings.length * 36, "icon", "tent", w.camp, C.ribbonFace, W - 26);
  return { map, hot: [], inner: s, hero, beacons, live: { smoke: V.smoke.filter(([x]) => Math.abs(x) < 40).map(([x, z]) => [f(map.x + x * k), f(map.y + z * k)]), flags: [] } };
}

/** the whole map on a wide screen: one map over the whole spread, both pages, across the spine; only its beacons are pressed (a press on the map takes nowhere and shows nothing nearer) */
function worldPage(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "dw";
  const w = scene.words;
  const P = worldPageOf(DAY_ENT, scene, { x0: 34, x1: W - 34, y0: 96, y1: H - 30 });
  return {
    map: P.map,
    hot: [],
    hero: P.hero,
    beacons: P.beacons,
    fog: P.fog,
    live: P.live,
    over: P.over,
    inner: `${defs(id)}${paper(W, H, id, "single")}${banner(W, 40, w.worldTab, ribbonW(w.worldTab))}
    <text data-k="label" data-ob="box" data-fit="${f(ribbonW(w.worldTab) + 8)}" x="${W / 2}" y="84" text-anchor="middle" font-size="15" font-style="italic" fill="${C.pencil}">${esc(w.worldAbout)}</text>
    ${P.art}${markRoom(P.hero, P.beacons, w.here)}`,
  };
}

/** the whole map on a phone: the world over the whole page; the title small in the corner by the cross */
function phoneWorld(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "dpw";
  const w = scene.words;
  const P = worldPageOf(DAY_ENT, scene, { x0: 10, x1: W - 10, y0: 52, y1: H - 8 });
  return {
    map: P.map,
    hot: [],
    hero: P.hero,
    beacons: P.beacons,
    fog: P.fog,
    live: P.live,
    over: P.over,
    inner: `${defs(id)}${paper(W, H, id, "single")}${P.art}${markRoom(P.hero, P.beacons, w.here)}
    <text data-k="label" data-ob="box" x="58" y="32" font-size="18" font-weight="700" fill="${C.ink}">${esc(w.worldTab)}</text>`,
  };
}

/** the mountain of the dragons over the whole spread, as the whole map is laid, with the old map's words under its name */
function mountainPage(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "dm";
  const name = scene.words.mountain ?? "";
  const { art, ...P } = mountainPageOf(DAY_ENT, scene, { x0: 34, x1: W - 34, y0: 96, y1: H - 30 });
  return {
    ...P,
    inner: `${defs(id)}${paper(W, H, id, "single")}${banner(W, 40, name, ribbonW(name))}
    <text data-k="label" data-ob="box" data-fit="${f(ribbonW(name) + 8)}" x="${W / 2}" y="84" text-anchor="middle" font-size="15" font-style="italic" fill="${C.pencil}">${esc(scene.words.dragons ?? "")}</text>
    ${art}${markRoom(P.hero, P.beacons, scene.words.here)}`,
  };
}
function phoneMountain(W: number, H: number, scene: AtlasScene): AtlasPage {
  const id = "dpm";
  const { art, ...P } = mountainPageOf(DAY_ENT, scene, { x0: 10, x1: W - 10, y0: 52, y1: H - 8 });
  return {
    ...P,
    inner: `${defs(id)}${paper(W, H, id, "single")}${art}${markRoom(P.hero, P.beacons, scene.words.here)}
    <text data-k="label" data-ob="box" x="58" y="32" font-size="18" font-weight="700" fill="${C.ink}">${esc(scene.words.mountain ?? "")}</text>`,
  };
}

function finish(svg: SVGSVGElement,kind: AtlasKind, k: number, phone: boolean, scene: AtlasScene): void {
  fitTexts(svg);
  const g = svg.querySelector("g.map");
  if (!g) return;
  const lab = document.createElementNS("http://www.w3.org/2000/svg", "g");
  lab.setAttribute("data-part", "labels");
  g.appendChild(lab);
  const px = (p: number) => p / k;
  if (kind === "world") worldFinish(svg, lab, px(phone ? 12.5 : 14), scene, DAY_ENT, phone);
  else if (kind === "mountain") mountainFinish(svg, lab, px(phone ? 13 : 15), scene, DAY_ENT);
  else if (kind === "castle") {
    castleLabels(svg, lab, px(phone ? 14 : 13), scene);
    if (!phone) castleNotes(svg, lab, px(13.5), scene, noteStyle);
  } else {
    villageLabels(svg, lab, px(phone ? 12.5 : 13.5), phone, scene);
    if (!phone) villageNotes(svg, lab, px(13.5), scene, noteStyle);
  }
  clearDeco(svg);
}

export const DAY_LOOK: AtlasLook = { worldPage, castlePage, villagePage, phoneWorld, phoneCastle, phoneVillage, mountainPage, phoneMountain, finish, marks: DAY_MARKS, fog: DAY_FOG, book: DAY_BOOK };
