// the small map of the walk (docs/story-pack-k2-cas-fix/30-GAME-SCREEN.md, section 4), looked at and measured on the page of development /castle-walk.
//   node scripts/browser/minimap-shots.mjs shots    pictures of the world outside and of rooms, on a narrow and a wide window, by day and by night: shots/minimap/<place>-w<width>-<day|night>.png,
//                                                   and the map itself three times larger: shots/minimap/<place>-map-w<width>-<day|night>.png
//   node scripts/browser/minimap-shots.mjs frames   the time of a frame while the hero is moved along a line, with the map and without it (the module of the map is answered by an empty one)
//   node scripts/browser/minimap-shots.mjs built    by the castle: the map with nothing built and, on the same page, with all built (shots/minimap/built-before.png, built-after.png)
//   node scripts/browser/minimap-shots.mjs press    on the page of the game /castle: the walk is entered, the small map is pressed, the state of the game after it is printed
// it starts its own browser with no window by the common rules (browser.mjs), on a port of its own, and stops it at the end. the server of development must answer on localhost:1273.
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

// MAP_PORT and MAP_OUT (a folder under shots/) may name another port and folder, so two runs can be compared with shot-diff.mjs
const PORT = Number(process.env.MAP_PORT) || 9392;
const SITE = "http://localhost:1273";
const OUT = new URL(`../../shots/${process.env.MAP_OUT ?? "minimap"}/`, import.meta.url).pathname;
const ANSWER = 30000;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

const limit = setTimeout(() => { console.error("RED minimap-shots gave up after 600 s"); process.exit(1); }, 600000);
limit.unref?.();

