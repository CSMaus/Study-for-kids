// the small map of the walk (docs/story-pack-k2-cas-fix/30-GAME-SCREEN.md, section 4), looked at and measured on the page of development /castle-walk.
//   node scripts/browser/minimap-shots.mjs shots    pictures of the world outside and of rooms, on a narrow and a wide window, by day and by night: shots/minimap/<place>-w<width>-<day|night>.png,
//                                                   and the map itself three times larger: shots/minimap/<place>-map-w<width>-<day|night>.png
//   node scripts/browser/minimap-shots.mjs frames   the time of a frame while the hero is moved along a line, with the map and without it (the module of the map is answered by an empty one)
//   node scripts/browser/minimap-shots.mjs press    on the page of the game /castle: the walk is entered, the small map is pressed, the state of the game after it is printed
// it starts its own browser with no window by the common rules (browser.mjs), on a port of its own, and stops it at the end. the server of development must answer on localhost:1273.
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = 9392;
const SITE = "http://localhost:1273";
const OUT = new URL("../../shots/minimap/", import.meta.url).pathname;
const ANSWER = 30000;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const limit = setTimeout(() => { console.error("RED minimap-shots gave up after 600 s"); process.exit(1); }, 600000);
limit.unref?.();

// kept on the page: for every animation frame its time, the time its callbacks took, and how many times pixels were read back (a picture of the map was taken)
const HOOK = `(() => {
  const p = (window.__mm = { frames: [], work: 0, reads: 0 });
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => { const a = performance.now(); try { cb(t); } finally { p.work += performance.now() - a; } });
  const read = WebGL2RenderingContext.prototype.readPixels;
  WebGL2RenderingContext.prototype.readPixels = function (...a) { p.reads++; return read.apply(this, a); };
  const tick = (t) => { p.frames.push([t, p.work, p.reads]); p.work = 0; p.reads = 0; if (p.frames.length > 6000) p.frames.splice(0, 1000); raf(tick); };
  raf(tick);
})()`;

async function openTab(width, height, mobile = false) {
  const base = `http://127.0.0.1:${PORT}`;
  const page = await (await fetch(`${base}/json/new?about:blank`, { method: "PUT", signal: AbortSignal.timeout(10000) })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const waiting = new Map();
  const heard = new Map();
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
    heard.get(m.method)?.(m.params);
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
    on: (method, fn) => heard.set(method, fn),
    async goto(path) { await send("Page.navigate", { url: `${SITE}${path}` }); },
    /** waits until the expression is true on the page; false when it never was */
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

const TAKEN = `document.querySelector('[data-slot="mini-map"][data-part="lens"]:not([data-empty])') && window.__walk && window.__walk.where().phase === "walk"`;
const PLACES = [
  ["world", "place=world&by=village"],
  ["court", "place=world&by=entry"],
  ["throne", "place=throne&by=portal"],
  ["library", "place=library&by=niche-east"],
  ["nest", "place=nest&by=gallery-nest"],
  ["vestibule", "place=vestibule&by=entry"],
];

async function shots() {
  for (const [width, height] of [[480, 844], [1280, 800]]) {
    const tab = await openTab(width, height, width <= 600);
    for (const evening of [0, 1]) {
      for (const [name, query] of PLACES) {
        const time = evening ? "night" : "day";
        await tab.goto(`/castle-walk?${query}&done=0&evening=${evening}`);
        const ok = await tab.until(TAKEN);
        // the picture is taken again a little later, when the place has settled
        await pause(5500);
        const seen = JSON.parse(await tab.evaluate(`(() => {
          const root = document.querySelector('[data-slot="mini-map"][data-part="root"]');
          if (!root) return JSON.stringify(null);
          const r = root.getBoundingClientRect(), m = root.querySelector('[data-part="map"]').getBoundingClientRect();
          const info = root.querySelector('[data-part="info"]');
          return JSON.stringify({ x: r.left, y: r.top, w: Math.max(r.width, info ? info.getBoundingClientRect().width : 0), h: r.height, map: m.width, text: info ? info.innerText.replace(/\\n/g, " | ") : "", dots: root.querySelectorAll('[data-part="dot"]').length, aim: !root.querySelector('[data-part="aim"]').hidden, where: window.__walk ? window.__walk.where() : null });
        })()`));
        await tab.shoot(`${OUT}${name}-w${width}-${time}.png`);
        if (seen) await tab.shoot(`${OUT}${name}-map-w${width}-${time}.png`, { x: Math.max(0, seen.x - 12), y: Math.max(0, seen.y - 12), width: seen.w + 24, height: seen.h + 24, scale: 3 });
        console.log(`${ok ? "ok " : "RED"} ${name} w${width} ${time}: map ${seen ? Math.round(seen.map) : "none"} px, dots ${seen?.dots ?? 0}, goal on the rim ${seen?.aim ?? false}, text "${seen?.text ?? ""}"`);
      }
    }
    for (const l of [...new Set(tab.lines)]) console.log(`console w${width}: ${l}`);
    await tab.close();
  }
}

const STUB = Buffer.from("export function CastleMiniMap() { return null; }\n").toString("base64");
/** the hero is moved along a line, there and back, at the speed of a walk, by the page's own frames */
const MOVER = `(() => {
  const w = window.__walk, from = w.where(), t0 = performance.now();
  const go = (t) => { const s = (t - t0) / 1000; w.put(from.x, from.z + REACH * Math.sin((s * 5) / REACH), from.yaw + s * 0.4); window.__mover = requestAnimationFrame(go); };
  window.__mover = requestAnimationFrame(go);
  return "ok";
})()`;
const REPORT = `(() => {
  const p = window.__mm, f = p.frames.filter((x) => x[0] >= p.mark);
  const gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
  const mean = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
  const sorted = (v) => [...v].sort((a, b) => a - b);
  const work = f.map((x) => x[1]), taking = f.filter((x) => x[2] > 0).map((x) => x[1]), plain = f.filter((x) => x[2] === 0).map((x) => x[1]);
  const r = (n) => Math.round(n * 100) / 100;
  return JSON.stringify({ frames: f.length, gap: r(mean(gaps)), worstGap: r(Math.max(0, ...gaps)), over25: gaps.filter((g) => g > 25).length, work: r(mean(work)), work95: r(sorted(work)[Math.floor(work.length * 0.95)] ?? 0), worstWork: r(Math.max(0, ...work)), takes: taking.length, takeWork: r(mean(taking)), plainWork: r(mean(plain)) });
})()`;

async function frames() {
  for (const [name, query, reach] of [["world", "place=world&by=village", 14], ["throne", "place=throne&by=portal", 3]]) {
    for (const withMap of [true, false, true, false]) {
      const tab = await openTab(1280, 800);
      if (!withMap) {
        await tab.send("Fetch.enable", { patterns: [{ urlPattern: "*CastleMiniMap.tsx*" }] });
        tab.on("Fetch.requestPaused", (p) => void tab.send("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/javascript" }], body: STUB }));
      }
      await tab.goto(`/castle-walk?${query}&done=0`);
      await tab.until(`window.__walk && window.__walk.where().phase === "walk"`);
      await pause(6000);
      const has = await tab.evaluate(`!!document.querySelector('[data-slot="mini-map"]')`);
      await tab.evaluate(MOVER.replaceAll("REACH", String(reach)));
      await pause(2000);
      await tab.evaluate(`window.__mm.mark = performance.now(); "ok"`);
      await pause(20000);
      const r = JSON.parse(await tab.evaluate(REPORT));
      console.log(`${name} ${has ? "with the map   " : "without the map"}: frames ${r.frames}, interval mean ${r.gap} ms worst ${r.worstGap} ms over 25 ms: ${r.over25}; work of a frame mean ${r.work} ms, 95th ${r.work95} ms, worst ${r.worstWork} ms; pictures taken ${r.takes} (a frame that takes one ${r.takeWork} ms, a frame that does not ${r.plainWork} ms)`);
      for (const l of [...new Set(tab.lines)]) console.log(`console: ${l}`);
      await tab.close();
    }
  }
}

