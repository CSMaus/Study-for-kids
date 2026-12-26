// the numbers on the blocks of the sandbox (world/example/digits.ts), shot for a look by eye and measured: for each job a shot of the page, a close shot round the numbers, and how tall
// the figures stand on the screen, in pixels (the least and the most). the jobs are a JSON file: a list of
//   { name, size: "wide" | "across", night?, lang?, example, way?, step?, reduced?, close?: number (how many times larger the close shot is), motion?: number (frames after the last press) }
// starts the headless shell by the common rules (browser.mjs) on CDP_PORT (9397 when not given), needs the dev server on :1273.
//   CDP_PORT=9397 node scripts/browser/numbers-shots.mjs <jobs.json> [out-folder]        out: shots/<out-folder>/ (default numbers-on-cubes)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { startScript } from "./walk.mjs";

const PORT = Number(process.env.CDP_PORT) || 9397;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(1500000, "numbers-shots");
const jobs = JSON.parse(readFileSync(process.argv[2], "utf8"));
const OUT = new URL(`../../shots/${process.argv[3] ?? "numbers-on-cubes"}/`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SIZES = { wide: { width: 1280, height: 800, mobile: false }, across: { width: 844, height: 390, mobile: true } };

const typeInto = (text) =>
  `(() => { const field =[...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')].find((el) => el.offsetParent !== null); if (!field) return "no field"; field.focus(); field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); for (const key of [...${JSON.stringify(text)}, "Enter"]) field.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); return field.innerText; })()`;
const clickWay = (way) =>
  `(() => { const b = [...document.querySelectorAll('[data-part="choice"][data-kind="card"]')].find((e) => e.innerText.trim().replace(/\\s+/g, " ").startsWith(${JSON.stringify(way)})); if (!b) return "no way: " + [...document.querySelectorAll('[data-part="choice"][data-kind="card"]')].map((e) => e.innerText.trim()).join(" | "); b.click(); return "ok"; })()`;
const next = `(() => { const b = document.querySelector('[data-part="step-button"][data-kind="next"]'); if (!b) return "no next"; b.click(); return "ok"; })()`;
const steps = `(() => { const s = document.querySelector('[data-slot="sandbox"][data-part="steps"]'); return s ? JSON.stringify([+s.dataset.step, +s.dataset.count]) : "[0,0]"; })()`;
/** the numbers of the scene on the screen: where each stands and how tall its figure is, in pixels of the page; and the calls to draw of the scene */
const numbers = `(async () => {
  const canvas = document.querySelector("canvas");
  if (!canvas?.__camera || !canvas.__scene) return JSON.stringify({ none: true });
  const { screenOf } = await import("/src/world/cameras.ts");
  const cam = canvas.__camera();
  const cr = canvas.getBoundingClientRect();
  const screen = screenOf({ position: cam.position, target: cam.target, fov: cam.fov }, cr.width, cr.height);
  const tanV = Math.tan((cam.fov * Math.PI) / 360);
  const scene = canvas.__scene();
  const list = [];
  for (const s of scene.getObjectByName("example-signs")?.children ?? []) {
    if (!s.visible) continue;
    const p = screen([s.position.x, s.position.y, s.position.z]);
    if (!p) continue;
    const high = 2 * ((s.scale.x * 58) / 128 / (p.depth * tanV)) * (cr.height / 2);
    list.push({ n: s.userData.num, x: Math.round(cr.left + p.x), y: Math.round(cr.top + p.y), high: Math.round(high * 10) / 10 });
  }
  const digits = scene.getObjectByName("example-digits");
  return JSON.stringify({ list, plates: digits?.count ?? 0, canvas: [cr.left, cr.top, cr.width, cr.height] });
})()`;

const browser = await launchBrowser({ port: PORT });
try {
  for (const job of jobs) {
    const size = SIZES[job.size ?? "wide"];
    const tab = await openTab(size.width, size.height, { mobile: size.mobile, reduced: job.reduced === true });
    await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript(job.lang ?? "ru") });
    await tab.goto(job.night ? "/sandbox?night=1" : "/sandbox", 5000);
    await tab.evaluate(typeInto(job.example));
    await pause(600);
    if (job.way) {
      const r = await tab.evaluate(clickWay(job.way));
      if (r !== "ok") console.log(`RED ${job.name}: ${r}`);
    }
    if (job.with) {
      // what the things are (cubes, bunnies, cats, apples): the choice under the ways
      await pause(500);
      const r = await tab.evaluate(`(() => { const b = [...document.querySelectorAll('[data-slot="side"] button')].find((e) => e.offsetParent !== null && e.innerText.trim() === ${JSON.stringify(job.with)}); if (!b) return "no choice"; b.click(); return "ok"; })()`);
      if (r !== "ok") console.log(`RED ${job.name}: ${r} ${job.with}`);
    }
    const last = job.until ? 40 : (job.step ?? 1);
    if (job.motion && last === 1) {
      // the first step as it comes: the things are stood
      await pause(job.wait ?? 0);
      for (let k = 0; k < job.motion; k++) {
        await tab.shoot(`${OUT}${job.name}-m${String(k).padStart(2, "0")}.png`);
        await pause(job.gap ?? 0);
      }
    }
    await pause(job.reduced ? 800 : 3200);
    for (let n = 1; n < last; n++) {
      // until: the step whose line has these words (the steps that go on by themselves make the count of presses a poor guide)
      if (job.until && (await tab.evaluate(`document.querySelector('[data-part="step-line"]')?.innerText ?? ""`)).includes(job.until)) break;
      const [at, of] = JSON.parse(await tab.evaluate(steps));
      if (at >= of) break;
      await tab.evaluate(next);
      if (n === last - 1 && job.motion) {
        // the frames of the step as it goes: one after another, as fast as the page gives them, with the time of each
        const t0 = Date.now();
        for (let k = 0; k < job.motion; k++) {
          await tab.shoot(`${OUT}${job.name}-m${String(k).padStart(2, "0")}.png`);
          console.log(`motion ${job.name} ${k}: ${Date.now() - t0} ms`);
          await pause(job.gap ?? 0);
        }
      }
      await pause(job.reduced ? 500 : 3400);
    }
    if (job.eval) {
      // eval: a line run in the page before the shot (a hook of development that stands a scene of its own)
      const r = await tab.evaluate(job.eval);
      console.log(`eval ${job.name}: ${r}`);
      await pause(1800);
    }
    // drag: [dx, dy], the camera turned by hand before the shot (a drag over the picture); orbit: { frames, dx }, so many shots, the camera turned by dx between them
    const cx = Math.round(size.width * 0.55);
    const cy = Math.round(size.height * 0.45);
    const drag = async (dx, dy) => {
      await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x: cx, y: cy, button: "left", clickCount: 1 });
      for (let d = 1; d <= 8; d++) await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: cx + (dx * d) / 8, y: cy + (dy * d) / 8, button: "left", buttons: 1 });
      await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: cx + dx, y: cy + dy, button: "left", clickCount: 1 });
      await pause(350);
    };
    const closeShot = async (file) => {
      const seen = JSON.parse(await tab.evaluate(numbers));
      const pick = (job.only ? (seen.list ?? []).filter((s) => job.only.includes(s.n)) : (seen.list ?? []));
      if (!pick.length) return tab.shoot(file);
      const pad = job.pad ?? 26;
      const x0 = Math.max(0, Math.min(...pick.map((s) => s.x)) - pad);
      const y0 = Math.max(0, Math.min(...pick.map((s) => s.y)) - pad);
      const x1 = Math.min(size.width, Math.max(...pick.map((s) => s.x)) + pad);
      const y1 = Math.min(size.height, Math.max(...pick.map((s) => s.y)) + pad);
      const s = await tab.send("Page.captureScreenshot", { format: "png", clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0, scale: job.close ?? 4 } });
      writeFileSync(file, Buffer.from(s.result.data, "base64"));
    };
    if (job.drag) await drag(job.drag[0], job.drag[1]);
    if (job.orbit) {
      for (let k = 0; k < job.orbit.frames; k++) {
        await closeShot(`${OUT}${job.name}-o${String(k).padStart(2, "0")}.png`);
        await drag(job.orbit.dx, job.orbit.dy ?? 0);
      }
    }
    const [at, of] = JSON.parse(await tab.evaluate(steps));
    const line = await tab.evaluate(`document.querySelector('[data-part="step-line"]')?.innerText ?? ""`);
    await tab.shoot(`${OUT}${job.name}.png`);
    const seen = JSON.parse(await tab.evaluate(numbers));
    const highs = (seen.list ?? []).map((s) => s.high);
    console.log(`shot ${job.name}.png step ${at}/${of} «${line}» numbers ${highs.length} plates ${seen.plates} high ${highs.length ? Math.min(...highs) : "-"}..${highs.length ? Math.max(...highs) : "-"} px`);
    writeFileSync(`${OUT}${job.name}.json`, JSON.stringify({ job, step: [at, of], line, ...seen }, null, 1));
    // the heights for a page of shots opened as a file (compare.html): a script it can load
    writeFileSync(`${OUT}${job.name}.js`, `(window.H ??= {})[${JSON.stringify(job.name)}] = ${JSON.stringify(highs.length ? `${Math.min(...highs)} … ${Math.max(...highs)}` : "нет чисел")};\n`);
    if (job.close && seen.list?.length) {
      const pad = 26;
      const pick = job.only ? seen.list.filter((s) => job.only.includes(s.n)) : seen.list;
      const x0 = Math.max(0, Math.min(...pick.map((s) => s.x)) - pad);
      const y0 = Math.max(0, Math.min(...pick.map((s) => s.y)) - pad);
      const x1 = Math.min(size.width, Math.max(...pick.map((s) => s.x)) + pad);
      const y1 = Math.min(size.height, Math.max(...pick.map((s) => s.y)) + pad);
      const s = await tab.send("Page.captureScreenshot", { format: "png", clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0, scale: job.close } });
      writeFileSync(`${OUT}${job.name}-close.png`, Buffer.from(s.result.data, "base64"));
    }
    for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools"))) console.log(`console ${job.name}: ${l.slice(0, 400)}`);
    await tab.close();
  }
} catch (err) {
  console.log(`RED ${String(err?.stack ?? err)}`);
} finally {
  await browser.stop();
}
console.log(`shots ${OUT}`);
process.exit(0);
