// the river, its bridges, the water of the moat and the sandbox's yard in the walk, looked at and measured on the page of development /castle-walk.
//   node scripts/browser/river-shots.mjs shots [name]   pictures from the walk on a narrow and a wide window: shots/river/<view>-w<width>.png (one view when it is named)
//   node scripts/browser/river-shots.mjs frames [tag]   the time of a frame while the hero is moved along a line by the river, there and back
// it starts its own browser with no window by the common rules (browser.mjs), on a port of its own, and stops it at the end. the server of development must answer on localhost:1273.
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = 9392;
const SITE = "http://localhost:1273";
const OUT = new URL("../../shots/river/", import.meta.url).pathname;
const ANSWER = 30000;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const limit = setTimeout(() => { console.error("RED river-shots gave up after 600 s"); process.exit(1); }, 600000);
limit.unref?.();

const HOOK = `(() => {
  // the scenes of three are kept, so that the water can be hidden for a measure with and without it
  const seen = (window.__scenes = []);
  const t = (window.__THREE_DEVTOOLS__ = new EventTarget());
  t.addEventListener("observe", (e) => { if (e.detail && e.detail.isScene) seen.push(e.detail); });
  window.__hideWater = () => { let n = 0; for (const s of seen) s.traverse((o) => { if (o.name && o.name.startsWith("water.")) { o.visible = false; n++; } }); return n; };
  const p = (window.__mm = { frames: [], work: 0 });
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => { const a = performance.now(); try { cb(t); } finally { p.work += performance.now() - a; } });
  const tick = (t) => { p.frames.push([t, p.work]); p.work = 0; if (p.frames.length > 6000) p.frames.splice(0, 1000); raf(tick); };
  raf(tick);
})()`;

