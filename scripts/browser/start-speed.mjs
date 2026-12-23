// how fast the start page (/) comes: measured cold (nothing kept: no cache of the browser, no storage of the site) and again (a second visit of the same page), at two sizes of window.
//   node scripts/browser/start-speed.mjs measure [runs] [label]   runs of each (5 by default); medians are printed and every run is kept in shots/start-speed/<label>.json
//   node scripts/browser/start-speed.mjs shots                    the start page at 1280x800 and 844x390, by day and by night: the picture drawn live (the first visit) and the one
//                                                                  shown again from the kept snapshot (the second visit), each alone and the two side by side, in shots/start-speed/
// what is measured, in ms from the start of the navigation:
//   menu    the button "play" of the main menu is on the page and seen
//   usable  a task posted when the menu came has run: the main thread was free to take a press
//   picture the layer of the picture says data-ready
//   live    the live picture moves on the screen (the kept image, if there was one, has begun to give way to it)
//   js      the bytes of scripts that came over the wire (KB), and the bytes of scripts as read (KB), until the picture and 1.5 s after it
//   quiet   the end of the last long task after the menu came: from then on a press is taken at once
//   long    the long tasks of the main thread (over 50 ms) in that time: how many, their total, the longest, and their total after the menu came
// it starts its own browser with no window by the common rules (browser.mjs) on port 9394 and stops it at the end. the server of development must answer on localhost:1273.
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = 9394;
const SITE = "http://localhost:1273";
const OUT = new URL("../../shots/start-speed/", import.meta.url).pathname;
const ANSWER = 30000;
const SIZES = [
  { name: "1280x800", width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
  { name: "844x390", width: 844, height: 390, deviceScaleFactor: 2, mobile: true },
];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const limit = setTimeout(() => { console.error("RED start-speed gave up after 1500 s"); process.exit(1); }, 1500000);
limit.unref?.();

const HOOK = `(() => {
  const p = (window.__speed = { menu: null, usable: null, picture: null, long: [] });
  performance.setResourceTimingBufferSize(4000);
  // the steps of the kept picture: the base opened, the picture read
  p.steps = [];
  const open = IDBFactory.prototype.open;
  IDBFactory.prototype.open = function (...a) { const r = open.apply(this, a); p.steps.push(["open asked", Math.round(performance.now())]); r.addEventListener("success", () => p.steps.push(["open done", Math.round(performance.now())])); return r; };
  const get = IDBObjectStore.prototype.get;
  IDBObjectStore.prototype.get = function (...a) { const r = get.apply(this, a); p.steps.push(["get asked", Math.round(performance.now())]); r.addEventListener("success", () => p.steps.push(["get done", Math.round(performance.now())])); return r; };
  try { new PerformanceObserver((list) => { for (const e of list.getEntries()) p.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: "longtask", buffered: true }); } catch {}
  const look = () => {
    if (p.menu === null) {
      const b = document.querySelector('[data-game="start.play"]');
      if (b && b.getClientRects().length > 0) {
        p.menu = performance.now();
        setTimeout(() => { p.usable = performance.now(); }, 0);
      }
    }
    if (!p.layer && document.querySelector('[data-slot="game-backdrop"]')) p.layer = Math.round(performance.now());
    if (!p.img && document.querySelector('[data-slot="game-backdrop"] img')) p.img = Math.round(performance.now());
    const leaving = document.querySelector('[data-slot="game-backdrop"] img[data-leaving]');
    const imgNow = document.querySelector('[data-slot="game-backdrop"] img');
    if (!p.live && document.querySelector('[data-slot="game-backdrop"][data-ready] canvas') && (!imgNow || leaving)) p.live = Math.round(performance.now());
    if (p.picture === null && document.querySelector('[data-slot="game-backdrop"][data-ready]')) p.picture = performance.now();
  };
  new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-ready", "data-game"] });
})()`;

async function openTab(size) {
  const base = `http://127.0.0.1:${PORT}`;
  const page = await (await fetch(`${base}/json/new?about:blank`, { method: "PUT", signal: AbortSignal.timeout(10000) })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const waiting = new Map();
  const lines = [];
  let scripts = new Map();
  const send = (method, params = {}) => new Promise((res, rej) => {
    const n = ++id;
    const timer = setTimeout(() => rej(new Error(`${method} did not answer in ${ANSWER} ms`)), ANSWER);
    waiting.set(n, (m) => { clearTimeout(timer); res(m); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); return; }
    if (m.method === "Network.responseReceived" && m.params.type === "Script") scripts.set(m.params.requestId, { wire: 0, read: 0, url: m.params.response.url });
    if (m.method === "Network.dataReceived" && scripts.has(m.params.requestId)) scripts.get(m.params.requestId).read += m.params.dataLength;
    if (m.method === "Network.loadingFinished" && scripts.has(m.params.requestId)) scripts.get(m.params.requestId).wire = m.params.encodedDataLength;
    if (m.method === "Runtime.consoleAPICalled" && ["error", "warning", "assert"].includes(m.params.type)) lines.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 300)}`);
    if (m.method === "Runtime.exceptionThrown") lines.push(`exception: ${(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 300)}`);
  });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
    return r.result?.result?.value;
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: size.width, height: size.height, deviceScaleFactor: size.deviceScaleFactor, mobile: size.mobile });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
  await send("Emulation.setUserAgentOverride", { userAgent: await evaluate("navigator.userAgent"), acceptLanguage: "ru" });
  return {
    send, evaluate, lines,
    resetScripts() { scripts = new Map(); },
    scriptUrls() { return [...scripts.values()].map((s) => s.url.replace(SITE, "")); },
    scriptBytes() { const all = [...scripts.values()]; return { wire: Math.round(all.reduce((a, s) => a + s.wire, 0) / 1024), read: Math.round(all.reduce((a, s) => a + s.read, 0) / 1024), count: all.length }; },
    async goto(path) { await send("Page.navigate", { url: `${SITE}${path}` }); },
    async until(expression, most = 40000) {
      for (let waited = 0; waited < most; waited += 100) {
        if (await evaluate(`!!(${expression})`).catch(() => false)) return true;
        await pause(100);
      }
      return false;
    },
    async shoot(file) {
      const s = await send("Page.captureScreenshot", { format: "png" });
      const data = Buffer.from(s.result.data, "base64");
      writeFileSync(file, data);
      return s.result.data;
    },
    async click(sel) {
      const at = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
      if (!at) return false;
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
      await pause(500);
      return true;
    },
    async close() { try { ws.close(); } catch { /* closed below */ } await fetch(`${base}/json/close/${page.id}`).catch(() => {}); },
  };
}

/** nothing of the site is kept: the cache of the browser and every storage of the origin */
async function forget(tab) {
  // the page is left first: a page that holds the base open would keep it from being cleared
  await tab.send("Page.navigate", { url: "about:blank" });
  await pause(300);
  await tab.send("Network.clearBrowserCache");
  await tab.send("Storage.clearDataForOrigin", { origin: SITE, storageTypes: "all" });
}

/** one visit of the start page: the numbers of the hook, the bytes of scripts and the long tasks */
async function visit(tab) {
  tab.resetScripts();
  await tab.goto("/");
  const got = await tab.until(`window.__speed && window.__speed.picture !== null`, 40000);
  // the live picture, when it is to come, is waited for too
  await tab.until(`window.__speed && window.__speed.live`, 8000);
  await pause(1500);
  const s = JSON.parse(await tab.evaluate(`JSON.stringify(window.__speed)`));
  const end = Math.max(s.picture ?? s.menu ?? 0, s.live ?? 0) + 1500;
  const long = s.long.filter(([t]) => t <= end);
  const after = long.filter(([t, d]) => t + d > (s.menu ?? 0));
  return {
    ok: got,
    menu: Math.round(s.menu ?? -1),
    usable: Math.round(s.usable ?? -1),
    picture: Math.round(s.picture ?? -1),
    live: Math.round(s.live ?? -1),
    js: tab.scriptBytes(),
    // the menu is quiet when no long task runs after it any more: a press then is taken at once
    quiet: Math.round(after.reduce((a, [t, d]) => Math.max(a, t + d), s.menu ?? -1)),
    long: { count: long.length, total: long.reduce((a, [, d]) => a + d, 0), longest: long.reduce((a, [, d]) => Math.max(a, d), 0), afterMenu: after.reduce((a, [, d]) => a + d, 0), longestAfterMenu: after.reduce((a, [, d]) => Math.max(a, d), 0) },
  };
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length === 0 ? NaN : s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2);
};

async function measure() {
  const runs = Number(process.argv[3]) || 5;
  const label = process.argv[4] ?? "run";
  const all = {};
  for (const size of SIZES) {
    const tab = await openTab(size);
    // a first load warms the server of development (it changes the modules on their first asking), and is not counted
    await forget(tab);
    await visit(tab);
    const cold = [];
    const again = [];
    for (let n = 0; n < runs; n++) {
      await forget(tab);
      await tab.goto("about:blank");
      cold.push(await visit(tab));
      again.push(await visit(tab));
    }
    all[size.name] = { cold, again };
    for (const [kind, list] of [["cold", cold], ["again", again]]) {
      const m = (f) => median(list.map(f));
      console.log(`${size.name} ${kind.padEnd(5)} (${list.filter((r) => r.ok).length}/${list.length} ok): menu ${m((r) => r.menu)} | usable ${m((r) => r.usable)} | quiet ${m((r) => r.quiet)} | picture ${m((r) => r.picture)} | live ${m((r) => r.live)} | js wire ${m((r) => r.js.wire)} KB, read ${m((r) => r.js.read)} KB, ${m((r) => r.js.count)} files | long tasks ${m((r) => r.long.count)}, total ${m((r) => r.long.total)}, longest ${m((r) => r.long.longest)}, after menu ${m((r) => r.long.afterMenu)} (longest ${m((r) => r.long.longestAfterMenu)})`);
    }
    for (const l of [...new Set(tab.lines)].slice(0, 12)) console.log(`console ${size.name}: ${l}`);
    await tab.close();
  }
  writeFileSync(`${OUT}${label}.json`, JSON.stringify(all, null, 1));
  console.log(`kept: ${OUT}${label}.json`);
}

/** the two shots side by side in one picture, made by the browser itself */
async function sideBySide(tab, left, right, file, size) {
  const html = `<html><body style="margin:0;background:#000;display:flex;gap:8px"><img style="width:${size.width / 2 - 4}px" src="data:image/png;base64,${left}"><img style="width:${size.width / 2 - 4}px" src="data:image/png;base64,${right}"></body></html>`;
  await tab.send("Page.navigate", { url: "about:blank" });
  await pause(200);
  await tab.evaluate(`document.open(); document.write(${JSON.stringify(html)}); document.close(); new Promise((r) => { const imgs = [...document.images]; let n = 0; imgs.forEach((i) => (i.complete ? ++n : i.addEventListener("load", () => ++n === imgs.length && r(1)))); if (n === imgs.length) r(1); })`);
  await pause(300);
  await tab.shoot(file);
}

async function shots() {
  for (const size of SIZES) {
    const tab = await openTab(size);
    for (const night of [false, true]) {
      const time = night ? "night" : "day";
      await forget(tab);
      await tab.goto("/");
      await tab.until(`document.querySelector('[data-game="start.play"]')`);
      if (night) {
        await tab.click('[data-game="start.settings"]');
        await tab.click('[data-setting="time.night"]');
        // the night picture may have been kept already on this page: only the kept pictures are cleared, the setting stays
        await tab.send("Page.navigate", { url: "about:blank" });
        await pause(300);
        await tab.send("Storage.clearDataForOrigin", { origin: SITE, storageTypes: "indexeddb" });
      }
      // the first visit: the picture is drawn live; then it is kept
      await tab.goto("/");
      const live = await tab.until(`document.querySelector('[data-slot="game-backdrop"][data-ready]')`, 60000);
      await pause(4000);
      const a = await tab.shoot(`${OUT}live-${size.name}-${time}.png`);
      const how1 = await tab.evaluate(`(() => { const l = document.querySelector('[data-slot="game-backdrop"]'); return l ? (l.querySelector("canvas") ? "canvas" : l.querySelector("img") ? "img" : "empty") : "none"; })()`);
      await pause(1500);
      // the second visit: the kept picture, if there is one
      await tab.goto("/");
      const kept = await tab.until(`document.querySelector('[data-slot="game-backdrop"][data-ready]')`, 60000);
      await pause(700);
      const b = await tab.shoot(`${OUT}kept-${size.name}-${time}.png`);
      const how2 = await tab.evaluate(`(() => { const l = document.querySelector('[data-slot="game-backdrop"]'); return l ? (l.querySelector("canvas") ? "canvas" : l.querySelector("img") ? "img" : "empty") : "none"; })()`);
      console.log(`${live && kept ? "ok " : "RED"} ${size.name} ${time}: first visit ${how1}, second ${how2}`);
      await sideBySide(tab, a, b, `${OUT}pair-${size.name}-${time}.png`, size);
    }
    for (const l of [...new Set(tab.lines)].slice(0, 12)) console.log(`console ${size.name}: ${l}`);
    await tab.close();
  }
}

/** which scripts a second visit brings, and the times of the steps of the kept picture: whether the code of the drawn picture (three, the world, the castle) comes at all */
async function files() {
  const tab = await openTab(SIZES[0]);
  await forget(tab);
  await visit(tab);
  await pause(3000);
  const again = await visit(tab);
  const urls = tab.scriptUrls();
  console.log(`steps: ${await tab.evaluate(`JSON.stringify(performance.getEntriesByType("resource").filter((e) => /CastleBackdrop|titleSnapshot|game-backdrop|CastleWalkScreen|blob:/.test(e.name)).map((e) => [e.name.split("/").pop().slice(0, 40), Math.round(e.startTime), Math.round(e.responseEnd)]))`)}`);
  console.log(`second visit: ${JSON.stringify(again)}`);
  console.log(`base: ${await tab.evaluate("JSON.stringify([window.__speed.steps, 'layer', window.__speed.layer, 'img', window.__speed.img])")}`);
  const heavy = urls.filter((u) => /three|TitleView|castle\/outer|castle\/dragon|world\/view|CastleWalkScreen|CastleBackdrop|titleSnapshot/.test(u));
  console.log(`scripts ${urls.length}; of the drawn picture and the walk:\n  ${heavy.join("\n  ")}`);
  // with less motion the picture stands: it is kept as well, and on the second visit the kept image stays and no live picture is made behind it
  await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await forget(tab);
  await visit(tab);
  await pause(3000);
  tab.resetScripts();
  await visit(tab);
  await pause(2000);
  // the text of the file read for the version in development (?raw) is not its code
  const drawnCode = tab.scriptUrls().filter((u) => /TitleView/.test(u) && !/[?&]raw/.test(u));
  console.log(`less motion, second visit: ${await tab.evaluate(LAYER_STATE)}; code of the live picture loaded: ${drawnCode.length > 0}`);
  await tab.close();
}

/** a second visit: how many shaders the live picture has, every 50 ms, with the long tasks and whether the kept image is there (the development hook `__info` of the canvas) */
async function programs() {
  const tab = await openTab(SIZES[0]);
  await forget(tab);
  await visit(tab);
  await pause(2500);
  await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { const out = (window.__programs = []); const look = () => { const c = document.querySelector('[data-slot="game-backdrop"] canvas'); const i = c && c.__info ? c.__info() : null; const img = document.querySelector('[data-slot="game-backdrop"] img'); const row = [Math.round(performance.now()), i ? i.programs : -1, img ? (img.hasAttribute("data-leaving") ? "leaving" : "img") : "-"]; const last = out[out.length - 1]; if (!last || last[1] !== row[1] || last[2] !== row[2]) out.push(row); if (performance.now() < 5000) setTimeout(look, 20); }; setTimeout(look, 20); })()` });
  await tab.goto("/");
  await pause(5500);
  console.log(`programs: ${await tab.evaluate("JSON.stringify(window.__programs)")}`);
  console.log(`long tasks: ${await tab.evaluate("JSON.stringify(window.__speed.long)")}`);
  await tab.close();
}

