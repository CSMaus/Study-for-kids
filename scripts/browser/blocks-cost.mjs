// the cost of many blocks of ice and of heat in one picture (world/blocks.ts, world/blockFx.ts; .local/sandbox/blocks-ice-fire.md, section 6б): the sandbox at 844x390 as a phone
// held across, the processor slowed 4 times (CDP Emulation.setCPUThrottlingRate), a wall of 100, 200 and 500 blocks, half ice and half heat, each with its number, stood by the hook of
// development window.__blocksTest (components/SandboxWorld.tsx), in the cheap picture and in the full one. for each: the time of the page's own work in a frame (every callback of
// requestAnimationFrame is wrapped by this script and the callbacks of one frame are added up: the code of the world may not read the clock), the widest gap between two frames, the
// calls to draw and the triangles of the frame, what lives round the blocks (flames, embers, puffs), and a shot.
//   CDP_PORT=9397 node scripts/browser/blocks-cost.mjs [counts, e.g. 100,200,500]        out: shots/numbers-on-cubes/cost-<count>-<cheap|full>.png and cost.json
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { startScript } from "./walk.mjs";

const PORT = Number(process.env.CDP_PORT) || 9397;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(900000, "blocks-cost");
const OUT = new URL("../../shots/numbers-on-cubes/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const COUNTS = (process.argv[2] ?? "100,200,500").split(",").map(Number);
const SLOW = Number(process.env.SLOW ?? 4);
// GEMS=1: the wall is of the rounded gems (half amber, half moonstone) and not of ice and heat; what is measured is written beside, as cost-gems
const GEMS = process.env.GEMS === "1";
const NAME = GEMS ? "cost-gems" : "cost";

const wrap = `(() => {
  const raf = window.requestAnimationFrame.bind(window);
  const p = (window.__cost = { frames: [], open: null });
  window.requestAnimationFrame = (run) => raf((t) => {
    const from = performance.now();
    run(t);
    const took = performance.now() - from;
    if (p.open && p.open[0] === t) p.open[1] += took;
    else { p.open = [t, took]; p.frames.push(p.open); }
  });
})()`;
const typeInto = (text) =>
  `(() => { const field =[...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')].find((el) => el.offsetParent !== null); if (!field) return "no field"; field.focus(); field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); for (const key of [...${JSON.stringify(text)}, "Enter"]) field.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); return field.innerText; })()`;

const browser = await launchBrowser({ port: PORT });
const rows = [];
try {
  for (const count of COUNTS) {
    for (const cheap of [true, false]) {
      const tab = await openTab(844, 390, { mobile: true });
      await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("en") });
      await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: wrap });
      await tab.goto("/sandbox", 5000);
      await tab.evaluate(typeInto("52-27"));
      await pause(4000);
      const stood = await tab.evaluate(`window.__blocksTest ? window.__blocksTest(${count}, ${cheap}, ${GEMS}) : "no hook"`);
      await pause(1500);
      await tab.send("Emulation.setCPUThrottlingRate", { rate: SLOW });
      await pause(1500);
      const from = await tab.evaluate(`performance.now()`);
      await pause(6000);
      const row = JSON.parse(await tab.evaluate(`(() => {
        const f = window.__cost.frames.filter((x) => x[0] >= ${from});
        const work = f.map((x) => x[1]).sort((a, b) => a - b);
        const gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
        const q = (v, k) => v.length ? v[Math.min(v.length - 1, Math.floor(v.length * k))] : 0;
        const r = (x) => Math.round(x * 100) / 100;
        const canvas = document.querySelector("canvas");
        const info = canvas?.__info?.() ?? {};
        const scene = canvas?.__scene?.();
        const n = (name) => scene?.getObjectByName(name)?.count ?? 0;
        return JSON.stringify({ frames: f.length, p50: r(q(work, 0.5)), p95: r(q(work, 0.95)), worst: r(work.at(-1) ?? 0), gapWorst: r(Math.max(0, ...gaps)), calls: info.calls, triangles: info.triangles, programs: info.programs, flames: n("block-flames"), embers: n("block-embers"), puffs: n("block-puffs") });
      })()`));
      await tab.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      await pause(400);
      await tab.shoot(`${OUT}${NAME}-${count}-${cheap ? "cheap" : "full"}.png`);
      rows.push({ count, cheap, stood, slow: SLOW, ...row });
      console.log(`${row.worst <= 25 ? "ok " : "RED"} ${count} blocks ${cheap ? "cheap" : "full"} x${SLOW}: work worst ${row.worst} ms, p95 ${row.p95}, p50 ${row.p50}; gap worst ${row.gapWorst} ms; ${row.frames} frames; calls ${row.calls}, triangles ${row.triangles}; flames ${row.flames}, embers ${row.embers}, puffs ${row.puffs}; stood ${stood}`);
      for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools"))) console.log(`console: ${l.slice(0, 300)}`);
      await tab.close();
    }
  }
  writeFileSync(`${OUT}${NAME}.json`, JSON.stringify(rows, null, 1));
} catch (err) {
  console.log(`RED ${String(err?.stack ?? err)}`);
} finally {
  await browser.stop();
}
process.exit(0);
