// the passage of cubes (src/world/travel/), seen and timed in the walk of the game: every change of place that has it, at 1280x800 and 844x390, by day and by night, and once with less motion.
// for each change of place, two goes (the second from the same point again):
//   - the timed go: every frame from the press to the hero that can be led (the worst, how many over 20 and over 50 ms), the long tasks of the page (PerformanceObserver) with what ran in
//     them (a sampling profile of the page, the functions by their own time in each task of 50 ms or more), the time to the hero that can be led, and the sounds the passage asked for
//   - the seen go: the frames of the screen as they came (a screencast), twelve of them from the press to the end kept as a strip, and the last frame of the blocks against the first frame of
//     the world (the seam, as a mean difference of the pixels)
// the strips and the numbers go to shots/travel/, the page for the owner to .local/transition/strips.html.
//   CDP_PORT=9431 node scripts/browser/travel-look.mjs          (ONLY=atlas-square,door-in to run some; SIZES=1280 or 844; TIMES=day or night; NO_REDUCED=1)
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9431;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "travel";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
const PAGE_DIR = new URL("../../.local/transition/", import.meta.url).pathname;
mkdirSync(PAGE_DIR, { recursive: true });
// LIMIT_S: how long the whole run may go (the full matrix is about an hour); REBUILD=<log of a run>: no browser, the page and results.json made again from that run's lines and its frames
const REBUILD = process.env.REBUILD ?? null;
limit((Number(process.env.LIMIT_S) || 3000) * 1000, "travel-look");
const own = REBUILD || (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 150) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(150);
  }
  return false;
};
const SEED = `(async () => {
  const { storeCastle } = await import("/src/lib/castle.ts");
  const { previewState } = await import("/src/castle/state/preview.ts");
  storeCastle(previewState("built"));
  await (await import("/src/i18n.ts")).default.changeLanguage(${JSON.stringify(process.env.LANG_UI ?? "en")});
  return "seeded";
})()`;

/** the counts of the sounds of each engine apart: the castle's ambience, and the engine a page without it plays the passage with (src/lib/travelPages.ts) */
const SOUNDS = `(() => ({ ambience: window.__ambience?.soundCounts?.() ?? null, page: window.__pageSound?.() ?? null }))()`;
/** the travel sounds one engine asked for and gave to the browser between two counts, as "asked/played" */
function travelOf(s0, s1) {
  const out = {};
  for (const [k, v] of Object.entries(s1?.called ?? {})) {
    if (!k.startsWith("travel.")) continue;
    const was = s0?.called?.[k] ?? 0;
    const played = (s1?.played?.[k] ?? 0) - (s0?.played?.[k] ?? 0);
    if (v - was) out[k] = `${v - was}/${played}`;
  }
  return out;
}

/** what the page keeps of every frame: its moment and the phase of the passage; the long tasks; the moment of the press and of the hero that can be led */
const INSTRUMENT = `(() => {
  if (window.__tl) return "kept";
  // the canvas whose passage goes, else the last canvas of a world on the page
  const canvas = () => {
    const all = [...document.querySelectorAll("canvas")].filter((c) => typeof c.__travel === "function");
    return all.find((c) => { const t = c.__travel(); return t && t.phase !== "idle"; }) ?? all[all.length - 1] ?? null;
  };
  const tl = { frames: [], long: [], press: 0, ready: 0, began: false, want: null, target: null, canvas };
  tl.reset = () => { tl.frames.length = 0; tl.long.length = 0; tl.press = 0; tl.ready = 0; tl.began = false; tl.after = false; };
  window.__tl = tl;
  new PerformanceObserver((list) => { for (const e of list.getEntries()) tl.long.push({ start: e.startTime, duration: e.duration, name: e.name, by: (e.attribution ?? []).map((a) => a.containerType + ":" + (a.containerSrc || a.containerName || a.name)).join(",") }); }).observe({ entryTypes: ["longtask"] });
  const tick = (now) => {
    const t = canvas()?.__travel?.() ?? null;
    const phase = t ? t.phase : "none";
    if (tl.press) {
      tl.frames.push([now, phase]);
      if (phase !== "idle" && phase !== "none") tl.began = true;
      if (!tl.ready && tl.want) {
        const w = window.__walk?.where?.();
        const state = document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state");
        const settled = phase === "idle" || phase === "fire" || phase === "none";
        const waitedOut = now - tl.press > 1500;
        // on another page (or another world) the passage is played by its own canvas: it is there once that canvas has played it (or 3 s went by with none)
        const page = tl.until ? tl.until() : false;
        if (page && !settled) tl.after = true;
        const there = tl.until ? page && (tl.after || now - tl.press > 3000) : w && w.phase === "walk" && state === "walk" && (tl.target === "*" || w.place === tl.target);
        if (there && settled && (tl.began || waitedOut)) tl.ready = now;
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return "made";
})()`;