/** what the layer shows now: the kept image, the image fading out over the live canvas, the live canvas alone, or nothing */
const LAYER_STATE = `(() => { const l = document.querySelector('[data-slot="game-backdrop"]'); if (!l) return "none"; const img = l.querySelector("img"); const c = l.querySelector("canvas"); return img ? (img.hasAttribute("data-leaving") ? "leaving" : c ? "img+canvas" : "img") : c ? "canvas" : "empty"; })()`;

/**
 * the moment the kept image gives way to the live picture, as a sequence of frames: a first visit keeps the picture, the second is shot as fast as the browser gives shots, from the
 * load until a second after the image has gone. each frame is kept (shots/start-speed/handover-<size>-<day|night>/), and the mean difference of each frame from the one before is
 * counted by the browser, so a jump shows as a number (the menu over the picture stands, so it adds nothing to it). the frames of the picture going on long after the image has gone
 * are not kept: the shooting ends a second after it
 */
async function handover() {
  const only = process.argv[3];
  for (const size of SIZES.filter((s) => !only || s.name === only)) {
    const tab = await openTab(size);
    for (const night of [false, true]) {
      const time = night ? "night" : "day";
      const dir = `${OUT}handover-${size.name}-${time}/`;
      mkdirSync(dir, { recursive: true });
      await forget(tab);
      await tab.goto("/");
      await tab.until(`document.querySelector('[data-game="start.play"]')`);
      if (night) {
        await tab.click('[data-game="start.settings"]');
        await tab.click('[data-setting="time.night"]');
        await tab.send("Page.navigate", { url: "about:blank" });
        await pause(300);
        await tab.send("Storage.clearDataForOrigin", { origin: SITE, storageTypes: "indexeddb" });
      }
      // the first visit keeps the picture
      await tab.goto("/");
      await tab.until(`document.querySelector('[data-slot="game-backdrop"] canvas') && !document.querySelector('[data-slot="game-backdrop"] img') && document.querySelector('[data-slot="game-backdrop"][data-ready]')`, 60000);
      await pause(2500);
      // the second: shot frame by frame
      await tab.goto("/");
      const frames = [];
      let goneAt = null;
      for (let n = 0; n < 400; n++) {
        const state = await tab.evaluate(LAYER_STATE).catch(() => "?");
        const t = await tab.evaluate("Math.round(performance.now())").catch(() => -1);
        const s = await tab.send("Page.captureScreenshot", { format: "jpeg", quality: 85 });
        if (!s.result) continue;
        frames.push({ t, state, data: s.result.data });
        if (state === "canvas" && goneAt === null) goneAt = t;
        if (goneAt !== null && t - goneAt > 1000) break;
      }
      // the differences, counted in a page of their own
      const diffs = [];
      for (let i = 1; i < frames.length; i++) {
        const d = await tab.evaluate(`(async () => { const load = (b) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = "data:image/jpeg;base64," + b; }); const [a, b] = await Promise.all([load(${JSON.stringify(frames[i - 1].data)}), load(${JSON.stringify(frames[i].data)})]); const c = document.createElement("canvas"); c.width = a.width; c.height = a.height; const g = c.getContext("2d"); g.drawImage(a, 0, 0); const x = g.getImageData(0, 0, c.width, c.height).data; g.drawImage(b, 0, 0); const y = g.getImageData(0, 0, c.width, c.height).data; let sum = 0, big = 0; for (let k = 0; k < x.length; k += 4) { const e = (Math.abs(x[k] - y[k]) + Math.abs(x[k + 1] - y[k + 1]) + Math.abs(x[k + 2] - y[k + 2])) / 3; sum += e; if (e > 24) big++; } return [Math.round((sum / (x.length / 4)) * 100) / 100, Math.round((big / (x.length / 4)) * 10000) / 100]; })()`);
        diffs.push(d);
      }
      frames.forEach((f, i) => writeFileSync(`${dir}f${String(i).padStart(3, "0")}-t${f.t}-${f.state}.jpg`, Buffer.from(f.data, "base64")));
      console.log(`${size.name} ${time}: ${frames.length} frames in ${dir}`);
      frames.forEach((f, i) => console.log(`  f${String(i).padStart(3, "0")} t${f.t} ${f.state.padEnd(10)} ${i > 0 ? `mean diff ${diffs[i - 1][0]}, changed ${diffs[i - 1][1]}%` : ""}`));
    }
    await tab.close();
  }
}

