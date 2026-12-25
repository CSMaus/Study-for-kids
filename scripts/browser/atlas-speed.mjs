// how fast the atlas of the castle opens in the game (src/components/CastleAtlas.tsx): the walk is entered as in atlas-shots.mjs, then the atlas is opened by the key M and by the button of
// the map, by day and by night, on a wide screen (1280x800) and on a phone held sideways (844x390). for each opening: the time from the press to the first frame with the atlas, and the long
// tasks (over 50 ms) in the 3 s after the press. with SHOTS=1 the opened atlas is shot to shots/atlas-fast/ (by day 1280x800 and by night 844x390).
//   CDP_PORT=9400 node scripts/browser/atlas-speed.mjs
import { mkdirSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9400;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = process.env.ATLAS_OUT || "atlas-fast";
const { openTab, pause, DIR } = await import("./castle-cdp.mjs");
if (process.env.SHOTS) mkdirSync(DIR, { recursive: true });
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const limit = setTimeout(() => {
  console.error("RED atlas-speed gave up after 600 s");
  process.exit(1);
}, 600000);

const STATE = `document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none"`;
const ATLAS = `document.querySelector('[data-slot="castle-atlas"] [data-part="atlas"]')`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 250) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(250);
  }
  return false;
};
const SEED = `(async () => {
  const { storeCastle } = await import("/src/lib/castle.ts");
  const { previewState } = await import("/src/castle/state/preview.ts");
  const r = await import("/src/castle/state/rules.ts");
  let s = previewState("built");
  s = r.openChest(s, "throne"); s = r.findIn(s, "throne"); s = r.openChest(s, "bedroom");
  storeCastle(s);
  await (await import("/src/i18n.ts")).default.changeLanguage("ru");
  return "seeded";
})()`;

async function walk(tab, night) {
  await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
  await tab.evaluate(SEED);
  await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  await until(tab, `document.querySelector('[data-slot="mini-map"][data-part="lens"]:not([data-empty])')`, 30000);
  await pause(2500);
}

/** watches one opening: the press is marked by `t0`, the first frame after the atlas is in the page by `frame`; the long tasks are gathered */
// the first frame with the atlas: at each frame after the press it is looked for before anything else of that frame runs; the frame that has it is drawn, and the time is taken by a message
// sent from it (it comes as soon as that frame is done, before the tasks the frame left behind)
const ARM = `(() => {
  const w = (window.__atlasSpeed = { t0: 0, frame: 0, long: [] });
  const tick = () => requestAnimationFrame(() => {
    if (!document.querySelector('[data-slot="castle-atlas"] [data-part="atlas"]')) return tick();
    const ch = new MessageChannel();
    ch.port1.onmessage = () => (w.frame = performance.now());
    ch.port2.postMessage(0);
  });
  w.go = () => { w.t0 = performance.now(); tick(); };
  addEventListener("keydown", () => { if (!w.t0) w.go(); }, { capture: true, once: true });
  const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) w.long.push(Math.round(e.duration)); });
  po.observe({ type: "longtask" });
  w.stop = () => po.disconnect();
  return "armed";
})()`;
const READ = `(() => { const w = window.__atlasSpeed; if (!w) return JSON.stringify({ open: -1, long: [], labels: 0 }); w.stop(); return JSON.stringify({ open: Math.round(w.frame - w.t0), long: w.long, labels: document.querySelectorAll('[data-slot="castle-atlas"] [data-k="label"]').length }); })()`;

async function once(tab, how) {
  await tab.evaluate(ARM);
  if (how === "key") {
    await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "m", code: "KeyM", windowsVirtualKeyCode: 77, text: "m" });
    await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "m", code: "KeyM", windowsVirtualKeyCode: 77 });
  } else await tab.evaluate(`window.__atlasSpeed.go(); document.querySelector('[data-game="hud.map"]')?.click(); "ok"`);
  const ok = await until(tab, `window.__atlasSpeed?.frame`, 60000);
  await pause(3000);
  const r = JSON.parse(await tab.evaluate(READ));
  return { ok, ...r };
}