/** the changes of place: where the hero has to be first (`from`), the press, and the place it comes to */
const CASES = [
  { id: "atlas-square", title: "Атлас в деревне → площадь", before: { 1280: 520, 844: 505 }, rule: "jump", from: "world", target: "world", press: "atlas:to-square" },
  { id: "atlas-camp", title: "Атлас в деревне → лагерь", before: { 1280: 520, 844: 505 }, rule: "jump", from: "world", target: "world", press: "atlas:to-camp" },
  { id: "atlas-castle", title: "Атлас → «к замку»", before: { 1280: 520, 844: 505 }, rule: "jump", from: "world", target: "world", press: `window.__goPlace("castle")` },
  { id: "atlas-room", title: "Атлас → комната замка (библиотека)", before: { 1280: 600, 844: 530 }, rule: "cover", from: "world", target: "library", press: `window.__goRoom("library")` },
  { id: "room-square", title: "Комната → площадь (атлас)", before: { 1280: 600, 844: 530 }, rule: "cover", from: "library", target: "world", press: `window.__goPlace("village")` },
  { id: "gate-in", title: "Деревня → замок через ворота (F)", before: { 1280: 2158, 844: 2158 }, rule: "cover", from: "world-gate", target: "vestibule", press: `(() => { const d = window.__walk.doors().find((x) => x.to === "vestibule"); const s = window.__walk.signs().find((x) => x.to === "vestibule"); const id = d?.id ?? s?.door; return id ? window.__walk.go(id) : "no door: " + JSON.stringify(window.__walk.doors().map((x) => x.to)); })()` },
  { id: "door-in", title: "Вестибюль → комната (дверь)", before: { 1280: 650, 844: 650 }, rule: "cover", from: "vestibule", target: "*room", press: `(() => { const d = window.__walk.doors().find((x) => x.to !== "world" && x.to !== "nest" && x.state === "open"); window.__tl.target = d ? d.to : null; return d ? window.__walk.go(d.id) : "no door"; })()` },
  { id: "door-out", title: "Комната → вестибюль (дверь)", before: { 1280: 650, 844: 650 }, rule: "cover", from: "*room", target: "vestibule", press: `(() => { const d = window.__walk.doors().find((x) => x.to === "vestibule"); return d ? window.__walk.go(d.id) : "no door"; })()` },
  { id: "gate-out", title: "Замок → деревня (дверь вестибюля)", before: { 1280: 1752, 844: 1752 }, rule: "cover", from: "vestibule", target: "world", press: `(() => { const d = window.__walk.doors().find((x) => x.to === "world"); return d ? window.__walk.go(d.id) : "no door"; })()` },
  // the pages: the menu's picture, the sandbox, the view from above, the main menu
  { id: "menu-walk", title: "Меню → прогулка (плоскость перед камерой)", before: { 1280: 400, 844: 400 }, rule: "cover", from: "menu", target: "*", press: `(() => { const b = document.querySelector('[data-game="start.continue"]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]'); b?.click(); return b ? "pressed" : "no item"; })()` },
  { id: "sandbox-in", title: "Атлас → песочница (страница)", before: { 1280: 400, 844: 300 }, rule: "cover", from: "world", target: "world", until: `location.pathname !== "/castle" && location.pathname !== "/"`, press: `window.__goPlace("sandbox")` },
  { id: "sandbox-out", title: "Песочница → прогулка", before: { 1280: 474, 844: 501 }, rule: "cover", from: "sandbox", target: "*", press: `(() => { const b = document.querySelector('[data-game="home"]'); b?.click(); return b ? "pressed" : "no back"; })()` },
  { id: "castle-sign", title: "Табличка замка → вид сверху", before: { 1280: 320, 844: 320 }, rule: "cover", from: "sign:castle", target: "world", until: `document.querySelector('[data-castle="walk"]')`, press: `(() => { const b = document.querySelector('[data-game="sign.prompt"]'); b?.click(); return b ? "pressed" : "no prompt"; })()` },
  { id: "above-walk", title: "Вид сверху → прогулка", before: { 1280: 400, 844: 400 }, rule: "cover", from: "above", target: "*", press: `(() => { const b = document.querySelector('[data-castle="walk"]'); b?.click(); return b ? "pressed" : "no button"; })()` },
  { id: "house-in", title: "Табличка дома → страница дома", before: { 1280: 330, 844: 330 }, rule: "cover", from: "sign:house", target: "world", until: `location.pathname.includes("/house/")`, press: `(() => { const b = document.querySelector('[data-game="sign.prompt"]'); b?.click(); return b ? "pressed" : "no prompt"; })()` },
  { id: "house-out", title: "Дом → прогулка", before: { 1280: 577, 844: 680 }, rule: "cover", from: "house", target: "*", press: `(() => { const b = document.querySelector('[data-game="home"]'); b?.click(); return b ? "pressed" : "no back"; })()` },
  // a place of the camp: its dialogue at the side, the building training chosen at once (as a quick child would), its world put together from the whirl
  { id: "camp-run", title: "Лагерь → тренировка (мир сбоку)", before: { 1280: 650, 844: 650 }, rule: "cover", from: "sign:camp", target: "world", until: `document.querySelector('[data-game="camp.scene"] canvas')`, press: `(() => { const b = document.querySelector('[data-game="sign.prompt"]'); b?.click(); const pick = () => { const t = document.querySelector('[data-training="build"]'); const e = document.querySelector('[data-example="addition"]'); if (e) return e.click(); t?.click(); requestAnimationFrame(pick); }; requestAnimationFrame(pick); return b ? "pressed" : "no prompt"; })()` },
  { id: "pause-menu", title: "Колесо (пауза) → главное меню", before: { 1280: 100, 844: 65 }, rule: "cover", from: "pause", target: "world", until: `(${STATE}).startsWith("start")`, press: `(() => { const b = document.querySelector('[data-wheel="pause.menu"]'); b?.click(); return b ? "pressed" : "no item"; })()` },
];