// kept on the page: for every animation frame its time, the time its callbacks took, and how many times pixels were read back (a picture of the map was taken)
const HOOK = `(() => {
  const p = (window.__mm = { frames: [], work: 0, reads: 0, copies: 0 });
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => { const a = performance.now(); try { cb(t); } finally { p.work += performance.now() - a; } });
  const read = WebGL2RenderingContext.prototype.readPixels;
  WebGL2RenderingContext.prototype.readPixels = function (...a) { p.reads++; return read.apply(this, a); };
  // a square of the map's picture copied off the screen of the scene (the picture of a place is made of such squares, drawn once for each change)
  const copy = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (source, ...a) { if (source instanceof HTMLCanvasElement && !source.getContext("2d")) p.copies++; return copy.call(this, source, ...a); };
  const tick = (t) => { p.frames.push([t, p.work, p.reads, p.copies]); p.work = 0; p.reads = 0; p.copies = 0; if (p.frames.length > 6000) p.frames.splice(0, 1000); raf(tick); };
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
        // the map is counted from the blocks of the place (src/world/topmap.ts): no pixels are ever read back from the screen for it
        const reads = await tab.evaluate(`window.__mm.frames.reduce((n, f) => n + f[2], 0)`);
        if (reads > 0) console.log(`RED ${name} w${width} ${time}: pixels were read back from the screen ${reads} times`);
        await tab.shoot(`${OUT}${name}-w${width}-${time}.png`);
        if (seen) await tab.shoot(`${OUT}${name}-map-w${width}-${time}.png`, { x: Math.max(0, seen.x - 12), y: Math.max(0, seen.y - 12), width: seen.w + 24, height: seen.h + 24, scale: 3 });
        console.log(`${ok ? "ok " : "RED"} ${name} w${width} ${time}: map ${seen ? Math.round(seen.map) : "none"} px, dots ${seen?.dots ?? 0}, goal on the rim ${seen?.aim ?? false}, text "${seen?.text ?? ""}"`);
      }
    }
    for (const l of [...new Set(tab.lines)]) console.log(`console w${width}: ${l}`);
    await tab.close();
  }
}

const STUB = Buffer.from("export function CastleMiniMap() { return null; }\nexport function CastleGroundTitle() { return null; }\n").toString("base64");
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

/**
 * what one new picture of the map costs: the evening is brought (the address of the page changes, the page stays), the light eases into the night, and the map is drawn for the dusk and
 * for the night. the frame that draws the place from above is the one just before the squares are copied; its work and the work of the frames that copy are told apart from the rest
 */
const CHANGE_REPORT = `(() => {
  const p = window.__mm, f = p.frames.filter((x) => x[0] >= p.mark);
  const r = (n) => Math.round(n * 100) / 100;
  const mean = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
  const drawing = f.filter((x, i) => x[3] === 0 && f[i + 1] && f[i + 1][3] > 0).map((x) => x[1]);
  const copying = f.filter((x) => x[3] > 0).map((x) => x[1]);
  const plain = f.filter((x, i) => x[3] === 0 && !(f[i + 1] && f[i + 1][3] > 0)).map((x) => x[1]);
  const gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
  return JSON.stringify({ frames: f.length, pictures: drawing.length, drawWork: drawing.map(r), squares: f.reduce((n, x) => n + x[3], 0), copyWork: r(mean(copying)), copyWorst: r(Math.max(0, ...copying)), plainWork: r(mean(plain)), plainWorst: r(Math.max(0, ...plain)), worstGap: r(Math.max(0, ...gaps)), reads: f.reduce((n, x) => n + x[2], 0) });
})()`;
async function change() {
  for (const [name, query] of [["world", "place=world&by=village"], ["court", "place=world&by=entry"], ["throne", "place=throne&by=portal"], ["vestibule", "place=vestibule&by=entry"]]) {
    const tab = await openTab(1280, 800);
    await tab.goto(`/castle-walk?${query}&done=0&evening=0`);
    await tab.until(TAKEN);
    await pause(6000);
    await tab.evaluate(`window.__mm.mark = performance.now(); "ok"`);
    await pause(10000);
    const quiet = JSON.parse(await tab.evaluate(CHANGE_REPORT));
    await tab.evaluate(`window.__mm.mark = performance.now(); "ok"`);
    await tab.evaluate(`(() => { const u = "/castle-walk?${query}&done=0&evening=1"; history.pushState(history.state, "", u); history.pushState(history.state, "", u); history.back(); return "ok"; })()`);
    await pause(15000);
    const night = JSON.parse(await tab.evaluate(CHANGE_REPORT));
    console.log(`  ${name}: ${await tab.evaluate(`location.search + " frames " + window.__mm.frames.length + " mark " + window.__mm.mark + " now " + performance.now()`)}`);
    console.log(`${name} 10 s with nothing changing: pictures ${quiet.pictures}, squares ${quiet.squares}, frame work mean ${quiet.plainWork} ms; the evening brought: pictures ${night.pictures} (the frame that draws the place: ${night.drawWork.join(", ")} ms), squares ${night.squares} (a frame that copies one: mean ${night.copyWork} ms, worst ${night.copyWorst} ms), other frames mean ${night.plainWork} ms worst ${night.plainWorst} ms, worst interval ${night.worstGap} ms, pixels read back ${quiet.reads + night.reads}`);
    for (const l of [...new Set(tab.lines)]) console.log(`console: ${l}`);
    await tab.close();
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

/**
 * the map follows what the child built: by the castle with nothing built, then, on the same page with no new loading, with every stage built (the address is changed as the router hears it).
 * the picture of the map before and after is shot, and the part of its pixels that changed is printed; none changed is RED
 */
async function built() {
  const tab = await openTab(480, 844, true);
  const mapPixels = `(() => { const c = document.querySelector('[data-slot="mini-map"][data-part="picture"]'); if (!c) return ""; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 7 + d[i + 2] * 13) | 0; return c.width + "x" + c.height + ":" + h; })()`;
  const clipOf = async () => {
    const r = JSON.parse(await tab.evaluate(`JSON.stringify(document.querySelector('[data-slot="mini-map"][data-part="root"]').getBoundingClientRect())`));
    return { x: Math.max(0, r.x - 12), y: Math.max(0, r.y - 12), width: r.width + 24, height: r.height + 24, scale: 3 };
  };
  await tab.goto(`/castle-walk?place=world&by=entry&done=0&stages=0&annexes=`);
  await tab.until(TAKEN);
  await pause(4000);
  const before = await tab.evaluate(mapPixels);
  await tab.shoot(`${OUT}built-before.png`, await clipOf());
  // a new entry of the history, and back to it: the router reads the address again, the page stays
  await tab.evaluate(`(() => { const u = "/castle-walk?place=world&by=entry&done=0"; history.pushState(history.state, "", u); history.pushState(history.state, "", u); history.back(); return "ok"; })()`);
  await pause(9000);
  const after = await tab.evaluate(mapPixels);
  await tab.shoot(`${OUT}built-after.png`, await clipOf());
  const reads = await tab.evaluate(`window.__mm.frames.reduce((n, f) => n + f[2], 0)`);
  console.log(`${before && after && before !== after ? "ok " : "RED"} the map after the castle was built: before ${before}, after ${after}; pixels read back ${reads}`);
  for (const l of [...new Set(tab.lines)]) console.log(`console: ${l}`);
  await tab.close();
}

/**
 * a house built on a plot of the village while the walk stands by it: the walk in one tab, the house built to its end in another (the record of the app is shared, the walk hears it);
 * the map is drawn again once the blocks of the house stopped growing in, never while they grow, and not again after that
 */
const HOUSE = process.env.MAP_HOUSE ?? "multiplication/house-a";
async function house() {
  const { READ_STEP, answersOf, pageOf, press, solve, startScript } = await import("./walk.mjs");
  const walk = await openTab(480, 844, true);
  const mapPixels = `(() => { const c = document.querySelector('[data-slot="mini-map"][data-part="picture"]'); if (!c) return ""; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 7 + d[i + 2] * 13) | 0; return String(h); })()`;
  const clip = async () => {
    const r = JSON.parse(await walk.evaluate(`JSON.stringify(document.querySelector('[data-slot="mini-map"][data-part="root"]').getBoundingClientRect())`));
    return { x: Math.max(0, r.x - 12), y: Math.max(0, r.y - 12), width: r.width + 24, height: r.height + 24, scale: 3 };
  };
  const copiesSince = `(() => { const p = window.__mm; return p.frames.filter((f) => f[0] >= p.mark).reduce((n, f) => n + f[3], 0); })()`;
  await walk.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript(null) });
  await walk.goto(`/castle-walk?place=world&by=village&done=0`);
  await walk.until(TAKEN);
  await walk.evaluate(`window.__walk.put(${process.env.MAP_HOUSE_X ?? 0}, ${process.env.MAP_HOUSE_Z ?? 4}, 0); "ok"`);
  await pause(5000);
  await walk.evaluate(`window.__mm.mark = performance.now(); "ok"`);
  const before = await walk.evaluate(mapPixels);
  await walk.shoot(`${OUT}house-before.png`, await clip());
  const { address } = pageOf(HOUSE);
  const build = await openTab(1280, 800);
  await build.goto(address);
  await build.until(`document.querySelector(${JSON.stringify('[data-slot="task"]')})`);
  await pause(2000);
  const answers = await answersOf(build.evaluate, HOUSE);
  await build.shoot(`${OUT}house-page.png`);
  console.log(`squares copied by the walk since it opened: ${await walk.evaluate(`window.__mm.frames.reduce((n, f) => n + f[3], 0)`)}; answers ${JSON.stringify(answers)}; step ${await build.evaluate(READ_STEP)}`);
  for (;;) {
    const now = JSON.parse(await build.evaluate(READ_STEP));
    if (!now || now.done) break;
    // a house is built by choosing one of the numbers under the question; a page with a field of the answer is answered by typing
    const chose = answers ? await build.evaluate(`(() => { const b = document.querySelector('[data-slot="task"] [data-choice="${answers[now.at - 1]}"]'); if (!b) return "none"; b.click(); return "ok"; })()`) : "none";
    if (chose === "ok") await pause(300);
    else if (!(await solve({ evaluate: build.evaluate, pause }, answers, now.at))) { console.log(`RED step ${now.at}: no right answer was found`); break; }
    if ((await build.evaluate(press("next"))) !== "ok") break;
    await pause(300);
  }
  const quietCopies = await walk.evaluate(copiesSince);
  console.log(`the house is built; squares copied by the walk while it was built: ${quietCopies}`);
  // the walk's tab hears the record and grows the house in: the map waits for the growth to end
  const seen = [];
  for (let s = 0; s < 20; s++) {
    await pause(1000);
    seen.push(`${s + 1}s:${(await walk.evaluate(mapPixels)) === before ? "old" : "new"}/${await walk.evaluate(copiesSince)}`);
  }
  const after = await walk.evaluate(mapPixels);
  await walk.shoot(`${OUT}house-after.png`, await clip());
  const late = await walk.evaluate(copiesSince);
  await walk.evaluate(`window.__mm.mark = performance.now(); "ok"`);
  await pause(10000);
  const quiet = await walk.evaluate(copiesSince);
  const reads = await walk.evaluate(`window.__mm.frames.reduce((n, f) => n + f[2], 0)`);
  console.log(`map each second (old/new picture, squares copied so far): ${seen.join(" ")}`);
  console.log(`${before !== after ? "ok " : "RED"} the map after the house was built: before ${before}, after ${after}; squares ${late}, then in 10 quiet seconds ${quiet}; pixels read back ${reads}`);
  for (const l of [...new Set([...walk.lines, ...build.lines])]) console.log(`console: ${l}`);
  await build.close();
  await walk.close();
}

/** the map of the world by the water and on the square: each bridge over the river, the fountain of the square, the moat at the castle's gate; narrow and wide, by day and by night */
const WATER_SPOTS = [
  ["bridge-path", -11, -19],
  ["bridge-wood", -26.5, -19],
  ["bridge-camp", 22, -20],
  ["fountain", 0, 16],
  ["moat-gate", -14, -38],
];
async function village() {
  for (const [width, height] of [[480, 844], [1280, 800]]) {
    const tab = await openTab(width, height, width <= 600);
    for (const evening of [0, 1]) {
      const time = evening ? "night" : "day";
      await tab.goto(`/castle-walk?place=world&by=village&done=0&evening=${evening}`);
      await tab.until(TAKEN);
      await pause(3000);
      for (const [name, x, z] of WATER_SPOTS) {
        await tab.evaluate(`window.__walk.put(${x}, ${z}, 0); "ok"`);
        await pause(1500);
        const seen = JSON.parse(await tab.evaluate(`JSON.stringify(document.querySelector('[data-slot="mini-map"][data-part="root"]')?.getBoundingClientRect() ?? null)`));
        if (seen) await tab.shoot(`${OUT}village-${name}-w${width}-${time}.png`, { x: Math.max(0, seen.x - 12), y: Math.max(0, seen.y - 12), width: seen.width + 24, height: seen.height + 24, scale: 3 });
        console.log(`${seen ? "ok " : "RED"} village ${name} w${width} ${time}`);
      }
    }
    const reads = await tab.evaluate(`window.__mm.frames.reduce((n, f) => n + f[2], 0)`);
    console.log(`${reads > 0 ? "RED" : "ok "} w${width}: pixels read back from the screen ${reads}`);
    for (const l of [...new Set(tab.lines)]) console.log(`console w${width}: ${l}`);
    await tab.close();
  }
}

/** what the small map holds of the heap: the heap after a collection, with the map and without it (the module of the map is answered by an empty one, so no picture is counted) */
async function heap() {
  for (const [name, query] of [["world", "place=world&by=village"], ["court", "place=world&by=entry"], ["vestibule", "place=vestibule&by=entry"], ["throne", "place=throne&by=portal"]]) {
    const row = [];
    for (const withMap of [true, false]) {
      const tab = await openTab(1280, 800);
      await tab.send("Performance.enable");
      if (!withMap) {
        await tab.send("Fetch.enable", { patterns: [{ urlPattern: "*CastleMiniMap.tsx*" }] });
        tab.on("Fetch.requestPaused", (p) => void tab.send("Fetch.fulfillRequest", { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/javascript" }], body: STUB }));
      }
      await tab.goto(`/castle-walk?${query}&done=0`);
      const walking = await tab.until(`window.__walk && window.__walk.where().phase === "walk"`);
      if (!walking) console.log(`RED ${name} ${withMap ? "with the map" : "without"}: the walk did not begin`);
      await pause(8000);
      await tab.send("HeapProfiler.enable");
      await tab.send("HeapProfiler.collectGarbage");
      await pause(500);
      const m = await tab.send("Performance.getMetrics");
      const used = m.result.metrics.find((x) => x.name === "JSHeapUsedSize")?.value ?? 0;
      row.push(`${withMap ? "with the map" : "without"} ${Math.round(used / 1e5) / 10} MB`);
      await tab.close();
    }
    console.log(`heap after a collection, ${name}: ${row.join(", ")}`);
  }
}

mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser({ port: PORT });
let code = 0;
try {
  if (process.argv[2] === "built") await built();
  else if (process.argv[2] === "heap") await heap();
  else if (process.argv[2] === "village") await village();
  else if (process.argv[2] === "house") await house();
  else if (process.argv[2] === "change") await change();
  else if (process.argv[2] === "frames") await frames();
  else if (process.argv[2] === "press") await press();
  else await shots();
} catch (err) {
  console.error(`RED ${String(err?.stack ?? err)}`);
  code = 1;
}
await browser.stop();
process.exit(code);