const close = async (tab) => {
  await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-part="close"]')?.click(); "ok"`);
  await until(tab, `(${STATE}).startsWith("walk")`, 10000);
  await pause(1000);
};

/** PROFILE=1: one opening by the key on a wide screen by day, with the places of the code that took the most time (self time, ms) */
async function profile() {
  const tab = await openTab(1280, 800);
  await walk(tab, !!process.env.NIGHT);
  // PROFILE=first: the first opening of the page (nothing is kept yet); else the second
  if (process.env.PROFILE !== "first") {
    await once(tab, "key");
    await close(tab);
  }
  // each read of the layout (getScreenCTM, getBoundingClientRect) is timed: a long one is the page laid out again
  await tab.evaluate(`(() => { const t = (window.__reads = []); for (const [C, n] of [[SVGGraphicsElement, "getScreenCTM"], [Element, "getBoundingClientRect"], [SVGGraphicsElement, "getBBox"]]) { const f = C.prototype[n]; C.prototype[n] = function (...a) { const s = performance.now(); const r = f.apply(this, a); t.push([n, performance.now() - s]); return r; }; } return "ok"; })()`);
  if (process.env.TRACE) {
    // the work of the browser in the opening (style, layout, paint, script), from a trace: the main thread, by the kind of work, in ms
    const events = [];
    const got = new Promise((res) => {
      tab.hook.onEvent = (m) => {
        if (m.method === "Tracing.dataCollected") events.push(...m.params.value);
        if (m.method === "Tracing.tracingComplete") res();
      };
    });
    await tab.send("Tracing.start", { categories: "devtools.timeline,disabled-by-default-devtools.timeline,blink", transferMode: "ReportEvents" });
    const r = await once(tab, "key");
    await tab.send("Tracing.end");
    await got;
    const main = events.find((e) => e.name === "TracingStartedInBrowser")?.args?.data?.frames?.[0]?.processId;
    const sum = new Map();
    for (const e of events) if (e.ph === "X" && e.dur && (!main || e.pid === main) && ["ParseHTML", "UpdateLayoutTree", "Layout", "Paint", "PrePaint", "Layerize", "UpdateLayer", "CompositeLayers", "FunctionCall", "EventDispatch", "FireAnimationFrame", "TimerFire", "RunMicrotasks", "HitTest", "Commit", "ScrollLayer", "Decode Image", "RasterTask", "ParseAuthorStyleSheet", "IntersectionObserverController::computeIntersections"].includes(e.name)) sum.set(e.name, (sum.get(e.name) ?? 0) + e.dur / 1000);
    console.log(`trace: open ${r.open} ms, long [${r.long.join(", ")}]; ` + [...sum].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(", "));
  }
  await tab.send("Profiler.enable");
  await tab.send("Profiler.setSamplingInterval", { interval: 100 });
  await tab.send("Profiler.start");
  const r = await once(tab, "key");
  const { result } = await tab.send("Profiler.stop");
  console.log(`open ${r.open} ms, long tasks [${r.long.join(", ")}]`);
  console.log(`layout reads: ${await tab.evaluate(`(() => { const t = window.__reads; const slow = t.filter((x) => x[1] > 0.3); return t.length + " reads, " + t.reduce((s, x) => s + x[1], 0).toFixed(1) + " ms; over 0.3 ms: " + slow.length + " [" + slow.map((x) => x[0].slice(3, 9) + " " + x[1].toFixed(1)).join(", ") + "]"; })()`)}`);
  // the frames of the labels as the letters measure them, against the frames the page gives (in points of the screen): the largest gap
  console.log(`label frames: ${await tab.evaluate(`(async () => {
    const { textFrame } = await import("/ui-kit/src/components/castle-atlas/core.ts");
    let worst = 0, n = 0, which = "";
    for (const svg of document.querySelectorAll('[data-slot="castle-atlas"] [data-part="page"]'))
      for (const t of svg.querySelectorAll('[data-k="label"], [data-k="note"]')) {
        const m = t.getScreenCTM(); const r = t.getBoundingClientRect();
        const b = textFrame(svg, t, parseFloat(t.getAttribute("x")), parseFloat(t.getAttribute("y")), t.getAttribute("text-anchor") ?? "start", m.a);
        if (!b) continue; n++;
        const s = [m.a * b.x0 + m.e - r.left, m.a * b.x1 + m.e - r.right, m.d * b.y0 + m.f - r.top, m.d * b.y1 + m.f - r.bottom].map(Math.abs);
        if (Math.max(...s) > worst) { worst = Math.max(...s); which = (t.textContent ?? "").slice(0, 30) + (t.dataset.fit ? " (fit)" : "") + " " + s.map((v) => v.toFixed(2)).join("/"); }
      }
    return n + " labels, largest gap " + worst.toFixed(2) + " px: " + which;
  })()`)}`);
  const p = result.profile;
  const self = new Map();
  const byId = new Map(p.nodes.map((n) => [n.id, n]));
  const dt = new Map();
  p.samples.forEach((id, i) => dt.set(id, (dt.get(id) ?? 0) + (p.timeDeltas[i] ?? 0)));
  for (const [id, us] of dt) {
    const n = byId.get(id);
    const k = `${n.callFrame.functionName || "(anon)"} ${n.callFrame.url.split("/").slice(-2).join("/").split("?")[0]}:${n.callFrame.lineNumber + 1}`;
    self.set(k, (self.get(k) ?? 0) + us / 1000);
  }
  // the time of the opening itself: the samples between the press and the frame, by the file they ran in
  const files = new Map();
  let t = p.startTime;
  const t0 = p.startTime + (r.t0abs ?? 0);
  p.samples.forEach((id, i) => {
    t += p.timeDeltas[i] ?? 0;
    const n = byId.get(id);
    const file = n.callFrame.url ? n.callFrame.url.split("/").slice(-1)[0].split("?")[0] : n.callFrame.functionName || "(native)";
    files.set(file, (files.get(file) ?? 0) + (p.timeDeltas[i] ?? 0) / 1000);
  });
  console.log("by file: " + [...files].filter(([k]) => k !== "(idle)").sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, ms]) => `${k} ${ms.toFixed(1)}`).join(", "));
  void t0;
  for (const [k, ms] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 30)) if (!k.startsWith("(idle)")) console.log(`${ms.toFixed(1).padStart(8)}  ${k}`);
  await tab.close();
}