const wanted = process.env.ONLY ? process.env.ONLY.split(",") : null;
const sizes = [[1280, 800, false], [844, 390, true]].filter(([w]) => !process.env.SIZES || process.env.SIZES.split(",").includes(String(w)));
const times = ["day", "night"].filter((t) => !process.env.TIMES || process.env.TIMES.split(",").includes(t));

async function walk(tab, night) {
  tab.night = night;
  await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
  await tab.evaluate(SEED);
  await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  // a real press of the mouse in the corner first (the browser lets a page sound only after one), as the child's first press would
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: 2, y: 2, button: "left", clickCount: 1 });
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  await until(tab, `window.__walk && window.__walk.where().phase === "walk"`, 30000);
  // THIRD=1: the camera behind the hero, so the hero is seen put together first
  if (process.env.THIRD) await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
  await pause(2500);
  await tab.evaluate(INSTRUMENT);
}

const key = async (tab, k, code, vk) => {
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, text: k });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk });
};

/** the atlas opened on the page of the village, its beacon ready to be pressed; the press itself is given with the moment */
async function atlasReady(tab, beacon) {
  await key(tab, "m", "KeyM", 77);
  await until(tab, `document.querySelector('[data-slot="castle-atlas"] [data-part="layer"]')?.getAttribute("data-phase") === "open"`, 15000);
  await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-tab="village"]')?.click(); "ok"`);
  return until(tab, `!document.querySelector('[data-slot="castle-atlas"] [data-part="pages"][data-turning]') && document.querySelector('[data-slot="castle-atlas"] [data-spread]:not([inert]) [data-page="village"] [data-beacon="${beacon}"]')`, 15000);
}
const pressOf = (c) => (c.press.startsWith("atlas:") ? `document.querySelector('[data-slot="castle-atlas"] [data-spread]:not([inert]) [data-page="village"] [data-beacon="${c.press.slice(6)}"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true }))` : c.press);

