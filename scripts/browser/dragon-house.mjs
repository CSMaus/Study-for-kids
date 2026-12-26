// the red dragon by the field of a house's page (work A, subtask 1, .local/sandbox/spec-table-dragon.md 2.1–2.3, 4): the shots and the cost.
//   node scripts/browser/dragon-house.mjs measure [--before]   the cost at 832x384, DPR 2: with the processor slowed 4 times (CDP Emulation.setCPUThrottlingRate) and without;
//                                                              --before blocks the dragon's module, so the page is as it was before the dragon (the entry to compare with)
//   node scripts/browser/dragon-house.mjs shots                the shots: 1280x800 and 844x390 by day with the dragon lying and the blocks growing, the end of the house at night,
//                                                              less motion, the house that was built (day and night), and en, ru, fr, ko at 844
// starts the headless shell by the common rules (browser.mjs) on CDP_PORT (9402 when not given), needs the dev server on :1273 (the dragon's state is read from its hook of development,
// window.__dragonHouse). the time of a frame is the time of the page's own work in it: every callback of requestAnimationFrame is wrapped by this script (the code of the world may not
// read the clock, src/rules.test.ts), and the callbacks of one frame are added up. out: shots/dragon-house/
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { answersOf, READ_STEP, startScript } from "./walk.mjs";

const PORT = Number(process.env.CDP_PORT) || 9402;
const SITE = "http://localhost:1273";
const OUT = new URL("../../shots/dragon-house/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const mode = process.argv[2] ?? "measure";
const BEFORE = process.argv.includes("--before");
const HOUSE = process.env.HOUSE ?? "addition/a";
const [TOPIC, WHICH] = HOUSE.split("/");
const PAGE = `/topics/${TOPIC}/house/${WHICH}?seed=${Number(process.env.SEED ?? 31)}`;
const ROUTE = `${TOPIC}/house-${WHICH}`;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const stopAll = setTimeout(() => {
  console.error("RED dragon-house: gave up after 15 minutes");
  process.exit(1);
}, 900000);
stopAll.unref?.();

/** kept on the page from its first line: the work of each frame (the callbacks of requestAnimationFrame of one frame added up), the long tasks, and when the numbers could first be chosen */
const PROBE = `(() => {
  const raf = window.requestAnimationFrame.bind(window);
  const p = (window.__dh = { frames: [], long: [], entry: null, at: null, work: 0 });
  window.requestAnimationFrame = (cb) => raf((t) => {
    const s = performance.now();
    try { cb(t); } finally {
      const e = performance.now();
      if (p.at !== t) { if (p.at !== null) p.frames.push([p.at, p.work]); p.at = t; p.work = 0; }
      p.work += e - s;
      if (p.frames.length > 6000) p.frames.splice(0, 2000);
    }
  });
  // the calls of WebGL that take long (over 2 ms): what a long frame was spent on
  p.gl = [];
  for (const name of ["bufferData", "bufferSubData", "texImage2D", "texSubImage2D", "texImage3D", "texStorage2D", "linkProgram", "compileShader", "getProgramParameter", "getShaderParameter", "getProgramInfoLog", "useProgram", "drawElements", "drawArrays", "readPixels", "getError"]) {
    const proto = WebGL2RenderingContext.prototype, f = proto[name];
    proto[name] = function (...a) { const s = performance.now(); const r = f.apply(this, a); const d = performance.now() - s; if (d > 2) p.gl.push([Math.round(s), name, Math.round(d * 10) / 10]); return r; };
  }
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) p.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: "longtask", buffered: true }); } catch (e) {}
  const look = () => {
    if (p.entry === null) {
      const b = [...document.querySelectorAll("[data-choice]")];
      if (b.length && b.every((x) => !x.disabled)) p.entry = Math.round(performance.now());
    }
    if (p.entry === null) raf(look);
  };
  raf(look);
})()`;

async function openTab({ width, height, scale, mobile, reduced = false, lang = "en" }) {
  const page = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let n = 0;
  const wait = new Map();
  const lines = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) {
      wait.get(m.id)(m);
      wait.delete(m.id);
      return;
    }
    if (m.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(m.params.type)) lines.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 200)}`);
    if (m.method === "Runtime.exceptionThrown") lines.push(`exception: ${(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 200)}`);
  });
  const send = (method, params = {}) => new Promise((r) => { const id = ++n; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300));
    return r.result?.result?.value;
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile });
  if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  if (reduced) await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  // BLOCK=1: the dragon's module is not let in, the page is as it was before the dragon (to tell what the dragon changed)
  if (process.env.BLOCK) {
    await send("Network.enable");
    await send("Network.setBlockedURLs", { urls: ["*castle/dragon/guest*"] });
  }
  await send("Page.addScriptToEvaluateOnNewDocument", { source: PROBE });
  const begin = await send("Page.addScriptToEvaluateOnNewDocument", { source: startScript(lang) });
  return {
    send, evaluate, lines,
    /** from now on a new page keeps the runs left open (the start script drops them, so that a walk begins at the first step): for a reload in the middle of a house */
    keepRuns: () => send("Page.removeScriptToEvaluateOnNewDocument", { identifier: begin.result.identifier }),
    goto: async (path, ms) => { await send("Page.navigate", { url: `${SITE}${path}` }); await pause(ms); },
    /** a part of the screen, in pixels of the page, enlarged `zoom` times */
    shootPart: async (file, [x, y, w, h], zoom) => { const s = await send("Page.captureScreenshot", { format: "png", clip: { x, y, width: w, height: h, scale: zoom } }); writeFileSync(file, Buffer.from(s.result.data, "base64")); console.log(`  снимок ${file.replace(OUT, "shots/dragon-house/")}`); },
    shoot: async (file) => { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(file, Buffer.from(s.result.data, "base64")); console.log(`  снимок ${file.replace(OUT, "shots/dragon-house/")}`); },
    close: async () => { try { ws.close(); } catch { /* closed below */ } await fetch(`http://127.0.0.1:${PORT}/json/close/${page.id}`).catch(() => {}); },
  };
}

const dragonState = (tab) => tab.evaluate(`window.__dragonHouse?.state?.() ?? "none"`);
async function waitLying(tab, most = 40000) {
  const t0 = Date.now();
  while (Date.now() - t0 < most) {
    if ((await dragonState(tab)) === "lie") return Date.now() - t0;
    await pause(250);
  }
  return -1;
}
const info = (tab) => tab.evaluate(`JSON.stringify([...document.querySelectorAll("canvas")].filter((c) => c.__info).map((c) => c.__info())[0] ?? null)`).then(JSON.parse);
/** the frames from now for `ms`: the work of each, the 95th share and the worst, the gaps between frames, and the long tasks of the time */
async function frames(tab, ms) {
  const from = await tab.evaluate(`performance.now()`);
  await pause(ms);
  return JSON.parse(await tab.evaluate(`(() => {
    const p = window.__dh, f = p.frames.filter((x) => x[0] >= ${from});
    const work = f.map((x) => x[1]).sort((a, b) => a - b);
    const gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
    const q = (v, k) => v.length ? v[Math.min(v.length - 1, Math.floor(v.length * k))] : 0;
    const r = (x) => Math.round(x * 100) / 100;
    return JSON.stringify({ frames: f.length, p50: r(q(work, 0.5)), p95: r(q(work, 0.95)), worst: r(work.at(-1) ?? 0), gapWorst: r(Math.max(0, ...gaps)), gaps33: gaps.filter((g) => g > 33.4).length, long: p.long.filter((l) => l[0] >= ${from}) });
  })()`));
}
async function answerRight(tab) {
  const answers = await answersOf(tab.evaluate, ROUTE);
  const step = JSON.parse(await tab.evaluate(READ_STEP));
  const value = answers?.[step.at - 1];
  return tab.evaluate(`(() => { const b = [...document.querySelectorAll("[data-choice]")].find((el) => el.dataset.choice === ${JSON.stringify(String(value))}); if (!b) return "none"; b.click(); return "ok"; })()`);
}
const pressNext = (tab) => tab.evaluate(`(() => { const b = document.querySelector('[data-slot="task"] [data-task="next"]'); if (!b) return "none"; b.click(); return "ok"; })()`);

let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

