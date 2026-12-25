// the snow field of the sandbox (.local/tasks/snowfield.md), looked at in the browser: its things in the scene ("probe"), strips of frames of a step as it plays ("strip"), the counts of
// the sound engine for each step ("sound"), and the time of the frames and of the long tasks at a change of step ("speed"). one headless shell on CDP_PORT (9480), the dev server or a
// preview on SITE (http://localhost:1273). out: shots/snowfield/
//   CDP_PORT=9480 node scripts/browser/snowfield.mjs probe|strip|sound|speed
//   EX=24:2 SIZE=844 NIGHT=1 UI_LANG=en STEP=2 MS=66 FOR=5000 node scripts/browser/snowfield.mjs strip     a strip of step STEP (1 is the first) of example EX
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { startScript } from "./walk.mjs";

const PORT = Number(process.env.CDP_PORT) || 9480;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(1500000, "snowfield");
const MODE = process.argv[2] ?? "probe";
const OUT = new URL("../../shots/snowfield/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const EX = process.env.EX ?? "24:2";
const WIDE = Number(process.env.SIZE ?? 844);
const SIZE = WIDE === 1280 ? { width: 1280, height: 800, mobile: false } : { width: 844, height: 390, mobile: true };
const NIGHT = process.env.NIGHT === "1";
const LANG = process.env.UI_LANG ?? "en";
const NAMES = ["Snow field", "Снежное поле", "Champ de neige", "눈밭"];

const typeInto = (text) =>
  `(() => { const field =[...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')].find((el) => el.offsetParent !== null); if (!field) return "no field"; field.focus(); field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); for (const key of ${JSON.stringify(text)}) field.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); return field.innerText; })()`;
const enter = `(() => { const field = [...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')].find((el) => el.offsetParent !== null); field?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); return field ? "ok" : "no field"; })()`;
const clickCard = `(() => { const names = ${JSON.stringify(NAMES)}; const card = [...document.querySelectorAll('[data-part="choice"][data-kind="card"]')].find((b) => names.some((n) => b.innerText.includes(n))); if (!card) return "no card"; card.click(); return "ok"; })()`;
const clickNext = `(() => { const b = [...document.querySelectorAll('[data-part="step-button"][data-kind="next"]')].find((e) => e.offsetParent !== null); if (!b) return "none"; b.click(); return "ok"; })()`;
const stepNow = `(() => { const s = document.querySelector('[data-slot="sandbox"][data-part="steps"]'); return s ? JSON.stringify([+s.dataset.step, +s.dataset.count]) : "[0,0]"; })()`;
const hideOver = `(() => { const s = document.createElement("style"); s.id = "snow-hide"; s.textContent = '[data-part="toast"], [data-slot="camera-tools"], [data-slot="game-menu"] { visibility: hidden !important; }'; document.head.append(s); return "ok"; })()`;

/** a page with the snow field of an example shown, on its first step */
async function open({ reduced = false } = {}) {
  const tab = await openTab(SIZE.width, SIZE.height, { mobile: SIZE.mobile, reduced });
  await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript(LANG) });
  await tab.goto(NIGHT ? "/sandbox?night=1" : "/sandbox", 4000);
  await tab.evaluate(typeInto(EX));
  await tab.evaluate(enter);
  await pause(400);
  const got = await tab.evaluate(clickCard);
  if (got !== "ok") throw new Error(`${EX}: ${got}`);
  await pause(300);
  return tab;
}

/** what the scene holds now: each pool of shapes by its name, how many it draws, and the boxes of its first few */
const probe = `(() => { const scene = document.querySelector("canvas").__scene(); const shapes = scene.getObjectByName("example-shapes"); const out = [];
  shapes?.traverse((o) => { if (!o.isInstancedMesh && !o.isMesh) return; const m = o.material; out.push({ name: o.name, count: o.count ?? 1, visible: o.visible, opacity: m?.opacity, transparent: m?.transparent, colour: m?.color?.getHexString?.(), vertexColors: m?.vertexColors, verts: o.geometry?.attributes?.position?.count,
    first: o.isInstancedMesh && o.count > 0 ? (() => { const a = o.instanceMatrix.array; return [a[0], a[5], a[10], a[12], a[13], a[14]].map((v) => Math.round(v * 100) / 100); })() : null,
    tint: o.instanceColor ? Array.from(o.instanceColor.array.slice(0, 3)).map((v) => Math.round(v * 100) / 100) : null }); });
  const extra = ["example-sky", "example-glints", "example-moon", "example-tally"].map((n) => { const o = scene.getObjectByName(n); return o ? { name: n, count: o.count, visible: o.visible, text: o.userData?.text } : { name: n, missing: true }; });
  const words = scene.getObjectByName("example-words")?.children.map((s) => [s.userData.text, ...s.position.toArray().map((v) => Math.round(v * 100) / 100)]) ?? [];
  return JSON.stringify({ out, extra, words }); })()`;