/** the hero put where the change of place begins: in the world, at the castle's gate, in the vestibule, in a room */
async function bring(tab, from) {
  const where = () => tab.evaluate(`JSON.stringify(window.__walk?.where?.() ?? null)`).then(JSON.parse);
  const settle = async (place) => {
    await until(tab, `(() => { const w = window.__walk?.where?.(); const t = window.__tl?.canvas()?.__travel?.(); return w && w.phase === "walk" && ${place ? `w.place === ${JSON.stringify(place)}` : "true"} && ${STATE} === "walk" && (!t || t.phase === "idle"); })()`, 30000);
    await pause(1800);
  };
  const onCastle = () => until(tab, `location.pathname === "/castle" || location.pathname === "/"`, 100);
  // a page outside the walk (the sandbox, a house): back into the walk first by its own link
  if (!(await onCastle()) || (await tab.evaluate(STATE)) !== "walk") {
    if (!(await onCastle())) await tab.evaluate(`document.querySelector('[data-game="home"]')?.click(); "ok"`);
    else if (String(await tab.evaluate(STATE)).startsWith("start")) await tab.evaluate(`(document.querySelector('[data-game="start.continue"]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]'))?.click(); "ok"`);
    else if (String(await tab.evaluate(STATE)).startsWith("pause")) await tab.evaluate(`document.querySelector('[data-game="pause.continue"]') ? document.querySelector('[data-game="pause.continue"]').click() : document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]')?.click(); "ok"`);
    else if (String(await tab.evaluate(STATE)).startsWith("task")) await key(tab, "Escape", "Escape", 27);
    else if (String(await tab.evaluate(STATE)).startsWith("overview")) await tab.evaluate(`document.querySelector('[data-castle="walk"]')?.click(); "ok"`);
    await settle(null);
    await tab.evaluate(INSTRUMENT);
  }
  if (from === "menu") {
    // the game opened afresh: the main menu over its kept picture, as the child sees it first
    await tab.goto(`/castle${tab.night ? "?night=1" : ""}`, 3000);
    await until(tab, `(${STATE}).startsWith("start") && document.querySelector('[data-game="start.continue"]')`, 30000);
    for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: 2, y: 2, button: "left", clickCount: 1 });
    await pause(3500);
    await tab.evaluate(INSTRUMENT);
    if (process.env.THIRD) await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
    return "menu";
  }
  if (from === "pause") {
    // the main menu is an item of the wheel (C). after the camp's training its world and dialogue stay open and the wheel does not come: the game is opened afresh into the walk first
    if (!(await until(tab, `!document.querySelector('[data-game="camp.scene"]')`, 100))) {
      await tab.goto(`/castle${tab.night ? "?night=1" : ""}`, 3000);
      await until(tab, `(${STATE}).startsWith("start") && document.querySelector('[data-game="start.continue"]')`, 30000);
      for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: 2, y: 2, button: "left", clickCount: 1 });
      await tab.evaluate(`document.querySelector('[data-game="start.continue"]')?.click(); "ok"`);
      await settle(null);
      await tab.evaluate(INSTRUMENT);
    }
    for (let n = 0; n < 3; n++) {
      await key(tab, "c", "KeyC", 67);
      if (await until(tab, `document.querySelector('[data-wheel="pause.menu"]')`, 4000)) break;
      // a dialogue left open (the camp's) or the focus in it: shut, back to the walk, and again
      await key(tab, "Escape", "Escape", 27);
      await settle(null);
    }
    await pause(600);
    return "pause";
  }
  if (from === "above") {
    await bring(tab, "sign:castle");
    await tab.evaluate(`document.querySelector('[data-game="sign.prompt"]')?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("overview") && document.querySelector('[data-castle="walk"]')`, 15000);
    await pause(3000);
    return from;
  }
  if (from === "sandbox" || from === "house") {
    if (from === "sandbox") await tab.evaluate(`window.__goPlace("sandbox"); "ok"`);
    else {
      await bring(tab, "sign:house");
      await tab.evaluate(`document.querySelector('[data-game="sign.prompt"]')?.click(); "ok"`);
    }
    await until(tab, `location.pathname !== "/castle" && location.pathname !== "/"`, 15000);
    await pause(3000);
    return from;
  }
  if (from.startsWith("sign:")) {
    const kind = from.slice(5);
    const put = await tab.evaluate(`(() => { const s = (window.__signs?.() ?? []).find((x) => x.kind === ${JSON.stringify(kind)}); if (!s) return "no sign"; window.__walkTo(s.x + 0.6, s.z + 0.6, Math.atan2(-0.6, -0.6), true); return "put"; })()`);
    if (put !== "put") return put;
    await settle("world");
    await until(tab, `document.querySelector('[data-game="sign.prompt"]')`, 3000);
    return from;
  }
  let w = await where();
  const isRoom = (p) => p && p !== "world" && p !== "vestibule";
  if (from === "world" && w.place !== "world") {
    await tab.evaluate(`window.__goPlace("village"); "ok"`);
    await settle("world");
  }
  if (from === "world-gate") {
    if (w.place !== "world") (await tab.evaluate(`window.__goPlace("village"); "ok"`), await settle("world"));
    await tab.evaluate(`window.__goPlace("castle"); "ok"`);
    await settle("world");
  }
  if (from === "vestibule" && w.place !== "vestibule") {
    await tab.evaluate(`window.__goRoom("vestibule"); "ok"`);
    await settle("vestibule");
  }
  if (from === "library" && w.place !== "library") {
    await tab.evaluate(`window.__goRoom("library"); "ok"`);
    await settle("library");
  }
  if (from === "*room" && !isRoom(w.place)) {
    await tab.evaluate(`window.__goRoom("library"); "ok"`);
    await settle("library");
  }
  w = await where();
  return w?.place ?? null;
}

