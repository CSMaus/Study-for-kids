// how soon the picture behind the start screen is seen (CastleBackdrop.tsx), in Chrome with no window: for each size of window, by day and by night, three visits
//   cold   nothing kept: no cache of the browser, no picture in IndexedDB (the first visit ever)
//   again  the second visit: the picture of the first is kept
//   stale  the second visit after the code or the village changed: every kept picture is put under another key, so none matches the key of now
// what is measured, in ms from the start of the navigation:
//   menu   the button "play" of the main menu is seen
//   ready  the layer of the picture says data-ready
//   shown  a frame after ready: the picture is on the screen (its fade of the layer begins there)
//   gap    shown - menu: how long the menu stood on an empty ground (0 or less: the picture came with it)
//   live   the live picture is on the screen (the image, if there was one, gives way to it)
//   what   what was shown first: kept (a kept image of this very key), near (a kept image of another key), base (the picture built into the game), canvas (the live picture)
//   long   the long tasks (> 50 ms) from the start until 1.5 s after the live picture: how many and the longest
//   node scripts/browser/title-instant.mjs measure [runs] [label]   medians of the runs (2 by default), every run in shots/title-instant/<label>.json
//   node scripts/browser/title-instant.mjs shots [label]            a shot 100 ms after the menu of each case, size and time, in shots/title-instant/<label>-<case>-<size>-<time>.png
// it starts its own browser by the common rules (browser.mjs) on port 9395 and stops it at the end. the server of development must answer on localhost:1273 (SITE= another).
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = 9395;
const SITE = process.env.SITE ?? "http://localhost:1273";
const OUT = new URL("../../shots/title-instant/", import.meta.url).pathname;
const ANSWER = 30000;
// SIZES=844x390 CASES=cold TIMES=night: one case only (with `measure <runs>`, each run is printed and a run with no picture is shown with the state of its layer)
const SIZES = [
  { name: "1280x800", width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
  { name: "844x390", width: 844, height: 390, deviceScaleFactor: 2, mobile: true },
].filter((s) => !process.env.SIZES || process.env.SIZES.split(",").includes(s.name));
const CASES = (process.env.CASES ?? "cold,again,stale").split(",");
const TIMES = (process.env.TIMES ?? "day,night").split(",");
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const limit = setTimeout(() => { console.error("RED title-instant gave up after 2400 s"); process.exit(1); }, 2400000);
limit.unref?.();

const HOOK = `(() => {
  const p = (window.__title = { menu: null, ready: null, shown: null, live: null, what: null, long: [] });
  try { new PerformanceObserver((list) => { for (const e of list.getEntries()) p.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: "longtask", buffered: true }); } catch {}
  const look = () => {
    if (p.menu === null) {
      const b = document.querySelector('[data-game="start.play"]');
      if (b && b.getClientRects().length > 0) p.menu = Math.round(performance.now());
    }
    const layer = document.querySelector('[data-slot="game-backdrop"]');
    const img = layer && layer.querySelector("img");
    if (p.ready === null && layer && layer.hasAttribute("data-ready")) {
      p.ready = Math.round(performance.now());
      p.what = img ? (img.getAttribute("data-kept") || (img.src.startsWith("blob:") ? "blob" : "base")) : "canvas";
      requestAnimationFrame(() => requestAnimationFrame(() => { p.shown = Math.round(performance.now()); }));
    }
    if (p.live === null && layer && layer.hasAttribute("data-ready") && layer.querySelector("canvas") && (!img || img.hasAttribute("data-leaving"))) p.live = Math.round(performance.now());
  };
  new MutationObserver(look).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-ready", "data-game", "data-leaving"] });
})()`;

async function openTab(size) {
  const base = `http://127.0.0.1:${PORT}`;
  const page = await (await fetch(`${base}/json/new?about:blank`, { method: "PUT", signal: AbortSignal.timeout(10000) })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const waiting = new Map();
  const lines = [];
  const send = (method, params = {}) => new Promise((res, rej) => {
    const n = ++id;
    const timer = setTimeout(() => rej(new Error(`${method} did not answer in ${ANSWER} ms`)), ANSWER);
    waiting.set(n, (m) => { clearTimeout(timer); res(m); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); return; }
    if (m.method === "Runtime.consoleAPICalled" && (["error", "assert"].includes(m.params.type) || String(m.params.args[0]?.value ?? "").startsWith("idle:"))) lines.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 300)}`);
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
  return {
    send, evaluate, lines,
    async goto(path) { await send("Page.navigate", { url: `${SITE}${path}` }); },
    async until(expression, most = 40000) {
      for (let waited = 0; waited < most; waited += 50) {
        if (await evaluate(`!!(${expression})`).catch(() => false)) return true;
        await pause(50);
      }
      return false;
    },
    async shoot(file) {
      const s = await send("Page.captureScreenshot", { format: "png" });
      writeFileSync(file, Buffer.from(s.result.data, "base64"));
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

async function blank(tab) {
  await tab.send("Page.navigate", { url: "about:blank" });
  await pause(300);
}

/** the time of day is a setting of the game (kept in localStorage): it is set by the menu, as a player sets it */
async function setTime(tab, time) {
  await blank(tab);
  await tab.send("Storage.clearDataForOrigin", { origin: SITE, storageTypes: "all" });
  if (time === "night") {
    await tab.goto("/");
    await tab.until(`document.querySelector('[data-game="start.play"]')`);
    await tab.click('[data-game="start.settings"]');
    await tab.click('[data-setting="time.night"]');
    await blank(tab);
  }
}

/** nothing kept but the settings: the cache of the browser and the kept pictures */
async function forget(tab) {
  await blank(tab);
  await tab.send("Network.clearBrowserCache");
  await tab.send("Storage.clearDataForOrigin", { origin: SITE, storageTypes: "indexeddb" });
}

/** every kept picture is put under another key: as after a change of the code that draws it or of the village */
async function staleKeys(tab) {
  return tab.evaluate(`new Promise((r) => { const o = indexedDB.open("title-picture"); o.onsuccess = () => { const s = o.result.transaction("pictures", "readwrite").objectStore("pictures"); const g = s.getAll(); g.onsuccess = () => { for (const k of g.result) { s.delete(k.key); s.put({ ...k, key: "stale-" + k.key }); } s.transaction.oncomplete = () => { o.result.close(); r(g.result.length); }; }; }; o.onerror = () => r(-1); })`);
}

async function visit(tab, shot) {
  await tab.goto("/");
  const got = await tab.until(`window.__title && window.__title.menu !== null`, 60000);
  if (shot) {
    await tab.until(`performance.now() > window.__title.menu + 100`, 2000);
    await tab.shoot(shot);
  }
  await tab.until(`window.__title && window.__title.live !== null`, 40000);
  await pause(1500);
  const s = JSON.parse(await tab.evaluate(`JSON.stringify(window.__title)`));
  const end = (s.live ?? s.ready ?? 0) + 1500;
  const long = s.long.filter(([t]) => t <= end);
  return { ok: got, menu: s.menu, ready: s.ready, shown: s.shown, gap: s.shown !== null && s.menu !== null ? s.shown - s.menu : null, live: s.live, what: s.what, longCount: long.length, longest: long.reduce((a, [, d]) => Math.max(a, d), 0), longAfterMenu: long.filter(([t, d]) => t + d > s.menu).reduce((a, [, d]) => Math.max(a, d), 0) };
}

/** one case: the visits before it as it needs them, then the visit measured */
async function runCase(tab, kind, shot) {
  await forget(tab);
  if (kind === "cold") return visit(tab, shot);
  await visit(tab, null);
  await pause(1500);
  if (kind === "stale") {
    // on the page of the first visit, once its picture is kept
    const n = await staleKeys(tab);
    if (n <= 0) console.log(`  (no kept picture to make stale: ${n})`);
  }
  return visit(tab, shot);
}

const median = (xs) => {
  const s = xs.filter((x) => x !== null && Number.isFinite(x)).sort((a, b) => a - b);
  return s.length === 0 ? null : s.length % 2 ? s[(s.length - 1) / 2] : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2);
};

async function measure() {
  const runs = Number(process.argv[3]) || 2;
  const label = process.argv[4] ?? "run";
  const all = {};
  for (const size of SIZES) {
    const tab = await openTab(size);
    // a first load warms the server of development, and is not counted
    await forget(tab);
    await visit(tab, null);
    for (const time of TIMES) {
      await setTime(tab, time);
      for (const kind of CASES) {
        const list = [];
        for (let n = 0; n < runs; n++) {
          const r = await runCase(tab, kind, null);
          list.push(r);
          if (process.env.SIZES) {
            console.log(`#${String(n + 1).padStart(2)} ${size.name} ${time} ${kind}: menu ${r.menu} | shown ${r.shown} | gap ${r.gap} | live ${r.live} | first ${r.what}`);
            if (r.live === null) console.log(`   STUCK: ${await tab.evaluate(`JSON.stringify({ now: Math.round(performance.now()), visible: document.visibilityState, layer: (document.querySelector('[data-slot="game-backdrop"]') || {}).outerHTML })`).catch((e) => String(e))}`);
            if (r.shown === null) console.log(`   EMPTY: ${await tab.evaluate(`(() => { const l = document.querySelector('[data-slot="game-backdrop"]'); return l ? l.outerHTML.slice(0, 400) : "no layer"; })()`).catch((e) => String(e))} | ${[...new Set(tab.lines)].slice(-5).join(" ; ")}`);
          }
        }
        console.log(`shown ${list.filter((r) => r.shown !== null).length}/${list.length} | gap <= 100 ms ${list.filter((r) => r.gap !== null && r.gap <= 100).length}/${list.length} | live <= 3 s after the menu ${list.filter((r) => r.live !== null && r.live - r.menu <= 3000).length}/${list.length}`);
        all[`${size.name} ${time} ${kind}`] = list;
        const m = (f) => median(list.map(f));
        console.log(`${size.name} ${time.padEnd(5)} ${kind.padEnd(5)} (${list.filter((r) => r.ok).length}/${list.length}): menu ${m((r) => r.menu)} | shown ${m((r) => r.shown)} | gap ${m((r) => r.gap)} | live ${m((r) => r.live)} | first ${list.map((r) => r.what).join("/")} | long ${m((r) => r.longCount)}, longest ${m((r) => r.longest)}, after menu ${m((r) => r.longAfterMenu)}`);
      }
    }
    for (const l of [...new Set(tab.lines)].slice(0, 12)) console.log(`console ${size.name}: ${l}`);
    await tab.close();
  }
  writeFileSync(`${OUT}${label}.json`, JSON.stringify(all, null, 1));
  console.log(`kept: ${OUT}${label}.json`);
}

