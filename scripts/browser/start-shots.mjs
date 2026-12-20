// the picture behind the start screen of the game /castle (the castle built whole with the dragon, seen through a lens): looked at, pressed through and measured.
//   node scripts/browser/start-shots.mjs shots    the start screen with the book at 480x800, 1280x800 and 1600x900, by day and by night: shots/start/start-w<width>-<day|night>.png;
//                                                 the picture alone (the book hidden by the script) at 1280: shots/start/alone-w1280-<day|night>.png, and a part of it twice larger
//   node scripts/browser/start-shots.mjs play     "play" is pressed: the walk comes, the layer of the picture is gone, the console is read; then a reload brings the start screen back
//   node scripts/browser/start-shots.mjs frames   the time of a frame of the start screen at 1280x800 and 1600x900 with the lens, for 20 seconds
//   node scripts/browser/start-shots.mjs round    the start screen and the view of the castle, there and back six times: no WebGL context is lost
//   node scripts/browser/start-shots.mjs still    with less motion the picture stands and the layer does not fade in
// it starts its own browser with no window by the common rules (browser.mjs), on a port of its own, and stops it at the end. the server of development must answer on localhost:1273.
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = 9393;
const SITE = "http://localhost:1273";
const OUT = new URL("../../shots/start/", import.meta.url).pathname;
const ANSWER = 30000;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const limit = setTimeout(() => { console.error("RED start-shots gave up after 600 s"); process.exit(1); }, 600000);
limit.unref?.();

// kept on the page: for every animation frame its time and the time its callbacks took; and every loss of a WebGL context
const HOOK = `(() => {
  const p = (window.__st = { frames: [], work: 0, lost: 0, made: 0 });
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => { const a = performance.now(); try { cb(t); } finally { p.work += performance.now() - a; } });
  const tick = (t) => { p.frames.push([t, p.work]); p.work = 0; if (p.frames.length > 6000) p.frames.splice(0, 1000); raf(tick); };
  raf(tick);
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    const made = get.call(this, kind, ...rest);
    if (made && /webgl/.test(kind) && !this.__seen) { this.__seen = true; p.made++; this.addEventListener("webglcontextlost", () => { p.lost++; }); }
    return made;
  };
})()`;

async function openTab(width, height) {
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
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
  await send("Emulation.setUserAgentOverride", { userAgent: await evaluate("navigator.userAgent"), acceptLanguage: "ru" });
  const tab = {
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
    async click(sel) {
      const at = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
      if (!at) return false;
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
      await pause(500);
      return true;
    },
    state: () => evaluate(`document.querySelector('[data-slot="game"]')?.dataset.gameState ?? "none"`),
    async close() { try { ws.close(); } catch { /* the tab is closed below */ } await fetch(`${base}/json/close/${page.id}`).catch(() => {}); },
  };
  return tab;
}

const READY = `document.querySelector('[data-slot="game-backdrop"][data-ready]')`;
const BOOK = `document.querySelector('[data-slot="game-menu"][data-part="book"]')`;

/** the start screen with nothing kept; at night the time of the settings is set as a player sets it and the page is opened again */
async function startScreen(tab, night) {
  await tab.goto("/castle");
  await pause(1500);
  await tab.evaluate(`localStorage.clear(); "ok"`);
  await tab.goto("/castle");
  await tab.until(BOOK);
  if (night) {
    await tab.click('[data-game="start.settings"]');
    await tab.click('[data-setting="time.night"]');
    await tab.goto("/castle");
    await tab.until(BOOK);
  }
  const ok = await tab.until(READY, 60000);
  // the picture has come in and the night has come to its light
  await pause(4000);
  return ok;
}