/** the timed go */
async function timed(tab, c) {
  if (c.press.startsWith("atlas:") && !(await atlasReady(tab, c.press.slice(6)))) return { error: "the atlas did not open on its beacon" };
  const sounds0 = JSON.parse(await tab.evaluate(`JSON.stringify(${SOUNDS})`));
  await tab.send("Profiler.enable");
  await tab.send("Profiler.setSamplingInterval", { interval: 500 });
  await tab.send("Profiler.start");
  // a mark in both clocks: a function of a known name runs 6 ms from a known moment of the page, and its samples in the profile say where that moment is in the profile's clock
  const startPage = await tab.evaluate(`(function __travelMark() { const t = performance.now(); while (performance.now() - t < 6) {} return t; })()`);
  // HOLD=ms: the new scene is held "not ready" that long after the press (data-travel-hold), as a slow load would: the whirl has to go round until it is let go
  const hold = Number(process.env.HOLD) || 0;
  const holding = hold ? `document.documentElement.setAttribute("data-travel-hold", ""); window.__holdUntil = performance.now() + ${hold}; const off = () => performance.now() >= window.__holdUntil ? document.documentElement.removeAttribute("data-travel-hold") : requestAnimationFrame(off); requestAnimationFrame(off);` : "";
  const said = await tab.evaluate(`(() => { ${holding} window.__tl.reset(); window.__tl.until = ${c.until ? `() => (${c.until})` : "null"}; window.__tl.target = ${JSON.stringify(c.target)}; window.__tl.want = true; window.__tl.press = performance.now(); const r = ${pressOf(c)}; return String(r); })()`);
  const done = await until(tab, `window.__tl.ready > 0`, 15000);
  // never there: where the walk stands then, for the log
  const stuck = done ? null : await tab.evaluate(`JSON.stringify({ where: window.__walk?.where?.() ?? null, busy: window.__walk?.busy?.() ?? null, paused: document.querySelector('[data-slot="game"]')?.getAttribute("data-travel"), held: document.documentElement.hasAttribute("data-scene-held"), attrs: [...document.documentElement.attributes].map((a) => a.name), state: ${STATE}, target: window.__tl.target, travel: window.__tl.canvas()?.__travel?.() ?? null })`).catch((e) => String(e));
  if (stuck) console.log(`    stuck: ${stuck}`);
  await pause(2600);
  const { result } = await tab.send("Profiler.stop");
  await tab.send("Profiler.disable");
  const tl = JSON.parse(await tab.evaluate(`JSON.stringify({ frames: window.__tl.frames, long: window.__tl.long, press: window.__tl.press, ready: window.__tl.ready, target: window.__tl.target, travel: window.__tl.canvas()?.__travel?.() ?? null })`));
  const sounds1 = JSON.parse(await tab.evaluate(`JSON.stringify(${SOUNDS})`));
  // the frames from the press to the hero that can be led (and half a second after)
  const end = (tl.ready || tl.press + 15000) + 500;
  const f = tl.frames.filter(([t]) => t >= tl.press && t <= end);
  const gaps = f.slice(1).map(([t], i) => t - f[i][0]);
  const first = f.length ? f[0][0] - tl.press : null;
  // the long tasks of the go, with the functions that ran in each (by their own time in the samples of the profile)
  const p = result.profile;
  const byId = new Map(p.nodes.map((n) => [n.id, n]));
  const raw = [];
  let at = p.startTime;
  for (let i = 0; i < p.samples.length; i++) {
    at += p.timeDeltas[i];
    raw.push([at / 1000, p.samples[i]]);
  }
  const marked = raw.find(([, id]) => byId.get(id)?.callFrame.functionName === "__travelMark");
  const offset = marked ? marked[0] - startPage : p.startTime / 1000 - startPage;
  const times = raw.map(([t, id]) => [t - offset, id]);
  const long = tl.long.filter((l) => l.start >= tl.press - 50 && l.start <= end).map((l) => {
    const own = new Map();
    for (const [t, id] of times) {
      if (t < l.start || t > l.start + l.duration) continue;
      const n = byId.get(id);
      const cf = n.callFrame;
      const name = `${cf.functionName || "(anon)"} ${cf.url.split("/").slice(-2).join("/").replace(/\?.*$/, "")}:${cf.lineNumber + 1}`;
      own.set(name, (own.get(name) ?? 0) + 0.5);
    }
    const top = [...own.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, ms]) => `${n} ${ms.toFixed(1)} ms`);
    return { at: Math.round(l.start - tl.press), ms: Math.round(l.duration), top };
  });
  // the sounds of the passage asked for, and given to the browser (called/played)
  // each engine counted apart; the row's sounds are the ambience's if it played the passage, else the page engine's (never the two added)
  const byAmbience = travelOf(sounds0?.ambience, sounds1?.ambience);
  const byPage = travelOf(sounds0?.page, sounds1?.page);
  const travelSounds = Object.keys(byAmbience).length ? byAmbience : byPage;
  const engine = Object.keys(byAmbience).length ? (Object.keys(byPage).length ? "both" : "ambience") : Object.keys(byPage).length ? "page" : "none";
  const own = engine === "page" ? "page" : "ambience";
  const sounds1All = sounds1?.[own] ?? null;
  const sounds0All = sounds0?.[own] ?? null;
  return {
    said,
    ready: done ? Math.round(tl.ready - tl.press) : null,
    firstFrame: first === null ? null : Math.round(first),
    frames: f.length,
    worst: Math.round(Math.max(0, ...gaps)),
    over20: gaps.filter((g) => g > 20).length,
    over50: gaps.filter((g) => g > 50).length,
    long,
    sounds: travelSounds,
    soundEngine: engine,
    soundsAmbience: byAmbience,
    soundsPage: byPage,
    soundContext: sounds1All?.context ?? null,
    // why sounds of the go were not played, in the engine that played it (any sound: the reasons are counted together)
    silent: Object.fromEntries(Object.entries(sounds1All?.silent ?? {}).map(([k, v]) => [k, v - (sounds0All?.silent?.[k] ?? 0)]).filter(([, v]) => v > 0)),
    travel: tl.travel,
  };
}