const own = await launchBrowser({ port: PORT });
try {
  if (MODE === "probe") {
    const tab = await open({ reduced: process.env.REDUCED === "1" });
    for (let k = 0; k < 8; k++) {
      await pause(Number(process.env.WAIT ?? 6000));
      const [n, m] = JSON.parse(await tab.evaluate(stepNow));
      console.log(`step ${n}/${m}`, await tab.evaluate(probe));
      await tab.shoot(`${OUT}probe-${String(n).padStart(2, "0")}.png`);
      if (n >= m) break;
      await tab.evaluate(clickNext);
    }
    for (const l of new Set(tab.lines)) console.log("console", l);
    await tab.close();
  }
  if (MODE === "strip") {
    // a strip of frames of one step: the steps before it are gone through and let settle, then the step is pressed and the picture taken every MS milliseconds for FOR milliseconds
    const step = Number(process.env.STEP ?? 2);
    const every = Number(process.env.MS ?? 66);
    const span = Number(process.env.FOR ?? 5000);
    const tag = process.env.TAG ?? `${EX.replace(":", "-")}-${WIDE}-${NIGHT ? "night" : "day"}-${LANG}-step${step}`;
    const tab = await open();
    await tab.evaluate(hideOver);
    // the part of the picture where the field is (CROP="top,bottom" as shares of its height; the whole picture by default)
    const [top, bottom] = (process.env.CROP ?? "0,1").split(",").map(Number);
    // CROPX="left,right" as shares of its width, to look closely at one corner
    const [leftShare, rightShare] = (process.env.CROPX ?? "0,1").split(",").map(Number);
    const clip = JSON.parse(await tab.evaluate(`(() => { const r = document.querySelector('[data-slot="stage-world"] canvas').getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width * ${leftShare}, y: r.top + r.height * ${top}, width: r.width * ${rightShare - leftShare}, height: r.height * ${bottom - top}, scale: ${Number(process.env.SCALE ?? (WIDE === 1280 ? 0.6 : 1))} }); })()`));
    if (step === 1) {
      // the first step plays as the example is shown: shown again from its start
      await tab.evaluate(`(() => { const b = [...document.querySelectorAll('[data-part="step-button"][data-kind="again"], [data-part="step-button"][data-kind="start"]')].find((e) => e.offsetParent !== null); b?.click(); return b ? "ok" : "none"; })()`);
    } else {
      for (let k = 1; k < step; k++) {
        await pause(k === 1 ? 2500 : 9000);
        if (k < step - 1) await tab.evaluate(clickNext);
      }
      await tab.evaluate(clickNext);
    }
    const t0 = Date.now();
    const frames = [];
    while (Date.now() - t0 < span) {
      const at = Date.now() - t0;
      const data = (await tab.send("Page.captureScreenshot", { format: "jpeg", quality: 70, clip })).result?.data;
      if (data) {
        const file = `strip-${tag}-${String(frames.length).padStart(3, "0")}.jpg`;
        writeFileSync(`${OUT}${file}`, Buffer.from(data, "base64"));
        frames.push({ file, at });
      }
      const wait = every - ((Date.now() - t0) % every);
      await pause(Math.max(1, wait));
    }
    const line = await tab.evaluate(`document.querySelector('[data-part="step-line"]')?.innerText ?? ""`);
    writeFileSync(`${OUT}strip-${tag}.json`, JSON.stringify({ tag, ex: EX, step, size: WIDE, night: NIGHT, lang: LANG, line, frames }, null, 1));
    console.log(tag, frames.length, "frames", line);
    for (const l of new Set(tab.lines)) console.log("console", l);
    // the strip as one picture: every frame (or every EVERY-th) with its time, six across
    const pick = Number(process.env.EVERY ?? 1);
    const shown = frames.filter((_, i) => i % pick === 0);
    const cols = Number(process.env.COLS ?? 6);
    const thumb = Math.floor(1500 / cols) - 8;
    const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1d1b2b;color:#fff;font:14px sans-serif"><div style="padding:6px">${tag}: ${line.replace(/</g, "&lt;")}</div><div style="display:grid;grid-template-columns:repeat(${cols},${thumb}px);gap:6px;padding:6px">${shown.map((f) => `<figure style="margin:0"><img src="${f.file}" style="width:${thumb}px;display:block"><figcaption>${f.at} ms</figcaption></figure>`).join("")}</div></body>`;
    writeFileSync(`${OUT}strip-${tag}.html`, html);
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: 800, deviceScaleFactor: 1, mobile: false });
    await tab.goto(`file://${OUT}strip-${tag}.html`, 1200);
    const high = Number(await tab.evaluate(`document.documentElement.scrollHeight`));
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1500, height: high, deviceScaleFactor: 1, mobile: false });
    await pause(300);
    const data = (await tab.send("Page.captureScreenshot", { format: "png" })).result?.data;
    if (data) writeFileSync(`${OUT}strip-${tag}.png`, Buffer.from(data, "base64"));
    await tab.close();
  }
  if (MODE === "sound") {
    // the counts of the sound engine after each step, as the page plays it (the engine is woken by a press first)
    const tab = await open();
    await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x: 5, y: 5, button: "left", clickCount: 1 });
    await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: 5, y: 5, button: "left", clickCount: 1 });
    let before = {};
    for (let k = 0; k < 8; k++) {
      await pause(9000);
      const counts = JSON.parse(await tab.evaluate(`JSON.stringify(window.__pageSound?.soundCounts?.() ?? null)`));
      const [n, m] = JSON.parse(await tab.evaluate(stepNow));
      const played = counts?.called ?? counts?.played ?? counts ?? {};
      const diff = Object.fromEntries(Object.entries(played).filter(([key, v]) => typeof v === "number" && key.startsWith("snow") && v !== (before[key] ?? 0)).map(([key, v]) => [key, v - (before[key] ?? 0)]));
      console.log(`step ${n}/${m}`, JSON.stringify(diff), JSON.stringify(counts?.skipped ?? counts?.held ?? ""));
      before = { ...played };
      if (n >= m) break;
      await tab.evaluate(clickNext);
    }
    await tab.close();
  }
  if (MODE === "speed") {
    // at each step: the longest task in the 1.5 s after the press, and the frames of the next 3 s (their time apart)
    const tab = await open();
    await tab.evaluate(`(() => { window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(e.duration); }).observe({ type: "longtask", buffered: false }); return "ok"; })()`);
    for (let k = 0; k < 8; k++) {
      await pause(k === 0 ? 3000 : 8000);
      const [n, m] = JSON.parse(await tab.evaluate(stepNow));
      if (n >= m) break;
      await tab.evaluate(`(() => { window.__long = []; window.__frames = []; let last = performance.now(); const tick = (t) => { window.__frames.push(t - last); last = t; if (window.__frames.length < 400) requestAnimationFrame(tick); }; requestAnimationFrame(tick); return "ok"; })()`);
      await tab.evaluate(clickNext);
      await pause(3000);
      const r = JSON.parse(await tab.evaluate(`JSON.stringify({ long: window.__long, frames: window.__frames.slice(2) })`));
      const sorted = [...r.frames].sort((a, b) => a - b);
      const p = (q) => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0);
      console.log(`to step ${n + 1}: long tasks ${JSON.stringify(r.long.map(Math.round))}; frames ${r.frames.length}, median ${p(0.5)} ms, 95% ${p(0.95)} ms, worst ${Math.round(sorted.at(-1) ?? 0)} ms`);
    }
    await tab.close();
  }
} finally {
  await own?.stop?.();
}
process.exit(0);