async function shots() {
  // a width and a time of day may be asked for alone: node scripts/browser/start-shots.mjs shots 1280 day
  const only = Number(process.argv[3]) || 0;
  const when = process.argv[4];
  for (const [width, height] of [[480, 800], [1280, 800], [1600, 900]].filter(([w]) => !only || w === only)) {
    const tab = await openTab(width, height);
    for (const night of [false, true].filter((n) => !when || (when === "night") === n)) {
      const time = night ? "night" : "day";
      const ok = await startScreen(tab, night);
      const seen = await tab.evaluate(`(() => { const b = ${BOOK}?.getBoundingClientRect(); const l = document.querySelector('[data-slot="game-backdrop"]'); return JSON.stringify({ state: document.querySelector('[data-slot="game"]')?.dataset.gameState, book: b ? [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)] : null, layer: !!l, canvases: document.querySelectorAll("canvas").length, contexts: window.__st.made, lost: window.__st.lost }); })()`);
      await tab.shoot(`${OUT}start-w${width}-${time}.png`);
      console.log(`${ok ? "ok " : "RED"} start w${width} ${time}: ${seen}`);
      if (width === 1280) {
        await tab.evaluate(`${BOOK}.hidden = true; ${BOOK}.setAttribute("data-hidden-by-script", ""); const s = document.createElement("style"); s.textContent = '[data-hidden-by-script] { display: none !important; }'; document.head.append(s); "ok"`);
        await pause(300);
        await tab.shoot(`${OUT}alone-w${width}-${time}.png`);
        // parts of the picture twice larger: the dragon on its tower, an edge of the castle against the sky, and the near ground
        await tab.shoot(`${OUT}alone-w${width}-${time}-top.png`, { x: 340, y: 0, width: 600, height: 300, scale: 2 });
        await tab.shoot(`${OUT}alone-w${width}-${time}-left.png`, { x: 0, y: 200, width: 500, height: 400, scale: 2 });
        await tab.shoot(`${OUT}alone-w${width}-${time}-bottom.png`, { x: 640, y: 400, width: 640, height: 400, scale: 2 });
      }
    }
    for (const l of [...new Set(tab.lines)]) console.log(`console w${width}: ${l}`);
    await tab.close();
  }
}

async function play() {
  const tab = await openTab(1280, 800);
  const ok = await startScreen(tab, false);
  const count = () => tab.evaluate(`JSON.stringify({ state: document.querySelector('[data-slot="game"]')?.dataset.gameState, layer: !!document.querySelector('[data-slot="game-backdrop"]'), canvases: document.querySelectorAll("canvas").length, contexts: window.__st.made, lost: window.__st.lost })`);
  console.log(`${ok ? "ok " : "RED"} the start screen: ${await count()}`);
  await tab.click('[data-game="start.play"]');
  const walking = await tab.until(`/^(walk|action)/.test(document.querySelector('[data-slot="game"]')?.dataset.gameState ?? "")`, 60000);
  await pause(5000);
  await tab.shoot(`${OUT}after-play-w1280.png`);
  const after = JSON.parse(await count());
  console.log(`${walking && !after.layer && after.lost === 0 ? "ok " : "RED"} after "play": ${JSON.stringify(after)}`);
  // a reload brings the start screen and its picture back
  await tab.goto("/castle");
  await tab.until(BOOK);
  const again = await tab.until(READY, 60000);
  await pause(1500);
  await tab.shoot(`${OUT}after-reload-w1280.png`);
  console.log(`${again ? "ok " : "RED"} after a reload: ${await count()}`);
  // the settings of the start screen open over the same picture
  await tab.click('[data-game="start.settings"]');
  await tab.shoot(`${OUT}start-settings-w1280.png`);
  for (const l of [...new Set(tab.lines)]) console.log(`console: ${l}`);
  if (tab.lines.length === 0) console.log("console: nothing");
  await tab.close();
}