/** the seen go: the screencast, twelve frames kept, and the seam */
async function seen(tab, c, name) {
  if (c.press.startsWith("atlas:") && !(await atlasReady(tab, c.press.slice(6)))) return { error: "the atlas did not open on its beacon" };
  const frames = [];
  tab.hook.onEvent = (m) => {
    if (m.method !== "Page.screencastFrame") return;
    frames.push({ at: m.params.metadata.timestamp * 1000, data: m.params.data });
    tab.send("Page.screencastFrameAck", { sessionId: m.params.sessionId }).catch(() => {});
  };
  // the seam: the page keeps the last frame of the blocks and the first frame of the world after them, small, as it drew them
  await tab.evaluate(`(() => {
    const tl = window.__tl;
    const c = tl.canvas();
    const small = (into) => { const k = document.createElement("canvas"); k.width = 320; k.height = Math.round(320 * c.height / c.width); k.getContext("2d").drawImage(c, 0, 0, k.width, k.height); return k; };
    tl.seam = { last: null, first: null, lastPhase: "", firstPhase: "" };
    let was = "idle";
    const look = () => {
      const t = c.__travel?.();
      const phase = t ? t.phase : "none";
      if (tl.press && !tl.seam.first) {
        if (phase === "settle") (tl.seam.last = small(), tl.seam.lastPhase = phase);
        else if (was === "settle") (tl.seam.first = small(), tl.seam.firstPhase = phase);
      }
      was = phase;
      if (!tl.seam.first && performance.now() - (tl.press || performance.now()) < 15000) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
    return "ok";
  })()`);
  await tab.send("Page.startScreencast", { format: "jpeg", quality: 80, everyNthFrame: 1 });
  await pause(300);
  const origin = await tab.evaluate(`performance.timeOrigin`);
  const hold = Number(process.env.HOLD) || 0;
  const holding = hold ? `document.documentElement.setAttribute("data-travel-hold", ""); window.__holdUntil = performance.now() + ${hold}; const off = () => performance.now() >= window.__holdUntil ? document.documentElement.removeAttribute("data-travel-hold") : requestAnimationFrame(off); requestAnimationFrame(off);` : "";
  const pressAt = await tab.evaluate(`(() => { ${holding} window.__tl.reset(); window.__tl.until = ${c.until ? `() => (${c.until})` : "null"}; window.__tl.target = ${JSON.stringify(c.target)}; window.__tl.want = true; window.__tl.press = performance.now(); ${pressOf(c)}; return window.__tl.press; })()`);
  await until(tab, `window.__tl.ready > 0`, 15000);
  const readyAt = await tab.evaluate(`window.__tl.ready`);
  await pause(700);
  await tab.send("Page.stopScreencast");
  tab.hook.onEvent = null;
  const seam = JSON.parse(await tab.evaluate(`(() => {
    const s = window.__tl.seam;
    if (!s.last || !s.first) return JSON.stringify(null);
    const a = s.last.getContext("2d").getImageData(0, 0, s.last.width, s.last.height).data;
    const b = s.first.getContext("2d").getImageData(0, 0, s.first.width, s.first.height).data;
    let sum = 0, big = 0;
    for (let i = 0; i < a.length; i += 4) { const d = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3; sum += d; if (d > 24) big++; }
    return JSON.stringify({ mean: Math.round(sum / (a.length / 4) * 100) / 100, over24: Math.round(big / (a.length / 4) * 10000) / 100, last: s.last.toDataURL("image/png"), first: s.first.toDataURL("image/png"), firstPhase: s.firstPhase });
  })()`));
  const press = origin + pressAt;
  const ready = origin + (readyAt || pressAt + 4000);
  const inside = frames.filter((x) => x.at >= press - 40 && x.at <= ready + 250);
  const strip = [];
  // a frame every 100 ms from the press to the hero that can be led (and one after)
  const count = Math.min(60, Math.ceil((ready - press) / 100) + 2);
  for (let k = 0; k < count && inside.length; k++) {
    const want = press + k * 100;
    let best = inside[0];
    for (const x of inside) if (Math.abs(x.at - want) < Math.abs(best.at - want)) best = x;
    const file = `${name}-${String(k).padStart(2, "0")}.jpg`;
    writeFileSync(`${DIR}${file}`, Buffer.from(best.data, "base64"));
    strip.push({ file, ms: Math.round(best.at - press) });
  }
  if (seam) {
    writeFileSync(`${DIR}${name}-seam-last.png`, Buffer.from(seam.last.split(",")[1], "base64"));
    writeFileSync(`${DIR}${name}-seam-first.png`, Buffer.from(seam.first.split(",")[1], "base64"));
  }
  return { strip, seam: seam && { mean: seam.mean, over24: seam.over24, firstPhase: seam.firstPhase }, screencastFrames: inside.length };
}