async function openTab(width, height, mobile = false) {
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
    if (m.method === "Runtime.consoleAPICalled" && ["error", "warning", "assert"].includes(m.params.type)) lines.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 240)}`);
    if (m.method === "Runtime.exceptionThrown") lines.push(`exception: ${(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 240)}`);
  });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
    return r.result?.result?.value;
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
  return {
    send, evaluate, lines,
    async goto(path) { await send("Page.navigate", { url: `${SITE}${path}` }); },
    async until(expression, most = 40000) {
      for (let waited = 0; waited < most; waited += 250) {
        if (await evaluate(`!!(${expression})`).catch(() => false)) return true;
        await pause(250);
      }
      return false;
    },
    async shoot(file, clip) {
      const s = await send("Page.captureScreenshot", { format: "png", ...(clip ? { clip } : {}) });
      writeFileSync(file, Buffer.from(s.result.data, "base64"));
    },
    async close() { try { ws.close(); } catch { /* the tab is closed below */ } await fetch(`${base}/json/close/${page.id}`).catch(() => {}); },
  };
}

const WALKING = `window.__walk && window.__walk.where().phase === "walk"`;
// a view: its name, the address after /castle-walk?, where the hero is put (x, z, the way it looks: 0 is south, pi is north; how much it looks down), and whether the small map is shot larger too
const VIEWS = [
  ["river-path-bridge-day", "place=world&by=village&done=0", [-8, -17.5, 3.6, 0.2], false],
  ["river-path-bridge-night", "place=world&by=village&done=0&evening=1", [-8, -17.5, 3.6, 0.2], false],
  ["river-on-bridge-day", "place=world&by=village&done=0", [-11, -22.5, 1.57, 0.3, 0.3], false],
  ["river-second-bridge-day", "place=world&by=village&done=0", [-23, -18.5, 3.8, 0.2], false],
  ["river-east-day", "place=world&by=village&done=0", [11, -20, 2.55, 0.2], false],
  ["moat-day", "place=world&by=village&done=0", [-21, -30.5, 3.6, 0.25], false],
  ["moat-bridge-day", "place=world&by=village&done=0", [-17.5, -30.2, 2.4, 0.3], false],
  ["moat-night", "place=world&by=village&done=0&evening=1", [-21, -30.5, 3.6, 0.25], false],
  ["site-empty-day", "place=world&by=village&done=0&stages=0&annexes=", [-14, -29, 3.14, 0.15], false],
  ["sandbox-yard-day", "place=world&by=village&done=0", [10, -11.8, 2.0, 0.3], false],
  ["sandbox-yard-near-day", "place=world&by=village&done=0", [14.5, -11.8, 3.14, 0.4], false],
  ["sandbox-yard-night", "place=world&by=village&done=0&evening=1", [10, -11.8, 2.0, 0.3], false],
  ["map-river-day", "place=world&by=village&done=0", [-10.5, -20.9, 3.14, 0.1], true],
  ["map-river-night", "place=world&by=village&done=0&evening=1", [-10.5, -20.9, 3.14, 0.1], true],
  ["map-sandbox-day", "place=world&by=village&done=0", [14.5, -15.5, 3.14, 0.1], true],
  ["map-village-day", "place=world&by=village&done=0", [-2, -9, 3.14, 0.1], true],
];

async function shots(only) {
  for (const [width, height] of [[480, 844], [1280, 800]]) {
    const tab = await openTab(width, height, width <= 600);
    let at = "";
    for (const [name, query, put, map] of VIEWS) {
      if (only && !name.includes(only)) continue;
      if (query !== at) {
        await tab.goto(`/castle-walk?${query}`);
        at = query;
        await tab.until(WALKING);
        await pause(3500);
      }
      const ok = await tab.until(WALKING);
      const stood = await tab.evaluate(`window.__walk.put(${(put.length < 5 ? [...put, 0] : put).join(",")}) ? "put" : "NOT PUT"`);
      // the camera comes behind the hero, and the small map is taken again
      await pause(map ? 6000 : 2500);
      const where = await tab.evaluate(`JSON.stringify(window.__walk.where())`);
      await tab.shoot(`${OUT}${name}-w${width}.png`);
      if (map) {
        const box = JSON.parse(await tab.evaluate(`(() => { const root = document.querySelector('[data-slot="mini-map"][data-part="root"]'); if (!root) return "null"; const r = root.getBoundingClientRect(); const info = root.querySelector('[data-part="info"]'); return JSON.stringify({ x: r.left, y: r.top, w: Math.max(r.width, info ? info.getBoundingClientRect().width : 0), h: r.height, text: info ? info.innerText.replace(/\\n/g, " | ") : "" }); })()`));
        if (box) await tab.shoot(`${OUT}${name}-map-w${width}.png`, { x: Math.max(0, box.x - 12), y: Math.max(0, box.y - 12), width: box.w + 24, height: box.h + 24, scale: 3 });
        console.log(`   the map says "${box?.text ?? ""}"`);
      }
      console.log(`${ok ? "ok " : "RED"} ${name} w${width} ${stood}: ${where}`);
    }
    for (const l of [...new Set(tab.lines)]) console.log(`console w${width}: ${l}`);
    await tab.close();
  }
}

/** the hero is moved along a line, there and back, at the speed of a walk, by the page's own frames */
const MOVER = `(() => {
  const w = window.__walk, t0 = performance.now();
  const go = (t) => { const s = (t - t0) / 1000; w.put(X0 + REACH * Math.sin((s * 5) / REACH), Z0, 3.14 + Math.sin(s * 0.4) * 0.8); window.__mover = requestAnimationFrame(go); };
  window.__mover = requestAnimationFrame(go);
  return "ok";
})()`;
const REPORT = `(() => {
  const p = window.__mm, f = p.frames.filter((x) => x[0] >= p.mark);
  const gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
  const mean = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
  const sorted = (v) => [...v].sort((a, b) => a - b);
  const work = f.map((x) => x[1]);
  const r = (n) => Math.round(n * 100) / 100;
  return JSON.stringify({ frames: f.length, gap: r(mean(gaps)), worstGap: r(Math.max(0, ...gaps)), over25: gaps.filter((g) => g > 25).length, work: r(mean(work)), median: r(sorted(work)[Math.floor(work.length / 2)] ?? 0), work95: r(sorted(work)[Math.floor(work.length * 0.95)] ?? 0), worstWork: r(Math.max(0, ...work)) });
})()`;

async function frames(tag) {
  // along the south bank of the river (the village's side), by the bridge of the path, looking north over the water to the castle
  for (const [name, x0, z0, reach] of [["by the river", -8, -17.6, 9], ["by the moat", -14, -30.6, 10]]) {
    // with the tag "ab" every other run is with the water hidden, in turn, so the two are measured in the same minutes
    for (let run = 0; run < (tag === "ab" ? 6 : 3); run++) {
      const tab = await openTab(1280, 800);
      await tab.goto(`/castle-walk?place=world&by=village&done=0`);
      await tab.until(WALKING);
      await pause(6000);
      if (tag === "ab" && run % 2 === 1) console.log(`   water hidden: ${await tab.evaluate(`window.__hideWater()`)} meshes`);
      await tab.evaluate(MOVER.replaceAll("REACH", String(reach)).replaceAll("X0", String(x0)).replaceAll("Z0", String(z0)));
      await pause(2000);
      await tab.evaluate(`window.__mm.mark = performance.now(); "ok"`);
      await pause(15000);
      const r = JSON.parse(await tab.evaluate(REPORT));
      console.log(`${tag ?? ""} ${name} run ${run + 1}: frames ${r.frames}, interval mean ${r.gap} ms worst ${r.worstGap} ms over 25 ms: ${r.over25}; work of a frame mean ${r.work} ms, median ${r.median} ms, 95th ${r.work95} ms, worst ${r.worstWork} ms`);
      for (const l of [...new Set(tab.lines)]) console.log(`console: ${l}`);
      await tab.close();
    }
  }
}

mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser({ port: PORT });
let code = 0;
try {
  if (process.argv[2] === "frames") await frames(process.argv[3]);
  else await shots(process.argv[3]);
} catch (err) {
  console.error(`RED ${String(err?.stack ?? err)}`);
  code = 1;
}
await browser.stop();
process.exit(code);
