// the baseline of the cost of the game's scenes for the plan of optimisation after Minecraft (.local/optimisation-minecraft.md): node scripts/browser/mc-baseline.mjs [tag]
// it measures only, it changes nothing. it starts the headless shell by the common rules (browser.mjs) on CDP_PORT (9394 by default) and stops only that one; the dev server must answer on :1273.
// for each scene (the start screen, the walk at the square, by the castle, the castle's vestibule, the throne room), at 1280x800:
//   - calls to draw and triangles of a frame (median and most), geometries / textures / programs the renderer holds (canvas.__info or __walk.weigh);
//   - the bytes of the textures of the scene (a texel is 4 bytes, a third more with mipmaps; textures counted once each);
//   - JS heap used, and how fast it grows between collections (the sum of the rises of the heap, sampled every 100 ms, per second);
//   - frame intervals: mean, p95, worst, how many over 33 ms and over 50 ms;
//   - the main thread: script time and task time per frame (Performance.getMetrics, the difference over the window);
//   - React commits per second (a stub of the devtools hook counts onCommitFiberRoot);
//   - for the start screen and the rooms of the castle: the time from navigation to the first frame that drew, and the worst frame in the first 3 s.
// out: shots/mc-baseline/<tag>.json and a picture of each scene
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser, browserOnPort } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9394;
process.env.CDP_PORT = String(PORT);
const { openTab, pause, limit } = await import("./castle-cdp.mjs");
limit(900000, "mc-baseline");
const TAG = process.argv[2] ?? "now";
const OUT = new URL("../../shots/mc-baseline/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const WATCH = Number(process.env.WATCH ?? 8000);

const REACT = `(() => {
  const r = (window.__react = { commits: [] });
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, isDisabled: false, renderers: new Map(), inject() { return 1; }, checkDCE() {}, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
    onCommitFiberRoot() { r.commits.push(performance.now()); if (r.commits.length > 20000) r.commits.splice(0, 5000); } };
})()`;

const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const rows = {};
try {
  const tab = await openTab(1280, 800);
  // DPR=2: a retina screen (four times the pixels); THROTTLE=4: the main thread four times slower, as a weak laptop
  if (process.env.DPR) await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: Number(process.env.DPR), mobile: false });
  if (process.env.THROTTLE) await tab.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.THROTTLE) });
  await tab.send("Performance.enable");
  await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: REACT });
  const metrics = async () => Object.fromEntries(((await tab.send("Performance.getMetrics")).result?.metrics ?? []).map((x) => [x.name, x.value]));
  const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
  const has = (sel) => tab.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
  const click = async (sel) => {
    const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    if (!at) return false;
    for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
    await pause(400);
    return true;
  };
  const waitState = async (want, tries = 60) => {
    for (let n = 0; n < tries && (await state()) !== want; n++) await pause(500);
  };
  /** what the scene holds: by __walk.weigh() in the castle's walk, else by walking the scene of the canvas */
  const holds = () => tab.evaluate(`(() => {
    const c = [...document.querySelectorAll("canvas")].find((c) => c.__info);
    const info = c ? c.__info() : null;
    const w = window.__walk?.weigh?.();
    const scene = c?.__scene?.();
    let texBytes = 0, tex = 0, lights = 0, meshes = 0, materials = new Set(), uniqueImages = new Set();
    if (scene) {
      const seen = new Set();
      const take = (v) => { if (v && v.isTexture && !seen.has(v)) { seen.add(v); const im = v.image; const p = (im?.width ?? 0) * (im?.height ?? 0) * 4 * (im?.depth ?? 1); texBytes += v.generateMipmaps ? p * 4 / 3 : p; if (im) uniqueImages.add(im); } };
      scene.traverse((o) => {
        if (o.isLight) lights++;
        if (!o.isMesh && !o.isPoints && !o.isSprite) return;
        if (o.visible) meshes++;
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) { materials.add(m); for (const v of Object.values(m)) take(v); if (m.uniforms) for (const u of Object.values(m.uniforms)) take(u.value); }
      });
      tex = seen.size;
    }
    return JSON.stringify({ info, weigh: w ? { ...w, heavy: undefined } : null, scene: scene ? { textures: tex, images: uniqueImages.size, textureMB: Math.round(texBytes / 1e5) / 10, lights, meshes, materials: materials.size } : null });
  })()`).then(JSON.parse);
  /** the frames of the next `ms`, with the main thread's cost and the heap's rises */
  const watch = async (ms) => {
    const m0 = await metrics();
    await tab.evaluate(`window.__q1.mark = performance.now(); window.__react.mark = performance.now(); "ok"`);
    const heaps = [];
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      heaps.push((await metrics()).JSHeapUsedSize);
      await pause(100);
    }
    const m1 = await metrics();
    const f = JSON.parse(await tab.evaluate(`(() => {
      const p = window.__q1, f = p.frames.filter((x) => x[0] >= p.mark);
      const gaps = f.slice(1).map((x, i) => x[0] - f[i][0]).sort((a, b) => a - b);
      const mean = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;
      const drew = f.filter((x) => x[1] > 0), med = (k) => { const v = drew.map((x) => x[k]).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : 0; };
      const commits = window.__react.commits.filter((t) => t >= window.__react.mark).length;
      return JSON.stringify({ frames: f.length, mean: +mean.toFixed(1), p95: +(gaps[Math.floor(gaps.length * 0.95)] ?? 0).toFixed(1), worst: Math.round(gaps.at(-1) ?? 0), over33: gaps.filter((g) => g > 33.4).length, over50: gaps.filter((g) => g > 50).length, draws: med(1), tris: med(2), maxDraws: Math.max(0, ...drew.map((x) => x[1])), maxTris: Math.max(0, ...drew.map((x) => x[2])), commits });
    })()`));
    let rise = 0;
    for (let i = 1; i < heaps.length; i++) if (heaps[i] > heaps[i - 1]) rise += heaps[i] - heaps[i - 1];
    const secs = ms / 1000;
    const per = f.frames || 1;
    return {
      ...f,
      reactPerSec: +(f.commits / secs).toFixed(1),
      scriptMsPerFrame: +(((m1.ScriptDuration - m0.ScriptDuration) * 1000) / per).toFixed(2),
      taskMsPerFrame: +(((m1.TaskDuration - m0.TaskDuration) * 1000) / per).toFixed(2),
      heapMB: Math.round(m1.JSHeapUsedSize / 1e5) / 10,
      heapTotalMB: Math.round(m1.JSHeapTotalSize / 1e5) / 10,
      allocMBperSec: +(rise / 1e6 / secs).toFixed(2),
      nodes: m1.Nodes,
      listeners: m1.JSEventListeners,
    };
  };
  /** from navigation: the first frame that drew, and the worst interval in the first 3 s after it */
  const firstFrame = () => tab.evaluate(`(() => {
    const f = window.__q1.frames, i = f.findIndex((x) => x[1] > 0);
    if (i < 0) return JSON.stringify(null);
    const t = f[i][0], early = f.filter((x) => x[0] >= t && x[0] < t + 3000);
    const gaps = early.slice(1).map((x, k) => x[0] - early[k][0]);
    const nav = performance.getEntriesByType("navigation")[0];
    return JSON.stringify({ firstDrawMs: Math.round(t), worstFirst3s: Math.round(Math.max(0, ...gaps)), longFirst3s: gaps.filter((g) => g > 50).length, domContentLoaded: Math.round(nav?.domContentLoadedEventEnd ?? 0), load: Math.round(nav?.loadEventEnd ?? 0), resources: performance.getEntriesByType("resource").length, transferKB: Math.round(performance.getEntriesByType("resource").reduce((a, r) => a + (r.transferSize || 0), 0) / 1024) });
  })()`).then(JSON.parse);
  const scene = async (name, first = null) => {
    const w = await watch(WATCH);
    const h = await holds();
    rows[name] = { ...w, first, holds: h };
    await tab.shoot(`${OUT}${TAG}-${name}.png`);
    const r = h.info ?? {};
    console.log(`${name.padEnd(9)} draws ${w.draws} (max ${w.maxDraws}) tris ${w.tris} geo ${r.geometries ?? h.weigh?.heldGeometries} tex ${r.textures ?? h.weigh?.heldTextures} prog ${r.programs ?? h.weigh?.programs} texMB ${h.scene?.textureMB ?? Math.round((h.weigh?.textureBytes ?? 0) / 1e5) / 10} lights ${h.scene?.lights ?? h.weigh?.lights} heap ${w.heapMB} MB alloc ${w.allocMBperSec} MB/s | mean ${w.mean} p95 ${w.p95} worst ${w.worst} >33 ${w.over33} >50 ${w.over50} | script ${w.scriptMsPerFrame} ms/frame task ${w.taskMsPerFrame} | react ${w.reactPerSec}/s ${first ? `| first ${JSON.stringify(first)}` : ""}`);
  };

  await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
  await tab.goto("/castle", 1500);
  await tab.evaluate(`localStorage.clear(); localStorage.setItem("i18nextLng", "ru"); "ok"`);
  // a warm load (the modules are in the cache of the dev server and of the browser), the first frame is told from it
  await tab.goto("/castle", 4000);
  await scene("start", await firstFrame());

  const sq = await tab.evaluate(`(async () => { const p = await import("/src/lessons/topics/plots.ts"); return JSON.stringify(p.VILLAGE_SQUARE); })()`).then(JSON.parse);
  await click('[data-game="start.play"], [data-game="start.continue"]');
  for (let n = 0; n < 10 && !(await has('[data-game="look.done"]')) && (await state()) !== "walk"; n++) await pause(500);
  if (await has('[data-game="look.done"]')) await click('[data-game="look.done"]');
  await waitState("walk");
  await pause(1500);
  const walkTo = async (x, z, yaw, pitch) => {
    await tab.evaluate(`window.__walkTo(${x}, ${z}, ${yaw}); "ok"`);
    await waitState("walk");
    await pause(1500);
    await tab.evaluate(`window.__walk?.turn?.(${yaw}, ${pitch}); "ok"`);
    await pause(500);
  };
  await walkTo(sq.x, sq.z + 9, Math.PI, -0.25);
  await scene("square");
  await walkTo(-14, -26, 0, -0.1);
  await scene("castle");

  for (const room of ["vestibule", "throne"]) {
    await tab.goto(`/castle-walk?place=${room}&stages=20&annexes=all&done=1`, 500);
    for (let n = 0; n < 200 && !(await tab.evaluate(`!!(window.__walk && window.__walk.where().phase === "walk")`).catch(() => false)); n++) await pause(100);
    await pause(3500);
    const first = await firstFrame();
    await scene(room, first);
  }
  for (const l of [...new Set(tab.lines)].slice(0, 15)) console.log(`console ${l.slice(0, 200)}`);
  await tab.close();
} finally {
  writeFileSync(`${OUT}${TAG}.json`, JSON.stringify(rows, null, 1));
  await own?.stop();
}
process.exit(0);
