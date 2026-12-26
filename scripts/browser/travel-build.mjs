// the passage of cubes timed in a built game (npm run build, then npx vite preview --port 1274 --strictPort), where the hooks of development are not: the save of the game is carried over from
// the server of development (the same browser, its localStorage), the game opened into the walk, and the atlas pressed back and forth between the square and the camp. for each press the frames
// of 4.5 s are timed (the worst, how many over 20 and over 50 ms), the long tasks of the page are counted, and the most calls to draw in one frame are read (castle-cdp.mjs counts them).
//   CDP_PORT=9490 node scripts/browser/travel-build.mjs          (SITE_URL=http://localhost:1274; SIZES=1280,844; TIMES=day,night; THROTTLE=4; GOES=4)
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9490;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "travel-build";
const { openTab, pause, SITE, limit } = await import("./castle-cdp.mjs");
limit((Number(process.env.LIMIT_S) || 900) * 1000, "travel-build");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const URL_ = process.env.SITE_URL ?? "http://localhost:1274";
const sizes = [[1280, 800, false], [844, 390, true]].filter(([w]) => !process.env.SIZES || process.env.SIZES.split(",").includes(String(w)));
const times = ["day", "night"].filter((t) => !process.env.TIMES || process.env.TIMES.split(",").includes(t));
const GOES = Number(process.env.GOES) || 4;
const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 150) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(150);
  }
  return false;
};
const key = async (tab, k, code, vk) => {
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, text: k });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk });
};
const LONG = `(() => { window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push([e.startTime, e.duration]); }).observe({ entryTypes: ["longtask"] }); return "ok"; })()`;

try {
  // the save of the server of development, carried to the built game (another origin, another localStorage)
  const dev = await openTab(800, 600);
  await dev.goto(`${SITE}/castle`, 4000);
  const saved = await dev.evaluate(`JSON.stringify(Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])))`);
  await dev.close();
  for (const [w, h, mobile] of sizes) {
    for (const time of times) {
      const tab = await openTab(w, h, { mobile });
      if (process.env.THROTTLE) await tab.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.THROTTLE) });
      // TRAVEL=portal|tornado and CHEAP=1 choose the middle of the passage and the cheap mode by the address
      const parts = [time === "night" ? "night=1" : "", process.env.TRAVEL ? `travel=${process.env.TRAVEL}` : "", process.env.CHEAP ? "cheap=1" : ""].filter(Boolean);
      const q = parts.length > 0 ? `?${parts.join("&")}` : "";
      await tab.goto(`${URL_}/castle${q}`, 3000);
      await tab.evaluate(`(() => { const s = ${saved}; for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); return "ok"; })()`);
      await tab.goto(`${URL_}/castle${q}`, 4000);
      for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: 2, y: 2, button: "left", clickCount: 1 });
      for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
        await tab.evaluate(`(document.querySelector('[data-game="start.continue"]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]'))?.click(); "ok"`);
        await until(tab, `(${STATE}).startsWith("walk")`, 20000);
      }
      await pause(4000);
      await tab.evaluate(LONG);
      const rows = [];
      for (let go = 0; go < GOES; go++) {
        const beacon = go % 2 === 0 ? "to-camp" : "to-square";
        await key(tab, "m", "KeyM", 77);
        await until(tab, `document.querySelector('[data-slot="castle-atlas"] [data-part="layer"]')?.getAttribute("data-phase") === "open"`, 15000);
        await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-tab="village"]')?.click(); "ok"`);
        const ready = await until(tab, `!document.querySelector('[data-slot="castle-atlas"] [data-part="pages"][data-turning]') && document.querySelector('[data-slot="castle-atlas"] [data-spread]:not([inert]) [data-page="village"] [data-beacon="${beacon}"]')`, 15000);
        if (!ready) {
          rows.push({ beacon, error: "the atlas did not open on its beacon" });
          continue;
        }
        // PROFILE=1: the first press is profiled for 600 ms, and the functions that took the most of it (their own time, by file and line) are printed
        const profile = process.env.PROFILE && go === 0;
        if (profile) {
          await tab.send("Profiler.enable");
          await tab.send("Profiler.setSamplingInterval", { interval: 200 });
          await tab.send("Profiler.start");
        }
        const press = await tab.evaluate(`(() => { const t = performance.now(); window.__q1.mark = t; document.querySelector('[data-slot="castle-atlas"] [data-spread]:not([inert]) [data-page="village"] [data-beacon="${beacon}"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })); return t; })()`);
        if (profile) {
          await pause(700);
          const { profile: p } = await tab.send("Profiler.stop");
          const byId = new Map(p.nodes.map((n) => [n.id, n]));
          const self = new Map();
          let t = p.startTime;
          p.samples.forEach((id, i) => {
            t += p.timeDeltas[i];
            const n = byId.get(id);
            const f = n.callFrame;
            const name = `${f.functionName || "(anon)"} ${f.url.split("/").pop()}:${f.lineNumber + 1}`;
            self.set(name, (self.get(name) ?? 0) + (p.timeDeltas[i + 1] ?? 0) / 1000);
          });
          const top = [...self].filter(([k]) => !k.startsWith("(idle)")).sort((a, b) => b[1] - a[1]).slice(0, 18);
          console.log(`profile of the first press (ms of own time, x${process.env.THROTTLE ?? 1}):`);
          for (const [k, ms] of top) console.log(`  ${ms.toFixed(1).padStart(7)}  ${k}`);
          await pause(3800);
        } else await pause(4500);
        const r = JSON.parse(await tab.evaluate(`(() => {
          const f = window.__q1.frames.filter((x) => x[0] >= ${press} && x[0] <= ${press} + 4500);
          const gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
          const long = window.__long.filter(([s]) => s >= ${press} - 50 && s <= ${press} + 4500).map(([s, d]) => Math.round(d) + "@" + Math.round(s - ${press}));
          const slow = gaps.map((g, i) => [g, f[i + 1][0] - ${press}]).filter(([g]) => g > 20).map(([g, at]) => Math.round(g) + "@" + Math.round(at));
          return JSON.stringify({ frames: f.length, worst: Math.round(Math.max(0, ...gaps)), over20: gaps.filter((g) => g > 20).length, over33: gaps.filter((g) => g > 33.4).length, over50: gaps.filter((g) => g > 50).length, long, slow, maxDraws: Math.max(0, ...f.map((x) => x[1])) });
        })()`));
        rows.push({ beacon, ...r });
        await pause(1500);
      }
      for (const r of rows) console.log(`${w} ${time}${process.env.THROTTLE ? ` x${process.env.THROTTLE}` : ""} ${r.beacon}: ${r.error ?? `frames ${r.frames}, worst ${r.worst} ms, >20 ${r.over20}, >33 ${r.over33}, >50 ${r.over50}, long ${r.long.join("/") || "none"}, slow ${r.slow?.join("/") || "none"}, most draws in a frame ${r.maxDraws}`}`);
      console.log(`    console: ${[...new Set(tab.lines)].slice(0, 4).join(" | ") || "clean"}`);
      await tab.close();
    }
  }
} finally {
  await own?.stop();
}
process.exit(0);