const browser = await launchBrowser({ port: PORT });
try {
  if (mode === "measure") {
    const rows = {};
    for (const slow of [4, 1]) {
      const tab = await openTab({ width: 832, height: 384, scale: 2, mobile: true });
      if (BEFORE) {
        await tab.send("Network.enable");
        await tab.send("Network.setBlockedURLs", { urls: ["*castle/dragon/guest*"] });
      }
      await tab.send("Emulation.setCPUThrottlingRate", { rate: slow });
      // the first opening warms the server's modules; the second is measured
      await tab.goto(PAGE, 8000);
      await tab.goto(PAGE, 1000);
      let entry = null;
      for (let n = 0; n < 60 && entry === null; n++) {
        entry = await tab.evaluate(`window.__dh.entry`);
        if (entry === null) await pause(250);
      }
      const opening = await frames(tab, 2000);
      const lay = BEFORE ? 0 : await waitLying(tab);
      if (!BEFORE) say(lay >= 0, `замедление ${slow}: дракон лёг (${lay} мс после ожидания)`);
      await pause(1500);
      const lying = await frames(tab, 6000);
      const counts = await info(tab);
      say((await answerRight(tab)) === "ok", `замедление ${slow}: верный ответ нажат`);
      const growing = await frames(tab, 5000);
      const allLong = await tab.evaluate(`JSON.stringify(window.__dh.long)`).then(JSON.parse);
      rows[`x${slow}`] = { entry, opening, lying, growing, counts, allLong, state: await dragonState(tab) };
      console.log(`замедление ${slow}${BEFORE ? " (без дракона)" : ""}: кнопки активны через ${entry} мс; дракон ${rows[`x${slow}`].state}`);
      console.log(`  вход 2 с: кадров ${opening.frames}, p95 ${opening.p95} мс, худший ${opening.worst} мс, длинных задач ${opening.long.length} ${JSON.stringify(opening.long)}`);
      console.log(`  лёжка 6 с: кадров ${lying.frames}, p50 ${lying.p50}, p95 ${lying.p95} мс, худший ${lying.worst} мс, промежутков > 33 мс ${lying.gaps33} (худший ${lying.gapWorst}), длинных задач ${lying.long.length}`);
      console.log(`  рост 5 с: кадров ${growing.frames}, p50 ${growing.p50}, p95 ${growing.p95} мс, худший ${growing.worst} мс, промежутков > 33 мс ${growing.gaps33} (худший ${growing.gapWorst}), длинных задач ${growing.long.length} ${JSON.stringify(growing.long)}`);
      console.log(`  __info: вызовов ${counts?.calls}, треугольников ${counts?.triangles}, трава ${JSON.stringify(counts?.grass)}, программ ${counts?.programs}, геометрий ${counts?.geometries}`);
      console.log(`  все длинные задачи страницы: ${JSON.stringify(allLong)}`);
      if (process.env.GL) console.log(`  долгие вызовы WebGL: ${await tab.evaluate(`JSON.stringify(window.__dh.gl.slice(0, 60))`)}`);
      if (process.env.GL) console.log(`  кадры > 8 мс: ${await tab.evaluate(`JSON.stringify(window.__dh.frames.filter((f) => f[1] > 8).map((f) => [Math.round(f[0]), Math.round(f[1])]))`)}`);
      if (slow === 4 && !BEFORE) {
        say(lying.p95 <= 8 && growing.p95 <= 8, `замедление 4: p95 ≤ 8 мс (лёжка ${lying.p95}, рост ${growing.p95})`);
        say(lying.worst <= 25 && growing.worst <= 25, `замедление 4: худший кадр ≤ 25 мс (лёжка ${lying.worst}, рост ${growing.worst})`);
      }
      if (slow === 1 && !BEFORE) {
        const longAfter = [...lying.long, ...growing.long].filter((l) => l[1] > 50);
        say(longAfter.length === 0, `без замедления: задач > 50 мс в лёжке и росте нет (${JSON.stringify(longAfter)})`);
        say(lying.gaps33 === 0 && growing.gaps33 === 0, `без замедления: кадров > 33 мс нет (лёжка ${lying.gaps33}, рост ${growing.gaps33})`);
      }
      for (const l of [...new Set(tab.lines)].filter((x) => !x.includes("tanstack-router") && !x.includes("code-split"))) console.log(`  консоль: ${l}`);
      await tab.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      await tab.close();
    }
    writeFileSync(`${OUT}measure${BEFORE ? "-before" : ""}.json`, JSON.stringify(rows, null, 1));
  }

  if (mode === "measure-motions") {
    // the cost of each gesture of subtasks 2 and 3 (window.__dragonHouse commands), lazy and strong, the processor slowed 4 times and not: the frames of the 1.8 s after the command
    const rows = {};
    const GESTURES = (process.env.GESTURES ?? "poke,bite,smoke,shift,claw,paw").split(",");
    for (const slow of [4, 1]) {
      const tab = await openTab({ width: 832, height: 384, scale: 2, mobile: true });
      await tab.send("Emulation.setCPUThrottlingRate", { rate: slow });
      await tab.goto(PAGE, 8000);
      await tab.goto(PAGE, 1000);
      say((await waitLying(tab)) >= 0, `замедление ${slow}: дракон лёг`);
      await answerRight(tab);
      await pause(2500);
      await pressNext(tab);
      await pause(2500);
      const all = [];
      for (const g of GESTURES) {
        for (const strength of ["lazy", "strong"]) {
          const ok = await tab.evaluate(`window.__dragonHouse.${g}("${strength}")`);
          const f = await frames(tab, 1800);
          all.push(f);
          rows[`x${slow} ${g} ${strength}`] = f;
          console.log(`  ×${slow} ${g} ${strength} (${ok}): кадров ${f.frames}, p95 ${f.p95} мс, худший ${f.worst} мс, промежутков > 33 мс ${f.gaps33}, длинных задач ${JSON.stringify(f.long)}`);
          // the block out after a strong nudge goes back by a right answer; a lazy one by the dragon itself
          if (g === "shift") await pause(strength === "lazy" ? 3500 : 0);
          if (g === "shift" && strength === "strong") {
            await answerRight(tab);
            await pause(2500);
            await pressNext(tab);
            await pause(2500);
          }
        }
      }
      const p95 = Math.max(...all.map((f) => f.p95));
      const worst = Math.max(...all.map((f) => f.worst));
      const long = all.flatMap((f) => f.long).filter((l) => l[1] > 50);
      const gaps = all.reduce((s, f) => s + f.gaps33, 0);
      console.log(`замедление ${slow}: наибольший p95 ${p95} мс, худший кадр ${worst} мс, задач > 50 мс ${long.length} ${JSON.stringify(long)}, промежутков > 33 мс ${gaps}`);
      if (slow === 4) say(p95 <= 8 && worst <= 25, `замедление 4: p95 ≤ 8 и худший ≤ 25 (${p95}, ${worst})`);
      if (slow === 1) say(long.length === 0 && gaps === 0, `без замедления: задач > 50 мс ${long.length}, кадров > 33 мс ${gaps}`);
      for (const l of [...new Set(tab.lines)].filter((x) => !x.includes("tanstack-router") && !x.includes("code-split"))) console.log(`  консоль: ${l}`);
      await tab.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      await tab.close();
    }
    writeFileSync(`${OUT}measure-motions.json`, JSON.stringify(rows, null, 1));
  }

  if (mode === "profile") {
    // where the time of the opening goes (the processor slowed by SLOW, 4 when not given): the sampling profiler over the first PROFILE_MS, the functions by their own time
    const tab = await openTab({ width: 832, height: 384, scale: 2, mobile: true });
    await tab.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.SLOW ?? 4) });
    await tab.goto(PAGE, 8000);
    await tab.send("Profiler.enable");
    await tab.send("Profiler.setSamplingInterval", { interval: 200 });
    await tab.send("Profiler.start");
    await tab.send("Page.navigate", { url: `${SITE}${PAGE}` });
    await pause(Number(process.env.PROFILE_MS ?? 5000));
    const { result } = await tab.send("Profiler.stop");
    const prof = result.profile;
    const byId = new Map(prof.nodes.map((nd) => [nd.id, nd]));
    const self = new Map();
    // the long frame: from the first sample after FROM ms to TO ms of the profile (all when not given)
    let t = 0;
    const from = Number(process.env.FROM ?? 0) * 1000;
    const to = Number(process.env.TO ?? 1e9) * 1000;
    prof.samples.forEach((id, i) => {
      t += prof.timeDeltas[i];
      if (t < from || t > to) return;
      const nd = byId.get(id);
      const f = nd.callFrame;
      const key = `${f.functionName || "(anon)"} ${f.url.replace(/^.*\/(src|node_modules)\//, "$1/").replace(/\?.*$/, "")}:${f.lineNumber + 1}`;
      self.set(key, (self.get(key) ?? 0) + (prof.timeDeltas[i + 1] ?? 0));
    });
    const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30);
    for (const [k, v] of top) console.log(`${(v / 1000).toFixed(1).padStart(8)} мс  ${k}`);
    console.log(`длинные задачи: ${await tab.evaluate(`JSON.stringify(window.__dh.long)`)}; кадры > 8 мс: ${await tab.evaluate(`JSON.stringify(window.__dh.frames.filter((f) => f[1] > 8).map((f) => [Math.round(f[0]), Math.round(f[1])]))`)}`);
    await tab.close();
  }

  if (mode === "flicker") {
    // the late coming of the dragon (its shaders made ahead, view.ts `prepare`): a shot every 100 ms from the opening of the page, the size of each, and the moment the dragon came
    mkdirSync(`${OUT}flicker/`, { recursive: true });
    const tab = await openTab({ width: 844, height: 390, scale: 2, mobile: true });
    await tab.goto(PAGE, 8000);
    await tab.send("Page.navigate", { url: `${SITE}${PAGE}` });
    const t0 = Date.now();
    const sizes = [];
    let came = null;
    for (let n = 0; n < 40; n++) {
      const s = await tab.send("Page.captureScreenshot", { format: "png" });
      if (!s.result?.data) {
        await pause(60);
        continue;
      }
      const data = Buffer.from(s.result.data, "base64");
      const at = Date.now() - t0;
      const here = await tab.evaluate(`!!window.__dragonHouse`).catch(() => false);
      if (here && came === null) came = at;
      writeFileSync(`${OUT}flicker/${String(n).padStart(2, "0")}.png`, data);
      sizes.push(`${at}:${Math.round(data.length / 1000)}k${here ? "*" : ""}`);
      await pause(60);
    }
    console.log(`снимки (мс:размер, * = дракон есть): ${sizes.join(" ")}`);
    console.log(`дракон пришёл через ~${came} мс`);
    await tab.close();
  }

  if (mode === "eval") {
    // EXPR evaluated in the page once the dragon lies (after one right answer and the next step when STEP=1): for looking into the numbers of the page
    // (SIZE=1280: the page at 1280x800, else at 844x390)
    const big = process.env.SIZE === "1280";
    const tab = await openTab({ width: big ? 1280 : 844, height: big ? 800 : 390, scale: big ? 1 : 2, mobile: !big, lang: process.env.LANG_UI ?? "en" });
    await tab.goto(PAGE, 2500);
    await waitLying(tab);
    if (process.env.STEP) {
      await answerRight(tab);
      await pause(2500);
      await pressNext(tab);
      await pause(2500);
    }
    if (process.env.FINALE) {
      const steps = JSON.parse(await tab.evaluate(READ_STEP)).of;
      for (let s = 0; s < steps; s++) {
        await answerRight(tab);
        await pause(250);
        await pressNext(tab);
        await pause(400);
      }
      await pause(2700);
      if (process.env.SHOT) await tab.shootPart(`${OUT}${process.env.SHOT}.png`, [60, 160, 200, 120], 2);
    }
    // the measure of points on the screen (project-points.js), for an expression that calls it more than once
    await tab.evaluate(`window.__projectSrc = ${JSON.stringify(readFileSync(new URL("./project-points.js", import.meta.url), "utf8"))}; "ok"`);
    console.log(await tab.evaluate(process.env.EXPR_FILE ? readFileSync(process.env.EXPR_FILE, "utf8") : process.env.EXPR));
    await tab.close();
  }

  if (mode === "motions") {
    // the gestures of subtasks 2 and 3 (window.__dragonHouse commands): each lazy and strong, a shot near the dragon at its touch and a little after, the block nudged out and back,
    // and the numbers of the dragon at the touch (how far it crept, the claw, the paw over the ground). ONLY=844,1280 the sizes; GESTURES=poke,bite,... the gestures; LANG_UI the language
    // DIR: the folder of shots/dragon-house/ the shots go to (motions when not given)
    const SUB = process.env.DIR ?? "motions";
    mkdirSync(`${OUT}${SUB}/`, { recursive: true });
    const house = HOUSE.replace("/", "-");
    const SIZES = [
      { tag: "1280", width: 1280, height: 800, scale: 1, mobile: false, part: [30, 300, 560, 300], zoom: 1.5 },
      { tag: "844", width: 844, height: 390, scale: 2, mobile: true, part: [10, 110, 330, 170], zoom: 2 },
    ]
      .filter((s) => !process.env.ONLY || process.env.ONLY.split(",").includes(s.tag))
      // PART=x,y,w,h and ZOOM: another part of the screen (near the head, the claw)
      .map((s) => (process.env.PART ? { ...s, part: process.env.PART.split(",").map(Number), zoom: Number(process.env.ZOOM ?? 4) } : s));
    const GESTURES =(process.env.GESTURES ?? "poke,bite,smoke,shift,claw,paw").split(",");
    const LANG = process.env.LANG_UI ?? "en";
    const READ = `JSON.stringify((() => { const h = window.__dragonHouse; const i = h.inspect(); const r = (x) => Math.round(x * 100) / 100; return { state: i.state, lean: r(i.lean), talon: r(i.talon), pawUp: r(i.pawUp), lids: i.lids, pitch: r(i.headPitch), touches: h.touches(), out: h.touch()?.out ?? null, loose: h.touch()?.loose ?? null }; })())`;
    const sheet = [];
    for (const size of SIZES) {
      const tab = await openTab({ ...size, lang: LANG, reduced: Boolean(process.env.REDUCED) });
      await tab.goto(PAGE, 2500);
      say((await waitLying(tab)) >= 0, `${size.tag}: дракон лёг`);
      // a part finished, so a block may be nudged: a right answer, its growth, the next step
      await answerRight(tab);
      await pause(2500);
      await pressNext(tab);
      await pause(2500);
      console.log(`  ${size.tag}: касание ${await tab.evaluate(`JSON.stringify({ rock: (() => null)(), touch: window.__dragonHouse.touch() && { loose: window.__dragonHouse.touch().loose, keys: window.__dragonHouse.touch().keys.length } })`)}`);
      for (const g of GESTURES) {
        for (const strength of ["lazy", "strong"]) {
          const hit = strength === "lazy" ? 725 : 520;
          const ok = await tab.evaluate(`window.__dragonHouse.${g}("${strength}")`);
          say(ok !== false && ok !== null, `${size.tag}: ${g} ${strength} начат (${ok})`);
          await pause(Math.max(0, hit - 120));
          const name = `${OUT}${SUB}/${house}-${g}-${strength}-${size.tag}${process.env.REDUCED ? "-reduced" : ""}${LANG === "en" ? "" : `-${LANG}`}`;
          await tab.shootPart(`${name}-a.png`, size.part, size.zoom);
          const at = JSON.parse(await tab.evaluate(READ));
          await pause(150);
          await tab.shootPart(`${name}-b.png`, size.part, size.zoom);
          const after = JSON.parse(await tab.evaluate(READ));
          console.log(`  ${size.tag} ${g} ${strength}: у касания ${JSON.stringify(at)}; после ${JSON.stringify(after)}`);
          sheet.push({ file: `${name}-a.png`, tag: `${g} ${strength} ${size.tag} a` }, { file: `${name}-b.png`, tag: `${g} ${strength} ${size.tag} b` });
          await pause(1200);
          if (g === "shift" && strength === "lazy") {
            await tab.shootPart(`${name}-out.png`, size.part, size.zoom);
            console.log(`    вышел: ${await tab.evaluate(READ)}`);
            await pause(4600);
            await tab.shootPart(`${name}-back.png`, size.part, size.zoom);
            console.log(`    сам задвинул через 3–4 с: ${await tab.evaluate(READ)}`);
            sheet.push({ file: `${name}-out.png`, tag: `shift lazy out ${size.tag}` }, { file: `${name}-back.png`, tag: `shift lazy back ${size.tag}` });
          }
          if (g === "shift" && strength === "strong") {
            await pause(4600);
            await tab.shootPart(`${name}-held.png`, size.part, size.zoom);
            console.log(`    висит после 4,6 с: ${await tab.evaluate(READ)}`);
            await answerRight(tab);
            await pause(800);
            await tab.shootPart(`${name}-right.png`, size.part, size.zoom);
            console.log(`    после верного ответа: ${await tab.evaluate(READ)}`);
            sheet.push({ file: `${name}-held.png`, tag: `shift strong held ${size.tag}` }, { file: `${name}-right.png`, tag: `shift strong after right ${size.tag}` });
            await pause(2500);
            await pressNext(tab);
            await pause(2500);
          }
          say((await dragonState(tab)) === "lie", `${size.tag}: после ${g} ${strength} лежит (${await dragonState(tab)})`);
        }
      }
      if (process.env.FULL) await tab.shoot(`${OUT}${SUB}/${house}-full-${size.tag}-${LANG}.png`);
      console.log(`  ${size.tag}: звуки страницы ${await tab.evaluate(`JSON.stringify(window.__pageSound?.soundCounts?.().called ?? null)`)}`);
      for (const l of [...new Set(tab.lines)].filter((x) => !x.includes("tanstack-router") && !x.includes("code-split"))) say(false, `консоль ${size.tag}: ${l}`);
      await tab.close();
    }
    // the sheet: all the shots of the run in one picture
    const cols = 4;
    const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1d1b2b;color:#fff;font:13px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},420px);gap:6px;padding:6px">${sheet.map((f) => `<figure style="margin:0"><img src="file://${f.file}" style="width:420px;display:block"><figcaption>${f.tag}</figcaption></figure>`).join("")}</div></body>`;
    writeFileSync(`${OUT}${SUB}/sheet-${house}.html`, html);
    const tab = await openTab({ width: 1720, height: 900, scale: 1, mobile: false });
    await tab.goto(`/__none`, 300);
    await tab.send("Page.navigate", { url: `file://${OUT}${SUB}/sheet-${house}.html` });
    await pause(1500);
    const high = Number(await tab.evaluate(`document.documentElement.scrollHeight`));
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1720, height: high, deviceScaleFactor: 1, mobile: false });
    await pause(400);
    await tab.shoot(`${OUT}${SUB}/sheet-${house}${process.env.REDUCED ? "-reduced" : ""}-${LANG}.png`);
    await tab.close();
  }

  if (mode === "chip" || mode === "measure-chip") {
    // the chips of subtask 4 (window.__dragonHouse chip, burn, repair; the page does not chip by itself yet): after STEPS right answers (4 when not given), a chip by the paw, a chip by
    // fire, a mend, and the block nudged out (4.9). chip: shots of the whole screen at the moments of each into shots/dragon-house/chip/ (ONLY=1280,844, LANG_UI, REDUCED); measure-chip:
    // the frames of each, the processor slowed 4 times and not, and the worst frame from the first flame on (the shaders of the lit lamp made ahead)
    // DIR: the folder of shots/dragon-house/ the shots go to (chip when not given)
    const SUBC = process.env.DIR ?? "chip";
    mkdirSync(`${OUT}${SUBC}/`, { recursive: true });
    const house = HOUSE.replace("/", "-");
    const LANG = process.env.LANG_UI ?? "en";
    // TAG: a word added to the names of the shots (the seed and the part, so shots of several runs stand side by side)
    const tail = `${process.env.REDUCED ? "-reduced" : ""}${LANG === "en" ? "" : `-${LANG}`}${process.env.TAG ? `-${process.env.TAG}` : ""}`;
    const MARKS = `JSON.stringify((() => { const h = window.__dragonHouse; const m = h.marks(); return { state: h.state(), off: m.off.length, charred: m.charred.length, mended: m.mended.length, target: m.target, parts: m.parts, touches: h.touches(), loose: h.touch()?.loose ?? null, out: h.touch()?.out ?? null }; })())`;
    const ready = async (tab) => {
      say((await waitLying(tab)) >= 0, `дракон лёг`);
      for (let s = 0; s < Number(process.env.STEPS ?? 4); s++) {
        await answerRight(tab);
        await pause(1800);
        await pressNext(tab);
        await pause(1200);
      }
      await pause(800);
    };
    if (mode === "chip") {
      const SIZES = [
        { tag: "1280", width: 1280, height: 800, scale: 1, mobile: false },
        { tag: "844", width: 844, height: 390, scale: 2, mobile: true },
      ].filter((s) => !process.env.ONLY || process.env.ONLY.split(",").includes(s.tag));
      // the part of the screen with the dragon and the house, in pixels of the page, and its zoom (CROP=0: the whole screen)
      const CROPS = { 1280: [20, 250, 620, 380], 844: [10, 110, 400, 220] };
      for (const size of SIZES) {
        const tab = await openTab({ ...size, lang: LANG, reduced: Boolean(process.env.REDUCED) });
        await tab.goto(PAGE, 2500);
        await ready(tab);
        const name = (what) => `${OUT}${SUBC}/${house}-${what}-${size.tag}${tail}.png`;
        // CROP=0: the whole screen; CROP=x,y,w,h and ZOOM: another part (near the head)
        const crop = process.env.CROP === "0" ? null : process.env.CROP ? process.env.CROP.split(",").map(Number) : CROPS[size.tag];
        const zoom = Number(process.env.ZOOM ?? (size.tag === "844" ? 2 : 1.5));
        const snap = (what) => (crop ? tab.shootPart(name(what), crop, zoom) : tab.shoot(name(what)));
        /** the shots of a command at their times from it (ms), each when its time comes (a shot takes a while: a late one is told) */
        const timed = async (cmd, plan, marksAt = []) => {
          const t0 = Date.now();
          console.log(`  ${size.tag} ${cmd} → ${await tab.evaluate(`window.__dragonHouse.${cmd}`)}`);
          for (const [ms, what] of plan) {
            await pause(Math.max(0, t0 + ms - Date.now()));
            const late = Date.now() - t0;
            await snap(what);
            if (marksAt.includes(what)) console.log(`    ${what} (${late} мс): ${await tab.evaluate(MARKS)}`);
            else console.log(`    ${what} в ${late} мс`);
          }
        };
        await tab.shoot(name("0-whole-before"));
        await snap("0-before");
        console.log(`  ${size.tag} до: ${await tab.evaluate(MARKS)}`);
        // by the paw: drawn back with the smoke, the push, the blocks crumbling, after
        await timed(`chip("paw")`, [[250, "1-paw-back"], [550, "2-paw-push"], [800, "3-paw-crumble"], [2100, "4-paw-after"]]);
        console.log(`  ${size.tag} после лапы: ${await tab.evaluate(MARKS)}`);
        // by fire: the flame, the blocks charred, crumbling, after
        await timed(`burn()`, [[500, "5-fire-flame"], [900, "6-fire-charred"], [1150, "6b-fire-charred-late"], [1450, "7-fire-crumble"], [2600, "8-fire-after"]], ["6-fire-charred", "6b-fire-charred-late"]);
        console.log(`  ${size.tag} после огня: ${await tab.evaluate(MARKS)}`);
        await tab.shoot(name("8-whole-chipped"));
        // the mend: the blocks grow back with no number
        await timed(`repair()`, [[300, "9-mend-look"], [800, "10-mend-grow"], [1200, "10b-mend-grow"], [2600, "11-mend-after"]]);
        console.log(`  ${size.tag} после починки: ${await tab.evaluate(MARKS)}`);
        // 4.9: the block nudged out of a finished part the camera sees
        console.log(`  ${size.tag} shift(strong) → ${await tab.evaluate(`window.__dragonHouse.shift("strong")`)}`);
        await pause(1500);
        await snap("12-shift-out");
        console.log(`  ${size.tag} выдвинут: ${await tab.evaluate(MARKS)}`);
        await answerRight(tab);
        await pause(900);
        await snap("13-shift-back");
        console.log(`  ${size.tag} после верного ответа: ${await tab.evaluate(MARKS)}`);
        console.log(`  ${size.tag}: звуки страницы ${await tab.evaluate(`JSON.stringify(window.__pageSound?.soundCounts?.().called ?? null)`)}`);
        say((await dragonState(tab)) === "lie", `${size.tag}: в конце лежит (${await dragonState(tab)})`);
        for (const l of [...new Set(tab.lines)].filter((x) => !x.includes("tanstack-router") && !x.includes("code-split"))) say(false, `консоль ${size.tag}: ${l}`);
        await tab.close();
      }
    } else {
      const rows = {};
      for (const slow of [4, 1]) {
        const tab = await openTab({ width: 832, height: 384, scale: 2, mobile: true });
        await tab.goto(PAGE, 8000);
        await tab.goto(PAGE, 1000);
        await ready(tab);
        await tab.send("Emulation.setCPUThrottlingRate", { rate: slow });
        await pause(1500);
        const all = [];
        for (const [cmd, ms] of [[`chip("paw")`, 2200], [`burn()`, 2600], [`repair()`, 2400]]) {
          const from = await tab.evaluate(`performance.now()`);
          // PROF=1: where the time of each command goes at ×4 (the sampling profiler, the functions by their own time)
          const prof = process.env.PROF && slow === 4;
          if (prof) {
            await tab.send("Profiler.enable");
            await tab.send("Profiler.setSamplingInterval", { interval: 200 });
            await tab.send("Profiler.start");
          }
          const ok = await tab.evaluate(`window.__dragonHouse.${cmd}`);
          const f = await frames(tab, ms);
          if (prof) {
            const { result } = await tab.send("Profiler.stop");
            const p = result.profile;
            const byId = new Map(p.nodes.map((nd) => [nd.id, nd]));
            const self = new Map();
            p.samples.forEach((id, i) => {
              const c = byId.get(id).callFrame;
              const key = `${c.functionName || "(anon)"} ${c.url.replace(/^.*\/(src|node_modules)\//, "$1/").replace(/\?.*$/, "")}:${c.lineNumber + 1}`;
              self.set(key, (self.get(key) ?? 0) + (p.timeDeltas[i + 1] ?? 0));
            });
            for (const [k, v] of [...self.entries()].filter(([k]) => !k.startsWith("(idle)") && !k.startsWith("(program)")).sort((a, b) => b[1] - a[1]).slice(0, 18)) console.log(`      ${(v / 1000).toFixed(1).padStart(7)} мс  ${k}`);
          }
          // the frames from the first flame on (0.3 s of the dragon's clock, slowed or not: from 0.2 s of the page's) for the burn
          const fire = cmd === "burn()" ? JSON.parse(await tab.evaluate(`JSON.stringify(window.__dh.frames.filter((x) => x[0] >= ${from} + 200 && x[0] <= ${from} + 900).map((x) => Math.round(x[1] * 10) / 10))`)) : [];
          all.push(f);
          rows[`x${slow} ${cmd}`] = { ...f, fire };
          console.log(`  ×${slow} ${cmd} (${ok}): кадров ${f.frames}, p95 ${f.p95} мс, худший ${f.worst} мс, промежутков > 33 мс ${f.gaps33}, длинных задач ${JSON.stringify(f.long)}${cmd === "burn()" ? `; кадры с начала огня: худший ${Math.max(0, ...fire)} мс` : ""}`);
          await pause(800);
        }
        const p95 = Math.max(...all.map((f) => f.p95));
        const worst = Math.max(...all.map((f) => f.worst));
        const long = all.flatMap((f) => f.long).filter((l) => l[1] > 50);
        const firstFire = Math.max(0, ...rows[`x${slow} burn()`].fire);
        console.log(`замедление ${slow}: наибольший p95 ${p95} мс, худший кадр ${worst} мс, первый огонь ${firstFire} мс, задач > 50 мс ${long.length} ${JSON.stringify(long)}`);
        console.log(`  __info: ${JSON.stringify(await info(tab))}`);
        if (slow === 4) {
          say(p95 <= 8 && worst <= 25, `замедление 4: p95 ≤ 8 и худший ≤ 25 (${p95}, ${worst})`);
          say(firstFire <= 50, `замедление 4: первый огонь ≤ 50 мс (${firstFire})`);
        }
        if (slow === 1) say(long.length === 0, `без замедления: задач > 50 мс ${long.length}`);
        for (const l of [...new Set(tab.lines)].filter((x) => !x.includes("tanstack-router") && !x.includes("code-split"))) console.log(`  консоль: ${l}`);
        await tab.send("Emulation.setCPUThrottlingRate", { rate: 1 });
        await tab.close();
      }
      writeFileSync(`${OUT}chip/measure-chip-${house}.json`, JSON.stringify(rows, null, 1));
    }
  }

  if (mode === "path" || mode === "path-measure") {
    // the whole way of a child through a house with the dragon (work A, subtask 6): in, a right answer, the slips on the second part up to a chip (the second on a simple example, the fourth
    // on a hard one) and one more chip, the mend ("repaired"), the next right answer that builds, a chip on the third part kept over a reload, the end of the house at night, "Start over",
    // and out by the way to the topic. path: a shot of the whole screen at each step (and near the house at the chips, to see what was chipped) with the dragon's numbers and the counts of
    // the sounds, into shots/dragon-house/path/ (ONLY=1280,844, LANG_UI, REDUCED, QUICK=1 only up to the mend, THINK=1 the long think waited for once); path-measure: the frames of the whole
    // way at 832x384, DPR 2, the processor slowed 4 times and not, with no shots
    // DIR: the folder under shots/dragon-house/ (path when not given), so the ways of several seeds keep their shots apart
    const SUBP = process.env.DIR ?? "path";
    mkdirSync(`${OUT}${SUBP}/`, { recursive: true });
    const house = HOUSE.replace("/", "-");
    const LANG = process.env.LANG_UI ?? "en";
    const words = JSON.parse(readFileSync(new URL(`../../src/locales/${LANG}/common.json`, import.meta.url), "utf8"));
    const tail = `${process.env.REDUCED ? "-reduced" : ""}${LANG === "en" ? "" : `-${LANG}`}`;
    const measuring = mode === "path-measure";
    const STATE = `JSON.stringify((() => { const h = window.__dragonHouse; if (!h) return { dragon: "none" }; const m = h.marks(); const t = h.touch(); return { state: h.state(), off: m.off.length, charred: m.charred.length, mended: m.mended.length, target: m.target, parts: m.parts, out: t?.out ?? null, step: document.querySelector('[data-slot="task"]')?.dataset.step ?? null }; })())`;
    const SOUNDS = `JSON.stringify(window.__pageSound?.soundCounts?.().called ?? null)`;
    // what the child is told (work A, run 5, Ф2): its words and whether it is seen whole in the panel as it stands (its top under the panel's top, its bottom over the panel's inner
    // bottom), and how far the panel is scrolled (0 but after a right answer, when "next" takes the focus and the panel brings it into view)
    const VERDICT = `JSON.stringify((() => { const p = document.querySelector('[data-slot="task"]'); const v = p?.querySelector('[data-slot="verdict"]'); if (!p || !v || !v.textContent) return null; const a = p.getBoundingClientRect(), b = v.getBoundingClientRect(); const inner = a.bottom - parseFloat(getComputedStyle(p).paddingBottom); return { words: v.textContent.slice(0, 60), top: Math.round(b.top), bottom: Math.round(b.bottom), inner: Math.round(inner), scroll: p.scrollTop, overflow: v.scrollHeight - v.clientHeight, whole: b.top >= a.top && b.bottom <= inner + 0.5 && v.scrollHeight <= v.clientHeight + 1 && b.height > 10 }; })())`;
    const HARD = `(async () => { const s = document.querySelector('[data-slot="task"]'); if (!s?.dataset.examples) return "?"; const [{ buildLesson, isHard }, { HOUSES }] = await Promise.all([import("/src/lessons/engine/index.ts"), import("/src/lessons/topics/index.ts")]); const l = buildLesson(HOUSES[${JSON.stringify(TOPIC)}].${WHICH}, Number(s.dataset.seed), s.dataset.examples.split("|")); const step = l.steps[Number(s.dataset.step) - 1]; return step ? (isHard(step) ? "сложный" : "простой") + " " + l.ids[step.taskIndex] : "?"; })()`;
    const panelText = (tab) => tab.evaluate(`document.querySelector('[data-slot="task"]')?.textContent ?? ""`);
    const miss = async (tab) => {
      const answers = await answersOf(tab.evaluate, ROUTE);
      const step = JSON.parse(await tab.evaluate(READ_STEP));
      const right = answers?.[step.at - 1];
      return tab.evaluate(`(() => { const b = [...document.querySelectorAll("[data-choice]")].find((el) => el.dataset.choice !== ${JSON.stringify(String(right))}); if (!b) return "none"; b.click(); return "ok"; })()`);
    };
    const pressText = (tab, text) => tab.evaluate(`(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.trim() === ${JSON.stringify(text)}); if (!b) return "none"; b.click(); return "ok"; })()`);
    const SIZES = measuring
      ? [{ tag: "832", width: 832, height: 384, scale: 2, mobile: true }]
      : [
          { tag: "1280", width: 1280, height: 800, scale: 1, mobile: false },
          { tag: "844", width: 844, height: 390, scale: 2, mobile: true },
        ].filter((s) => !process.env.ONLY || process.env.ONLY.split(",").includes(s.tag));
    // the part of the screen with the dragon and the house, in pixels of the page, and its zoom
    const CROPS = { 1280: [20, 250, 620, 380], 844: [10, 110, 400, 220] };
    const rows = {};
    for (const size of SIZES) {
      for (const slow of measuring ? [4, 1] : [1]) {
        const tab = await openTab({ ...size, lang: LANG, reduced: Boolean(process.env.REDUCED) });
        if (measuring) await tab.goto(PAGE, 8000);
        let n = 0;
        const log = [];
        const step = async (what, { near = false, expect } = {}) => {
          n++;
          const name = `${OUT}${SUBP}/${house}-${size.tag}${tail}-${String(n).padStart(2, "0")}-${what}`;
          if (!measuring) {
            await tab.shoot(`${name}.png`);
            if (near) await tab.shootPart(`${name}-near.png`, CROPS[size.tag], size.tag === "844" ? 2 : 1.5);
          }
          const st = JSON.parse(await tab.evaluate(STATE));
          const sounds = JSON.parse(await tab.evaluate(SOUNDS));
          const verdict = JSON.parse(await tab.evaluate(VERDICT));
          log.push({ n, what, ...st, sounds, verdict, at: Math.round(await tab.evaluate(`performance.now()`)) });
          console.log(`  ${size.tag}${tail} ${String(n).padStart(2, "0")} ${what}: ${JSON.stringify(st)} звуки ${JSON.stringify(sounds)}`);
          if (verdict) say(verdict.whole, `${size.tag}${tail} ${what}: реплика видна целиком без прокрутки ${JSON.stringify(verdict)}`);
          if (expect) say(expect(st), `${size.tag}${tail} ${what}: ожидание`);
          return st;
        };
        await tab.goto(PAGE, measuring ? 1000 : 2500);
        say((await waitLying(tab)) >= 0, `${size.tag}${tail}: дракон лёг`);
        if (measuring) await tab.send("Emulation.setCPUThrottlingRate", { rate: slow });
        let from = await tab.evaluate(`performance.now()`);
        /** the frames of the way since `from` (a reload begins a new page: what came before it is taken first) */
        const taken = { work: [], gaps: [], long: [], big: [] };
        const take = async () => {
          const got = JSON.parse(await tab.evaluate(`(() => { const p = window.__dh, f = p.frames.filter((x) => x[0] >= ${from}); return JSON.stringify({ work: f.map((x) => x[1]), gaps: f.slice(1).map((x, i) => x[0] - f[i][0]), long: p.long.filter((l) => l[0] >= ${from}), big: f.filter((x) => x[1] > 8).map((x) => [Math.round(x[0]), Math.round(x[1] * 10) / 10]) }); })()`));
          taken.work.push(...got.work);
          taken.gaps.push(...got.gaps);
          taken.long.push(...got.long);
          // (each take is the frames of one page: the first before the reload, then after it)
          taken.pages = (taken.pages ?? 0) + 1;
          taken.big.push(...got.big.map((b) => [...b, `стр.${taken.pages}`]));
        };
        await step("entry", { expect: (s) => s.state === "lie" && s.off === 0 });
        if (process.env.THINK) {
          // the long think: 60 s of the dragon's clock with no touch: one lazy gesture, then nothing more for the same example
          const t0 = await tab.evaluate(`JSON.stringify(window.__dragonHouse.touches())`);
          await pause(63000);
          const t1 = await tab.evaluate(`JSON.stringify(window.__dragonHouse.touches())`);
          console.log(`  раздумье: касания до ${t0}, через 63 с ${t1}`);
          await step("think-after-63s");
        }
        // a right answer: the part grows
        await answerRight(tab);
        await pause(1500);
        await step("right-grows");
        await pressNext(tab);
        await pause(1500);
        // the slips on the second part, up to its chip and one more chip
        const toChip = TOPIC === "multiplication" ? 2 : 4;
        await step("second-before", { near: true });
        for (let i = 1; i <= toChip + 1; i++) {
          const kind = await tab.evaluate(HARD);
          await miss(tab);
          const chip = i >= toChip;
          await pause(chip ? 700 : 600);
          const st = await step(`miss-${i}${chip ? (i === toChip ? "-chip-paw" : "-chip-fire") : "-shake"}`, { near: true });
          console.log(`    пример был ${kind}; панель: «${(await panelText(tab)).slice(0, 140)}»`);
          if (chip) {
            await pause(1500);
            await step(`miss-${i}-after`, { near: true, expect: (s) => s.off > 0 && s.state === "lie" });
          } else {
            await pause(1300);
            say(st.off === 0, `${size.tag}${tail}: ошибка ${i} без потерь`);
          }
        }
        // the mend: the first right answer only mends ("repaired"), the part is not built
        await answerRight(tab);
        await pause(500);
        const mendText = await panelText(tab);
        await step("right-mends", { near: true });
        say(mendText.includes(words.task.feedback.repaired), `${size.tag}${tail}: реплика repaired («${words.task.feedback.repaired}»)`);
        await pause(1800);
        await step("mended", { near: true, expect: (s) => s.off === 0 && s.step === "2" });
        if (process.env.QUICK && measuring) await take();
        if (!process.env.QUICK) {
          // the next right answer builds the part
          await answerRight(tab);
          await pause(1500);
          await step("right-builds", { expect: (s) => s.off === 0 });
          await pressNext(tab);
          await pause(1500);
          // a chip on the third part, kept over a reload (the house before it, near, to see what goes)
          await step("third-before", { near: true });
          for (let i = 1; i <= toChip; i++) {
            await miss(tab);
            await pause(i === toChip ? 2300 : 1500);
          }
          const before = await step("third-chipped", { near: true });
          if (measuring) await take();
          await tab.keepRuns();
          await tab.goto(PAGE, 2500);
          await waitLying(tab);
          await pause(800);
          // (the opening of the page again is not measured here: the measure of the opening is `measure`)
          if (measuring) from = await tab.evaluate(`performance.now()`);
          await step("reloaded", { near: true, expect: (s) => s.off === before.off && s.off > 0 });
          // mended and built, then the rest of the house to its end at night
          await answerRight(tab);
          await pause(2200);
          await answerRight(tab);
          await pause(1200);
          await pressNext(tab);
          await pause(800);
          const steps = JSON.parse(await tab.evaluate(READ_STEP)).of;
          // PROF=1 (path-measure, ×4): where the time of the answers and the steps to the end goes (the sampling profiler, the functions by their own time)
          const prof = measuring && process.env.PROF && slow === 4;
          if (prof) {
            await tab.send("Profiler.enable");
            await tab.send("Profiler.setSamplingInterval", { interval: 200 });
            await tab.send("Profiler.start");
          }
          for (let s = 0; s < steps && !JSON.parse(await tab.evaluate(READ_STEP)).done; s++) {
            await answerRight(tab);
            await pause(900);
            await pressNext(tab);
            await pause(700);
          }
          if (prof) {
            const { result } = await tab.send("Profiler.stop");
            const p = result.profile;
            const byId = new Map(p.nodes.map((nd) => [nd.id, nd]));
            const self = new Map();
            p.samples.forEach((id, i) => {
              const c = byId.get(id).callFrame;
              const key = `${c.functionName || "(anon)"} ${c.url.replace(/^.*\/(src|node_modules)\//, "$1/").replace(/\?.*$/, "")}:${c.lineNumber + 1}`;
              self.set(key, (self.get(key) ?? 0) + (p.timeDeltas[i + 1] ?? 0));
            });
            for (const [k, v] of [...self.entries()].filter(([k]) => !k.startsWith("(idle)") && !k.startsWith("(program)")).sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log(`      ${(v / 1000).toFixed(1).padStart(7)} мс  ${k}`);
          }
          await pause(2500);
          await step("end-night", { near: true, expect: (s) => s.state === "lie" && s.off === 0 });
          // "Start over": the first step, nothing off, no block out
          say((await pressText(tab, words.task.restart)) === "ok", `${size.tag}${tail}: «${words.task.restart}» нажата`);
          await pause(2000);
          await step("restart", { expect: (s) => s.step === "1" && s.off === 0 && s.out === null });
          // out, by the way to the topic: the dragon goes with the page
          if (measuring) await take();
          say((await pressText(tab, words.nav.topic)) === "ok", `${size.tag}${tail}: «${words.nav.topic}» нажата`);
          await pause(2000);
          await step("exit", { expect: (s) => s.dragon === "none" });
        }
        if (measuring) {
          // (the page of the topic after the way out is not of the way: the frames are taken before it)
          const work = [...taken.work].sort((a, b) => a - b);
          const q = (v, k) => (v.length ? v[Math.min(v.length - 1, Math.floor(v.length * k))] : 0);
          const r = (x) => Math.round(x * 100) / 100;
          const f = { frames: work.length, p50: r(q(work, 0.5)), p95: r(q(work, 0.95)), worst: r(work.at(-1) ?? 0), over8: work.filter((w) => w > 8).length, gaps33: taken.gaps.filter((g) => g > 33.4).length, long: taken.long };
          rows[`x${slow}`] = f;
          console.log(`замедление ${slow} (весь путь, без открытия страницы после перезагрузки): кадров ${f.frames}, p50 ${f.p50}, p95 ${f.p95} мс, худший ${f.worst} мс, кадров > 8 мс ${f.over8}, промежутков > 33 мс ${f.gaps33}, длинных задач ${JSON.stringify(f.long)}`);
          // (when each frame over 8 ms came, on the clock of the page, and its work: to tell which step of the way it was)
          console.log(`  кадры > 8 мс [время, мс]: ${JSON.stringify(taken.big)}; шаги [что, время]: ${JSON.stringify(log.map((l) => [l.what, l.at]))}`);
          if (slow === 4) say(f.p95 <= 8 && f.worst <= 25, `замедление 4: p95 ≤ 8 и худший ≤ 25 (${f.p95}, ${f.worst})`);
          if (slow === 1) say(f.long.filter((l) => l[1] > 50).length === 0, `без замедления: задач > 50 мс нет (${JSON.stringify(f.long)})`);
          await tab.send("Emulation.setCPUThrottlingRate", { rate: 1 });
        }
        writeFileSync(`${OUT}${SUBP}/${house}-${size.tag}${tail}${measuring ? `-measure-x${slow}` : ""}.json`, JSON.stringify(log, null, 1));
        for (const l of [...new Set(tab.lines)].filter((x) => !x.includes("tanstack-router") && !x.includes("code-split"))) say(false, `консоль ${size.tag}: ${l}`);
        await tab.close();
      }
    }
    if (measuring) writeFileSync(`${OUT}path/measure-${house}.json`, JSON.stringify(rows, null, 1));
  }

  if (mode === "ruin") {
    // the ruin down to the foot (run 9, 26.12.2026: «дом до основания может быть разрушен неправильными ответами!!»): on the second part, slips one after another, shots after 2, 5, 10
    // and 20 of them and once the house is down to its foot (the engine's count stops growing); a right answer mends it all; three slips more chip again; the right answer then mends and
    // builds; on the third part a chip, the mend, a chip again kept over a reload (the same holes), and the right answer that builds.
    // NIGHT=1: the way to the end of the house instead, and there the dragon's chips by its hook of development down to the foot (the night of the lesson comes only at the end, with
    // nothing off), for the look of a ruin at night; then "Start over" (on the panel of the end only) leaves nothing off. QUICK=1: only up to the shot after 5 slips (for the languages). ONLY=1280,844, LANG_UI, SEED (8 here when not given).
    // out: shots/dragon-house/ruin/
    const SUBR = process.env.DIR ?? "ruin";
    mkdirSync(`${OUT}${SUBR}/`, { recursive: true });
    const house = HOUSE.replace("/", "-");
    const seed = Number(process.env.SEED ?? 8);
    const page = `/topics/${TOPIC}/house/${WHICH}?seed=${seed}`;
    const LANG = process.env.LANG_UI ?? "en";
    const words = JSON.parse(readFileSync(new URL(`../../src/locales/${LANG}/common.json`, import.meta.url), "utf8"));
    const STATE = `JSON.stringify((() => { const h = window.__dragonHouse; if (!h) return { dragon: "none" }; const m = h.marks(); return { state: h.state(), off: m.off.length, keys: m.off, charred: m.charred.length, mended: m.mended.length, target: m.target, step: document.querySelector('[data-slot="task"]')?.dataset.step ?? null }; })())`;
    const VERDICT = `JSON.stringify((() => { const p = document.querySelector('[data-slot="task"]'); const v = p?.querySelector('[data-slot="verdict"]'); if (!p || !v || !v.textContent) return null; const a = p.getBoundingClientRect(), b = v.getBoundingClientRect(); const inner = a.bottom - parseFloat(getComputedStyle(p).paddingBottom); return { words: v.textContent.slice(0, 80), whole: b.top >= a.top && b.bottom <= inner + 0.5 && v.scrollHeight <= v.clientHeight + 1 && b.height > 10 }; })())`;
    const miss = async (tab) => {
      const answers = await answersOf(tab.evaluate, ROUTE);
      const step = JSON.parse(await tab.evaluate(READ_STEP));
      const right = answers?.[step.at - 1];
      return tab.evaluate(`(() => { const b = [...document.querySelectorAll("[data-choice]")].find((el) => el.dataset.choice !== ${JSON.stringify(String(right))}); if (!b) return "none"; b.click(); return "ok"; })()`);
    };
    const pressText = (tab, text) => tab.evaluate(`(() => { const b = [...document.querySelectorAll("button, a")].find((x) => x.textContent.trim() === ${JSON.stringify(text)}); if (!b) return "none"; b.click(); return "ok"; })()`);
    const stateOf = async (tab) => JSON.parse(await tab.evaluate(STATE));
    /** waits till the blocks off are the page's count (the chips going on have fallen) and the dragon lies */
    const settle = async (tab, most = 40000) => {
      const t0 = Date.now();
      let st = await stateOf(tab);
      while (Date.now() - t0 < most && !(st.off === st.target && st.state === "lie" && st.charred === 0)) {
        await pause(300);
        st = await stateOf(tab);
      }
      await pause(400);
      return stateOf(tab);
    };
    const SIZES = [
      { tag: "1280", width: 1280, height: 800, scale: 1, mobile: false },
      { tag: "844", width: 844, height: 390, scale: 2, mobile: true },
    ].filter((s) => !process.env.ONLY || process.env.ONLY.split(",").includes(s.tag));
    const CROPS = { 1280: [20, 250, 620, 380], 844: [10, 110, 400, 220] };
    for (const size of SIZES) {
      const tail = `${LANG === "en" ? "" : `-${LANG}`}${process.env.NIGHT ? "-night" : ""}`;
      const tab = await openTab({ ...size, lang: LANG });
      let n = 0;
      const shot = async (what, expect) => {
        n++;
        const name = `${OUT}${SUBR}/${house}-s${seed}-${size.tag}${tail}-${String(n).padStart(2, "0")}-${what}`;
        await tab.shoot(`${name}.png`);
        await tab.shootPart(`${name}-near.png`, CROPS[size.tag], size.tag === "844" ? 2 : 1.5);
        const st = await stateOf(tab);
        const verdict = JSON.parse(await tab.evaluate(VERDICT));
        console.log(`  ${size.tag}${tail} ${String(n).padStart(2, "0")} ${what}: снято ${st.off}, счёт ${st.target}, шаг ${st.step}, состояние ${st.state}; реплика ${JSON.stringify(verdict)}`);
        if (verdict) say(verdict.whole, `${size.tag}${tail} ${what}: реплика видна целиком`);
        if (expect) say(expect(st), `${size.tag}${tail} ${what}: ожидание`);
        return st;
      };
      await tab.goto(page, 2500);
      say((await waitLying(tab)) >= 0, `${size.tag}${tail}: дракон лёг`);
      if (process.env.NIGHT) {
        const steps = JSON.parse(await tab.evaluate(READ_STEP)).of;
        for (let s = 0; s < steps; s++) {
          await answerRight(tab);
          await pause(400);
          await pressNext(tab);
          await pause(500);
        }
        await pause(3000);
        await shot("night-whole", (s) => s.off === 0);
        let piece = 1;
        for (let k = 0; k < 400 && piece > 0; k++) {
          piece = await tab.evaluate(`window.__dragonHouse.chip()`);
          await pause(60);
        }
        await settle(tab, 120000);
        await shot("night-ruined", (s) => s.off > 0 && s.off === s.target);
        // "Start over" (on the panel of the end only): the first step, nothing off
        say((await pressText(tab, words.task.restart)) === "ok", `${size.tag}: «${words.task.restart}» нажата`);
        await pause(2500);
        await shot("restart", (s) => s.step === "1" && s.off === 0 && s.target === 0);
        await tab.close();
        continue;
      }
      await answerRight(tab);
      await pause(1500);
      await pressNext(tab);
      await pause(1500);
      await shot("part2-whole", (s) => s.off === 0 && s.step === "2");
      const marks = new Set([2, 5, 10, 20]);
      let was = 0;
      let still = 0;
      let misses = 0;
      while (still < 3 && misses < 200) {
        await miss(tab);
        misses++;
        await pause(250);
        const st = await stateOf(tab);
        still = misses > 4 && st.target === was ? still + 1 : 0;
        was = st.target;
        if (marks.has(misses)) {
          await settle(tab);
          await shot(`miss-${misses}`, (s) => s.off === s.target && (misses < 4 || s.off > 0));
          if (process.env.QUICK && misses === 5) break;
        }
      }
      if (process.env.QUICK) {
        for (const l of [...new Set(tab.lines)].filter((x) => !x.includes("tanstack-router") && !x.includes("code-split"))) say(false, `консоль ${size.tag}: ${l}`);
        await tab.close();
        continue;
      }
      const ruined = await settle(tab, 120000);
      console.log(`  ${size.tag}: ошибок ${misses}, снято ${ruined.off} (счёт ${ruined.target})`);
      await shot("ruined", (s) => s.off === s.target && s.off > 20);
      // one right answer mends all of it
      await answerRight(tab);
      await pause(800);
      say((await tab.evaluate(`document.querySelector('[data-slot="task"]')?.textContent ?? ""`)).includes(words.task.feedback.repaired), `${size.tag}: реплика repaired`);
      await pause(2500);
      await shot("mended", (s) => s.off === 0 && s.step === "2");
      // three slips more: holes again
      for (let i = 0; i < 3; i++) {
        await miss(tab);
        await pause(300);
      }
      await settle(tab);
      await shot("again-3-misses", (s) => s.off > 0);
      // the right answer now mends and builds
      await answerRight(tab);
      await pause(2500);
      await shot("again-mended-built", (s) => s.off === 0);
      await pressNext(tab);
      await pause(1500);
      // the third part: a chip, the mend, a chip again, kept over a reload
      const toChip = TOPIC === "multiplication" ? 2 : 4;
      for (let i = 0; i < toChip; i++) {
        await miss(tab);
        await pause(300);
      }
      await settle(tab);
      await shot("part3-chip", (s) => s.off > 0 && s.step === "3");
      await answerRight(tab);
      await pause(2500);
      await shot("part3-mended", (s) => s.off === 0 && s.step === "3");
      await miss(tab);
      await pause(300);
      const before = await settle(tab);
      await shot("part3-chip-again", (s) => s.off > 0);
      await tab.keepRuns();
      await tab.goto(page, 2500);
      await waitLying(tab);
      await pause(1000);
      const after = await shot("part3-reloaded", (s) => s.off === before.off);
      say([...after.keys].sort().join() === [...before.keys].sort().join(), `${size.tag}: после перезагрузки те же дыры (${before.off} блоков)`);
      await answerRight(tab);
      await pause(2500);
      await shot("part3-built", (s) => s.off === 0);
      // ("Start over" is on the panel of the end only: NIGHT=1 goes there, ruins the house by the hook and presses it)
      for (const l of [...new Set(tab.lines)].filter((x) => !x.includes("tanstack-router") && !x.includes("code-split"))) say(false, `консоль ${size.tag}: ${l}`);
      await tab.close();
    }
  }

  if (mode === "shots") {
    const SIZES = [
      { tag: "1280", width: 1280, height: 800, scale: 1, mobile: false, part: [100, 330, 360, 220], zoom: 2 },
      { tag: "844", width: 844, height: 390, scale: 2, mobile: true, part: [60, 160, 200, 120], zoom: 2 },
    ];
    const only = process.env.ONLY ? process.env.ONLY.split(",") : null;
    const want = (name) => !only || only.includes(name);
    for (const size of SIZES) {
      if (want("day")) {
        const tab = await openTab(size);
        await tab.goto(PAGE, 2500);
        await tab.shoot(`${OUT}arrive-${size.tag}.png`);
        say((await waitLying(tab)) >= 0, `${size.tag}: дракон лёг`);
        await pause(1500);
        await tab.shoot(`${OUT}day-${size.tag}.png`);
        await tab.shootPart(`${OUT}day-near-${size.tag}.png`, size.part, size.zoom);
        await answerRight(tab);
        await pause(700);
        await tab.shoot(`${OUT}grow-${size.tag}.png`);
        await tab.shootPart(`${OUT}grow-near-${size.tag}.png`, size.part, size.zoom);
        await pressNext(tab);
        await pause(1500);
        await tab.shoot(`${OUT}step2-${size.tag}.png`);
        for (const l of [...new Set(tab.lines)].filter((x) => !x.includes("tanstack-router") && !x.includes("code-split"))) say(false, `консоль ${size.tag}: ${l}`);
        await tab.close();
      }
      if (want("night")) {
        const tab = await openTab(size);
        await tab.goto(PAGE, 2500);
        await waitLying(tab);
        const steps = JSON.parse(await tab.evaluate(READ_STEP)).of;
        for (let s = 0; s < steps; s++) {
          await answerRight(tab);
          await pause(250);
          await pressNext(tab);
          await pause(400);
        }
        await pause(1200);
        await tab.shoot(`${OUT}night-${size.tag}.png`);
        await tab.shootPart(`${OUT}night-near-${size.tag}.png`, size.part, size.zoom);
        await pause(1500);
        await tab.shoot(`${OUT}night-late-${size.tag}.png`);
        say((await dragonState(tab)) === "lie", `${size.tag}: в финале дракон лежит (${await dragonState(tab)})`);
        // the house that was built: the page opened again shows the way to it
        await tab.goto(PAGE, 3000);
        const skip = await tab.evaluate(`(() => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "To the built house"); if (!b) return "none"; b.click(); return b.textContent; })()`);
        await pause(3000);
        await tab.shoot(`${OUT}built-day-${size.tag}.png`);
        const night = await tab.evaluate(`(() => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Night"); if (!b) return "none"; b.click(); return b.textContent; })()`);
        await pause(2500);
        await tab.shoot(`${OUT}built-night-${size.tag}.png`);
        console.log(`  ${size.tag}: построенный дом («${skip}», «${night}»)`);
        for (const l of [...new Set(tab.lines)].filter((x) => !x.includes("tanstack-router") && !x.includes("code-split"))) say(false, `консоль ${size.tag}: ${l}`);
        await tab.close();
      }
      if (want("reduced")) {
        const tab = await openTab({ ...size, reduced: true });
        await tab.goto(PAGE, 2500);
        const st = await dragonState(tab);
        say(st === "lie", `${size.tag}: меньше движения, дракон сразу лежит (${st} через 2,5 с)`);
        await tab.shoot(`${OUT}reduced-${size.tag}.png`);
        await answerRight(tab);
        await pause(600);
        await tab.shoot(`${OUT}reduced-grow-${size.tag}.png`);
        await tab.close();
      }
    }
    if (want("langs")) {
      for (const lang of ["en", "ru", "fr", "ko"]) {
        const tab = await openTab({ ...SIZES[1], lang });
        await tab.goto(PAGE, 2500);
        await waitLying(tab);
        await pause(1000);
        await tab.shoot(`${OUT}lang-${lang}-844.png`);
        await tab.close();
      }
    }
  }
} catch (err) {
  red++;
  console.error(String(err?.stack ?? err));
} finally {
  await browser.stop();
}
process.exit(red ? 1 : 0);