/** on the page of the game: the walk is entered from the start screen, the small map is pressed, and the state of the game is read (the pause, on its page of the map) */
async function press() {
  for (const [width, height] of [[480, 844], [1280, 800]]) {
    const tab = await openTab(width, height, width <= 600);
    await tab.goto("/castle");
    const state = () => tab.evaluate(`document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none"`);
    await tab.until(`document.querySelector('[data-slot="game"]') && document.querySelector('[data-slot="game"]').getAttribute("data-game-state") !== "loading"`);
    console.log(`w${width}: the game begins in the state ${await state()}`);
    // the large button of the start screen, until the walk is on
    for (let n = 0; n < 4 && !String(await state()).startsWith("walk"); n++) {
      await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
      await tab.until(`(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "").startsWith("walk")`, 30000);
    }
    const walking = await tab.until(`document.querySelector('[data-slot="mini-map"][data-part="lens"]:not([data-empty])')`, 30000);
    await pause(5000);
    const box = JSON.parse(await tab.evaluate(`(() => { const m = document.querySelector('[data-slot="mini-map"][data-part="map"]'); if (!m) return "null"; const r = m.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * 0.8); return JSON.stringify({ x: r.left, y: r.top, w: r.width, h: r.height, shown: !m.closest('[hidden]'), onTop: !!top && !!top.closest('[data-slot="mini-map"]') }); })()`));
    await tab.shoot(`${OUT}game-w${width}-walk.png`);
    console.log(`w${width}: state ${await state()}, the map has a picture ${walking}, its place ${JSON.stringify(box)}`);
    if (box) {
      const at = { x: box.x + box.w / 2, y: box.y + box.h * 0.8, button: "left", clickCount: 1 };
      await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", ...at });
      await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at });
      await pause(1500);
      const after = await tab.evaluate(`JSON.stringify({ state: document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state"), hidden: !!document.querySelector('[data-slot="mini-map"][data-part="root"]')?.hidden, largeMap: !!document.querySelector('[data-slot="castle-map"]') })`);
      await tab.shoot(`${OUT}game-w${width}-pressed.png`);
      console.log(`w${width}: after a press on the small map ${after}`);
    }
    for (const l of [...new Set(tab.lines)]) console.log(`console w${width}: ${l}`);
    await tab.close();
  }
}

mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser({ port: PORT });
let code = 0;
try {
  if (process.argv[2] === "frames") await frames();
  else if (process.argv[2] === "press") await press();
  else await shots();
} catch (err) {
  console.error(`RED ${String(err?.stack ?? err)}`);
  code = 1;
}
await browser.stop();
process.exit(code);