/** the night is switched on in the settings of the menu over a kept day picture: the layer is watched every 30 ms for a moment with no picture (nothing ready, or an empty layer) */
async function nightSwitch() {
  const tab = await openTab(SIZES[0]);
  await forget(tab);
  await visit(tab);
  await pause(2500);
  await visit(tab);
  await pause(1500);
  await tab.evaluate(`(() => { const out = (window.__layer = []); const t0 = performance.now(); const look = () => { const l = document.querySelector('[data-slot="game-backdrop"]'); const row = [Math.round(performance.now() - t0), document.querySelector('[data-slot="game"]')?.dataset.gameState ?? "?", l ? (l.hasAttribute("data-ready") ? "ready" : "not-ready") : "no-layer", ${LAYER_STATE}]; const last = out[out.length - 1]; if (!last || last.slice(1).join() !== row.slice(1).join()) out.push(row); if (performance.now() - t0 < 8000) setTimeout(look, 30); }; look(); return 1; })()`);
  await tab.click('[data-game="start.settings"]');
  await tab.click('[data-setting="time.night"]');
  await pause(1500);
  // the settings are closed as a player closes them
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await pause(6000);
  console.log(`layer: ${await tab.evaluate("JSON.stringify(window.__layer)")}`);
  await tab.shoot(`${OUT}night-switch-after.png`);
  await tab.close();
}

