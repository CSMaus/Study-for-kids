// the sheets of the acceptance, section 3 (docs/story-pack-k2-cas/90-ACCEPTANCE.md): for each place the pictures of the page and, beside each, the picture of the prototype from the same camera.
// the browser listens on 9391 (started for this run only); the site is localhost:1273; the prototypes are opened from disk (three r128 comes from the network).
// usage: node castle-sheets.mjs <place...>   places: the nine rooms (throne bedroom vestibule music library kitchen greenhouse tower nest), outer, dragon
// out: shots/castle-q1/sheet-<place>.jpg (one file a place: cells in pairs, mine then the prototype's, four columns, the labels name the view) and shots/castle-q1/raw/<place>-<view>-<mine|proto>.png
// every sheet also writes the calls to draw and the triangles of each of its pictures to shots/castle-q1/raw/<place>.json
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";
import { DIR, PORT, limit, openTab, pause } from "./castle-cdp.mjs";

const ROOT = new URL("../../", import.meta.url).pathname;
const INNER = `file://${ROOT}docs/story-pack-k2-cas/prototypes/castle-inner.html`;
const OUTER = `file://${ROOT}docs/story-pack-k2-cas/prototypes/castle-outer.html`;
const RAW = `${DIR}raw/`;
const ROOMS = ["throne", "bedroom", "vestibule", "music", "library", "kitchen", "greenhouse", "tower", "nest"];
// the six pictures of a room: the page's query, and what the prototype is told to do (view button; evening; "only the first set and no finds")
const SIX = [
  { name: "main", q: "view=main&still=1", proto: { view: "v-main" } },
  { name: "door", q: "view=door&still=1", proto: { view: "v-door" } },
  { name: "near", q: "view=near&still=1", proto: { view: "v-throne" } },
  { name: "top", q: "view=top&still=1", proto: { view: "v-top" } },
  { name: "evening", q: "view=main&evening=1&still=1", proto: { view: "v-main", eve: true } },
  { name: "set0", q: "view=main&set=0&finds=0&still=1", proto: { view: "v-main", s0: true } },
];
const only = process.argv.slice(2);
if (!only.length) { console.error("usage: node castle-sheets.mjs <place...>"); process.exit(2); }
limit(1500000, "castle-sheets");
mkdirSync(RAW, { recursive: true });

// its own browser with no window by the common rules, when none answers on the port, and only that one is stopped at the end
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const tab = await openTab(1200, 800);
const click = (id) => tab.evaluate(`(() => { const e = document.getElementById(${JSON.stringify(id)}); if (!e) return "missing ${id}"; e.click(); return "ok"; })()`);
const stats = {};

async function protoInner(room, spec, file) {
  await tab.goto(INNER, 4500);
  await click(`r${ROOMS.indexOf(room)}`);
  await pause(1500);
  if (spec.view) await click(spec.view);
  if (spec.eve) await click("eve");
  if (spec.s0) await click("s0");
  if (spec.state) await click(spec.state);
  await pause(spec.wait ?? 3500);
  await tab.shoot(file);
}

const cells = [];
async function pair(place, name, mineUrl, protoDo, wait = 6000, label = name) {
  const mine = `${RAW}${place}-${name}-mine.png`;
  const proto = `${RAW}${place}-${name}-proto.png`;
  await tab.goto(mineUrl, wait);
  const m = await tab.measure(1500);
  stats[`${place}/${name}`] = { draws: m.draws, tris: m.tris, maxDraws: m.maxDraws, drawn: m.drawn, frames: m.frames };
  await tab.shoot(mine);
  // MINE=1: the page alone, with no picture of the prototype beside it
  if (process.env.MINE === "1") {
    cells.push([`${place}: ${label}`, mine]);
    return;
  }
  await protoDo(proto);
  cells.push([`${label} (the page)`, mine], [`${label} (the prototype)`, proto]);
}