/** the start screen and the view of the castle, there and back several times: each makes a world of its own, and none may be lost */
async function round() {
  const tab = await openTab(1280, 800);
  await startScreen(tab, false);
  for (let n = 0; n < 6; n++) {
    await tab.click('[data-game="start.overview"]');
    const there = await tab.until(`document.querySelector('[data-castle="leave"]') && !document.querySelector('[data-slot="game-backdrop"]')`, 30000);
    await pause(2500);
    await tab.click('[data-castle="leave"]');
    const back = await tab.until(READY, 30000);
    await pause(1500);
    // a browser keeps only so many drawing surfaces and takes the oldest away, which are those of the pictures that were let go of; the one on the screen must never be among them
    const seen = await tab.evaluate(`JSON.stringify({ state: document.querySelector('[data-slot="game"]')?.dataset.gameState, canvases: document.querySelectorAll("canvas").length, contexts: window.__st.made, lostOfOld: window.__st.lost, lostOnScreen: [...document.querySelectorAll("canvas")].some((c) => c.getContext("webgl2")?.isContextLost()) })`);
    console.log(`${there && back && !JSON.parse(seen).lostOnScreen ? "ok " : "RED"} round ${n + 1}: ${seen}`);
  }
  await tab.shoot(`${OUT}after-rounds-w1280.png`);
  for (const l of [...new Set(tab.lines)]) console.log(`console: ${l}`);
  if (tab.lines.length === 0) console.log("console: nothing");
  await tab.close();
}

/** with less motion the picture stands: two pictures of the canvas taken three seconds apart are the same, and the layer is there at once */
async function still() {
  const tab = await openTab(1280, 800);
  await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  const ok = await startScreen(tab, false);
  const clip = { x: 0, y: 0, width: 1280, height: 125, scale: 1 };
  const take = async () => (await tab.send("Page.captureScreenshot", { format: "png", clip })).result.data;
  const first = await take();
  await pause(3000);
  const second = await take();
  await tab.shoot(`${OUT}still-w1280.png`);
  const fade = await tab.evaluate(`getComputedStyle(document.querySelector('[data-slot="game-backdrop"]')).transitionDuration + " / opacity " + getComputedStyle(document.querySelector('[data-slot="game-backdrop"]')).opacity`);
  console.log(`${ok && first === second ? "ok " : "RED"} less motion: the picture is ${first === second ? "the same" : "another"} three seconds later; the fade of the layer ${fade}`);
  for (const l of [...new Set(tab.lines)]) console.log(`console: ${l}`);
  await tab.close();
}

const REPORT = `(() => {
  const p = window.__st, f = p.frames.filter((x) => x[0] >= p.mark);
  const gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
  const mean = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
  const sorted = (v) => [...v].sort((a, b) => a - b);
  const work = f.map((x) => x[1]);
  const r = (n) => Math.round(n * 100) / 100;
  return JSON.stringify({ frames: f.length, gap: r(mean(gaps)), gap95: r(sorted(gaps)[Math.floor(gaps.length * 0.95)] ?? 0), worstGap: r(Math.max(0, ...gaps)), over25: gaps.filter((g) => g > 25).length, work: r(mean(work)), work95: r(sorted(work)[Math.floor(work.length * 0.95)] ?? 0), worstWork: r(Math.max(0, ...work)) });
})()`;

async function frames() {
  for (const [width, height] of [[1280, 800], [1600, 900]]) {
    const tab = await openTab(width, height);
    const ok = await startScreen(tab, false);
    await pause(3000);
    await tab.evaluate(`window.__st.mark = performance.now(); "ok"`);
    await pause(20000);
    const r = JSON.parse(await tab.evaluate(REPORT));
    // the interval between frames is the measure of the card's work too: a card that cannot keep up misses frames of the screen, and the interval grows
    console.log(`${ok ? "ok " : "RED"} w${width}x${height}: frames ${r.frames} in 20 s, interval mean ${r.gap} ms, 95th ${r.gap95} ms, worst ${r.worstGap} ms, over 25 ms: ${r.over25}; work of a frame mean ${r.work} ms, 95th ${r.work95} ms, worst ${r.worstWork} ms`);
    for (const l of [...new Set(tab.lines)]) console.log(`console: ${l}`);
    await tab.close();
  }
}

mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser({ port: PORT });
let code = 0;
try {
  if (process.argv[2] === "frames") await frames();
  else if (process.argv[2] === "play") await play();
  else if (process.argv[2] === "round") await round();
  else if (process.argv[2] === "still") await still();
  else await shots();
} catch (err) {
  console.error(`RED ${String(err?.stack ?? err)}`);
  code = 1;
}
await browser.stop();
process.exit(code);