async function shots() {
  const label = process.argv[3] ?? "shot";
  for (const size of SIZES) {
    const tab = await openTab(size);
    for (const time of TIMES) {
      await setTime(tab, time);
      for (const kind of CASES) {
        const file = `${OUT}${label}-${kind}-${size.name}-${time}.png`;
        const r = await runCase(tab, kind, file);
        console.log(`${file}: ${JSON.stringify(r)}`);
      }
    }
    for (const l of [...new Set(tab.lines)].slice(0, 12)) console.log(`console ${size.name}: ${l}`);
    await tab.close();
  }
}

/**
 * where the long tasks of a visit go: the visit (CASE, again by default, at the first size) is profiled, the runs of the main thread busy for over 50 ms with no idle sample between are
 * found in the profile, and for each the functions it spent the most in (each counted once per sample, with all it called) are printed
 */
async function profile() {
  const size = SIZES.find((s) => s.name === process.env.SIZE) ?? SIZES[0];
  const kind = process.env.CASE ?? "again";
  const tab = await openTab(size);
  await forget(tab);
  if (kind !== "cold") {
    await visit(tab, null);
    await pause(1500);
    if (kind === "stale") await staleKeys(tab);
  }
  await tab.send("Profiler.enable");
  await tab.send("Profiler.setSamplingInterval", { interval: 250 });
  await tab.send("Profiler.start");
  const r = await visit(tab, null);
  const { result } = await tab.send("Profiler.stop");
  console.log(`visit: ${JSON.stringify(r)}`);
  const p = result.profile;
  const byId = new Map(p.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
  const name = (n) => `${n.callFrame.functionName || "(anon)"} ${n.callFrame.url.replace(SITE, "").split("?")[0].split("/").slice(-2).join("/")}:${n.callFrame.lineNumber + 1}`;
  const idle = (id) => byId.get(id).callFrame.functionName === "(idle)";
  let t = 0;
  let run = null;
  const runs = [];
  p.samples.forEach((id, i) => {
    t += (p.timeDeltas[i] ?? 0) / 1000;
    if (idle(id)) {
      if (run && run.end - run.start > 50) runs.push(run);
      run = null;
      return;
    }
    if (!run) run = { start: t, end: t, samples: [] };
    run.end = t;
    run.samples.push(id);
  });
  for (const run of runs) {
    const count = new Map();
    for (const id of run.samples) {
      const seen = new Set();
      for (let n = id; n !== undefined; n = parent.get(n)) {
        const k = name(byId.get(n));
        if (seen.has(k)) continue;
        seen.add(k);
        count.set(k, (count.get(k) ?? 0) + 1);
      }
    }
    const per = (run.end - run.start) / run.samples.length;
    console.log(`busy ${Math.round(run.end - run.start)} ms at ${Math.round(run.start)} ms of the profile:`);
    for (const [k, c] of [...count.entries()].filter(([k]) => !k.startsWith("(root)")).sort((a, b) => b[1] - a[1]).slice(0, 28)) console.log(`  ${(c * per).toFixed(1).padStart(7)} ms  ${k}`);
  }
  await tab.close();
}

mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser({ port: PORT });
try {
  const mode = process.argv[2] ?? "measure";
  if (mode === "shots") await shots();
  else if (mode === "profile") await profile();
  else await measure();
} catch (err) {
  console.error(`RED ${String(err?.stack ?? err)}`);
}
await browser.stop();
process.exit(0);