function sheet(place) {
  const args = [];
  for (const [label, file] of cells) args.push("-label", label, file);
  const out = `${DIR}sheet-${place}.jpg`;
  const wide = place === "dragon";
  const r = spawnSync("montage", [...args, "-tile", wide ? "6x" : "4x", "-geometry", wide ? "480x300+3+3" : "640x400+4+4", "-font", "/System/Library/Fonts/Supplemental/Arial.ttf", "-pointsize", "16", "-background", "white", "-quality", "82", out], { encoding: "utf8", timeout: 120000 });
  console.log(r.status === 0 ? `sheet ${out}` : `RED montage ${place}: ${r.stderr}`);
  cells.length = 0;
}

for (const place of only) {
  if (ROOMS.includes(place) && place !== "nest") {
    // VIEWS=main,door: these pictures only
    for (const v of SIX.filter((one) => !process.env.VIEWS || process.env.VIEWS.split(",").includes(one.name))) await pair(place, v.name, `/castle-gallery?room=${place}&${v.q}`, (f) => protoInner(place, v.proto, f));
  } else if (place === "nest") {
    for (const v of SIX) await pair(place, v.name, `/castle-gallery?room=nest&${v.q}`, (f) => protoInner("nest", v.proto, f));
  } else if (place === "outer") {
    const six = [
      ["front", "stage=20&annexes=all&camera=front&still=1", "v-front", false],
      ["side", "stage=20&annexes=all&camera=side&still=1", "v-side", false],
      ["top", "stage=20&annexes=all&camera=top&still=1", "v-top", false],
      ["gate", "stage=20&annexes=all&camera=gate&still=1", "v-gate", false],
      ["night-front", "stage=20&annexes=all&camera=front&night=1&still=1", "v-front", true],
      ["court", "stage=20&annexes=all&camera=court&still=1", null, false],
    ];
    for (const [name, q, view, night] of six) {
      await pair(place, name, `/castle-outer?${q}`, async (f) => {
        await tab.goto(OUTER, 5000);
        for (const p of ["p-a", "p-b", "p-c"]) await click(p);
        await pause(1500);
        if (view) await click(view);
        else await tab.evaluate(`(() => { cam.position.set(0, 58, 24); ctl.target.set(0, 2, 2); ctl.update(); return "ok"; })()`).catch((e) => console.log("court camera of the prototype:", String(e).slice(0, 120)));
        if (night) await click("night");
        await pause(night ? 4500 : 2500);
        await tab.shoot(f);
      }, 7000);
    }
  } else if (place === "dragon") {
    // the rest states from three sides, then fire straight and fanned, day and evening
    for (const s of ["alert", "stand", "look", "lie", "sleep", "stretch", "fire", "fire2"]) {
      for (const v of [["main", "v-main"], ["door", "v-door"], ["top", "v-top"]]) {
        await pair("dragon", `${s}-${v[0]}`, `/castle-dragon?state=${s}&t=${s === "stretch" ? 4 : s.startsWith("fire") ? 2 : 8}&view=${v[0]}&still=1`, (f) => protoInner("nest", { view: v[1], state: `d-${s}`, wait: 3500 }, f), 5000, `${s} ${v[0]}`);
      }
    }
    for (const e of [false, true]) {
      for (const s of ["fire", "fire2"]) {
        await pair("dragon", `${s}-${e ? "eve" : "day"}`, `/castle-dragon?state=${s}&t=2&view=near${e ? "&evening=1" : ""}`, (f) => protoInner("nest", { view: "v-throne", state: `d-${s}`, eve: e, wait: 3500 }, f), 5000, `${s} ${e ? "evening" : "day"}`);
      }
    }
  } else {
    console.error(`RED unknown place ${place}`);
    continue;
  }
  writeFileSync(`${RAW}${place}.json`, JSON.stringify(stats, null, 1));
  if (process.env.MINE !== "1") sheet(place);
}
// MINE=1: every place asked for on one sheet
if (process.env.MINE === "1") sheet("mine");
for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
await tab.close();
await own?.stop();
process.exit(0);