const results = [];
/** the rows of a run read back from its lines (REBUILD): the numbers as it printed them, the strip from the frames it kept (one every 100 ms) */
function rebuild(log) {
  const LINE = /^(\d+) (day|night)( still)? ([\w-]+): ready (\S+) ms .*?first frame (\S+) ms, worst (\S+) ms, >20 (\S+), >50 (\S+), long (.*?), sounds (\{.*?\}) ctx (\S+) silent (\{.*?\}), seam (null|\{.*?\}), blocks/;
  const files = readdirSync(DIR);
  const num = (s) => (s === "-" ? null : Number(s));
  for (const line of readFileSync(log, "utf8").split("\n")) {
    const m = LINE.exec(line);
    if (!m) continue;
    const [, w, time, still, id, ready, first, worst, over20, over50, long, sounds, ctx, silent, seam] = m;
    const c = CASES.find((x) => x.id === id);
    if (!c) continue;
    const name = `${id}-${w}-${time}${still ? "-still" : ""}`;
    const strip = files.filter((f) => f.startsWith(`${name}-`) && /-\d\d\.jpg$/.test(f) && f.length === name.length + 7).sort().map((file) => ({ file, ms: Number(file.slice(-6, -4)) * 100 }));
    results.push({
      case: id, title: c.title, w: Number(w), time, reduced: !!still, before: c.before[w], rule: c.rule,
      timed: { ready: num(ready), firstFrame: num(first), worst: num(worst), over20: num(over20), over50: num(over50), long: long === "none" ? [] : long.split(" ").map((x) => ({ ms: Number(x.split("@")[0]), at: Number(x.split("@")[1]) })), sounds: JSON.parse(sounds), soundContext: ctx, silent: JSON.parse(silent) },
      seen: { strip, seam: JSON.parse(seam) },
    });
  }
}
/** the page and the numbers, written after every row (a run cut short keeps what it did), the rows of runs before kept with MERGE=1 */
function save() {
  const keyOf = (r) => `${r.case}|${r.w}|${r.time}|${r.reduced}`;
  let all = results;
  if (process.env.MERGE) {
    let was = [];
    try {
      was = JSON.parse(readFileSync(`${DIR}results.json`, "utf8"));
    } catch {
      was = [];
    }
    const fresh = new Set(results.map(keyOf));
    all = [...was.filter((r) => !fresh.has(keyOf(r))), ...results];
  }
  writeFileSync(`${DIR}results.json`, JSON.stringify(all, null, 2));
  writeFileSync(`${PAGE_DIR}strips.html`, page(all));
}
if (REBUILD) {
  rebuild(REBUILD);
  save();
  console.log(`rebuilt ${results.length} rows`);
  process.exit(0);
}
try {
  const runs = [];
  for (const [w, h, mobile] of sizes) for (const time of times) runs.push({ w, h, mobile, time, reduced: false });
  if (!process.env.NO_REDUCED) for (const [w, h, mobile] of sizes) runs.push({ w, h, mobile, time: "day", reduced: true });
  for (const run of runs) {
    const tab = await openTab(run.w, run.h, { mobile: run.mobile, reduced: run.reduced });
    await walk(tab, run.time === "night");
    for (const c of CASES) {
      if (wanted && !wanted.includes(c.id)) continue;
      if (run.reduced && !["atlas-square", "atlas-room", "door-in", "menu-walk", "sandbox-in"].includes(c.id)) continue;
      const name = `${c.id}-${run.w}-${run.time}${run.reduced ? "-still" : ""}`;
      const row = { case: c.id, title: c.title, w: run.w, time: run.time, reduced: run.reduced, before: c.before[run.w], rule: c.rule };
      try {
        const from = await bring(tab, c.from);
        row.from = from;
        if (c.target === "*room") c.target = null;
        row.timed = await timed(tab, { ...c, target: c.target ?? "library" });
        // back to where it began, for the seen go
        await pause(500);
        await bring(tab, c.from === "*room" ? "*room" : c.from);
        row.seen = await seen(tab, { ...c, target: c.target ?? "library" }, name);
      } catch (e) {
        row.error = String(e).slice(0, 300);
      }
      const t = row.timed;
      console.log(`${run.w} ${run.time}${run.reduced ? " still" : ""} ${c.id}: ready ${t?.ready ?? "-"} ms (before ${row.before}), first frame ${t?.firstFrame ?? "-"} ms, worst ${t?.worst ?? "-"} ms, >20 ${t?.over20 ?? "-"}, >50 ${t?.over50 ?? "-"}, long ${t?.long?.map((l) => `${l.ms}@${l.at}`).join(" ") || "none"}, sounds ${t?.soundEngine ?? "-"} ${JSON.stringify(t?.sounds ?? {})} (ambience ${JSON.stringify(t?.soundsAmbience ?? {})}, page ${JSON.stringify(t?.soundsPage ?? {})}) ctx ${t?.soundContext ?? "-"} silent ${JSON.stringify(t?.silent ?? {})}, seam ${JSON.stringify(row.seen?.seam ?? null)}, blocks ${JSON.stringify(t?.travel ?? null)}${row.error ? ` ERROR ${row.error}` : ""}${t?.error ? ` ERROR ${t.error}` : ""}`);
      for (const l of t?.long ?? []) if (l.ms >= 50) console.log(`    long ${l.ms} ms at ${l.at}: ${l.top.join(" | ")}`);
      results.push(row);
      save();
    }
    console.log(`    console: ${[...new Set(tab.lines)].filter((l) => !/tanstack/i.test(l)).slice(0, 6).join(" | ") || "clean"}`);
    await tab.close();
  }
} finally {
  // MERGE=1: the rows of this run take the place of the same rows of the runs before, the others are kept (one page for every run)
  save();
  await own?.stop();
}