/** the keys of the kept pictures, newest last (a check that a change to the code that draws the picture gives a new key in development without a new start of the server) */
async function keys() {
  // the browser of a run has a profile of its own, so both visits are in one run: `keys <seconds>` waits that long between them, for a file to be changed meanwhile
  const between = Number(process.argv[3]) || 0;
  const tab = await openTab(SIZES[0]);
  const list = () => tab.evaluate(`new Promise((r) => { const o = indexedDB.open("title-picture"); o.onsuccess = () => { const g = o.result.transaction("pictures").objectStore("pictures").getAll(); g.onsuccess = () => r(JSON.stringify(g.result.sort((a, b) => a.at - b.at).map((k) => k.key + " (" + k.image.size + " bytes)"))); }; o.onerror = () => r("none"); })`);
  await forget(tab);
  await visit(tab);
  await pause(2500);
  console.log(`kept after the first visit: ${await list()}`);
  if (between > 0) {
    console.log(`waiting ${between} s`);
    await pause(between * 1000);
    await visit(tab);
    await pause(2500);
    console.log(`kept after the second visit: ${await list()}`);
  }
  await tab.close();
}

/** where the time of a cold visit goes: a profile of the main thread, the time of the named functions with all they call, and the longest by their own time */
async function profile() {
  const tab = await openTab(SIZES[0]);
  await forget(tab);
  await visit(tab);
  // AGAIN=1: the second visit is profiled (a kept picture, the live one made behind it); else a cold one
  if (process.env.AGAIN) await pause(2500);
  else await forget(tab);
  await tab.send("Profiler.enable");
  await tab.send("Profiler.setSamplingInterval", { interval: 200 });
  await tab.send("Profiler.start");
  const r = await visit(tab);
  await pause(2500);
  const { result } = await tab.send("Profiler.stop");
  console.log(`long tasks: ${await tab.evaluate("JSON.stringify(window.__speed.long)")}`);
  const p = result.profile;
  const byId = new Map(p.nodes.map((n) => [n.id, n]));
  const self = new Map();
  p.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (p.timeDeltas[i] ?? 0) / 1000));
  const total = new Map();
  const sum = (n) => { if (total.has(n.id)) return total.get(n.id); const t = (self.get(n.id) ?? 0) + (n.children ?? []).reduce((a, c) => a + sum(byId.get(c)), 0); total.set(n.id, t); return t; };
  p.nodes.forEach(sum);
  const name = (n) => `${n.callFrame.functionName || "(anon)"} ${n.callFrame.url.replace(SITE, "").split("?")[0]}:${n.callFrame.lineNumber + 1}`;
  const incl = new Map();
  // a function's time is counted once on each path from the top: its outermost calls
  const walk = (n, open) => { const k = name(n); const outer = !open.has(k); if (outer) incl.set(k, (incl.get(k) ?? 0) + total.get(n.id)); const next = outer ? new Set([...open, k]) : open; (n.children ?? []).forEach((c) => walk(byId.get(c), next)); };
  walk(p.nodes[0], new Set());
  const asked = process.argv.slice(3);
  console.log(`visit: ${JSON.stringify(r)}`);
  const list = [...incl.entries()].filter(([k]) => (asked.length ? asked.some((a) => k.includes(a)) : /castle|world|TitleView|three|dragon/.test(k))).sort((a, b) => b[1] - a[1]).slice(0, 45);
  for (const [k, t] of list) console.log(`${t.toFixed(1).padStart(8)} ms  ${k}`);
  await tab.close();
}

mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser({ port: PORT });
try {
  const mode = process.argv[2] ?? "measure";
  if (mode === "shots") await shots();
  else if (mode === "files") await files();
  else if (mode === "profile") await profile();
  else if (mode === "programs") await programs();
  else if (mode === "handover") await handover();
  else if (mode === "night") await nightSwitch();
  else if (mode === "keys") await keys();
  else await measure();
} catch (err) {
  console.error(`RED ${String(err?.stack ?? err)}`);
}
await browser.stop();
process.exit(0);