try {
  if (process.env.PROFILE) await profile();
  else for (const night of [false, true]) {
    const time = night ? "night" : "day";
    for (const [w, h, mobile] of [
      [1280, 800, false],
      [844, 390, true],
    ]) {
      const tab = await openTab(w, h, { mobile });
      await walk(tab, night);
      // the first opening of the page (nothing measured yet), the same again (kept), and one at another size of the window (set anew, as after a change of the castle)
      for (const [how, said] of [
        ["key", "first"],
        ["button", "again"],
        ["key", "new size"],
      ]) {
        if (said === "new size") {
          await tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h + 16, deviceScaleFactor: 1, mobile });
          await pause(1500);
        }
        const r = await once(tab, how);
        console.log(`${r.ok && r.open <= 50 && !r.long.length ? "ok " : "RED"} ${time} ${w}x${h} ${how}, ${said}: open ${r.open} ms, long tasks [${r.long.join(", ")}], labels ${r.labels}`);
        if (process.env.SHOTS && how === "button" && ((!night && w === 1280) || (night && w === 844))) await tab.shoot(`${DIR}${time}-${w}x${h}.png`);
        await close(tab);
      }
      for (const l of [...new Set(tab.lines)]) console.log(`    console: ${l}`);
      await tab.close();
    }
  }
} finally {
  clearTimeout(limit);
  await own?.stop();
}
process.exit(0);