/** the page for the owner: every change of place, its twelve frames from the press to the hero that can be led, and its numbers, in Russian */
function page(rows) {
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const load = process.env.LOAD ?? "";
  const blocks = rows.map((r) => {
    const t = r.timed ?? {};
    const when = `${r.w === 1280 ? "1280×800" : "844×390"}, ${r.time === "night" ? "ночь" : "день"}${r.reduced ? ", меньше движения" : ""}`;
    const limit = r.rule === "jump" ? r.before + 600 : r.before;
    const ok = t.ready != null && t.ready <= limit;
    const frames = (r.seen?.strip ?? []).map((f) => `<figure><img src="../../shots/travel/${f.file}" loading="lazy"><figcaption>${f.ms} мс</figcaption></figure>`).join("");
    const seam = r.seen?.seam ? `шов: средняя разница ${r.seen.seam.mean} из 255, пикселей с разницей больше 24: ${r.seen.seam.over24}%` : "шов: не пойман";
    return `<section><h2>${esc(r.title)} <small>${when}</small></h2>
<p class="${ok ? "ok" : "bad"}">до управления ${t.ready ?? "нет"} мс (было ${r.before}, предел ${limit}) · худший кадр ${t.worst ?? "нет"} мс · кадров дольше 20 мс: ${t.over20 ?? "нет"}, дольше 50 мс: ${t.over50 ?? "нет"} · длинных задач: ${(t.long ?? []).length} · ${seam}</p>
<p class="sound">звуки (запрошено/сыграно): ${esc(Object.entries(t.sounds ?? {}).map(([k, v]) => `${k.replace("travel.", "")} ${v}`).join(", ") || "нет")}</p>
<div class="strip">${frames}</div></section>`;
  });
  return `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>Переход кубиками: раскадровки</title>
<style>body{font:15px/1.4 system-ui,sans-serif;background:#1b1830;color:#efe8f5;margin:24px}h1{font-size:22px}h2{font-size:17px;margin:28px 0 6px}small{color:#b9b0c9;font-weight:400}.strip{display:grid;grid-template-columns:repeat(8,1fr);gap:6px}figure{margin:0}img{width:100%;display:block;border-radius:4px}figcaption{font-size:12px;color:#b9b0c9}.ok{color:#9fe39a}.bad{color:#ffb4a8}.sound{color:#cfc6dd;font-size:13px}</style></head><body>
<h1>Переход кубиками: кадр каждые 100 мс от нажатия до героя, которым можно управлять</h1>
<p>Снято скриптом scripts/browser/travel-look.mjs${load ? `, средняя загрузка машины при замере: ${esc(load)}` : ""}. Зелёным — время укладывается в предел задания, красным — нет.</p>
${blocks.join("\n")}
</body></html>`;
}
process.exit(0);
