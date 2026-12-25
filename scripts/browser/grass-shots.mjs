// the blades of grass and the new bushes (23.12.2026): node scripts/browser/grass-shots.mjs [tag]
// starts the headless shell by the common rules (browser.mjs) on GRASS_PORT (9396), needs the dev server on :1273. for each size (1280x800, 844x390), by day and by evening, at each
// quality (the share of blades 1, 0.5 and 0, given to world/quality.ts as the setting would give it):
//   - the walk of the world with the castle built (/castle-walk?place=world): the village's square, the lawn by the castle, the hero inside a bush of the wood;
//   - the village from above (the walk's camera put high over the square);
//   - the greenhouse of the castle, with its bushes (only at the first quality: a room draws no grass of the world);
// and the hero is walked through a bush with the key W: it must come out on the other side. the calls and triangles of each shot, and the grass's own (the canvas's `__info().grass`),
// go to shots/grass/<tag>/numbers.json; a sheet of each size and time puts the shots side by side: shots/grass/<tag>/sheet-<size>-<time>.png
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.GRASS_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");

limit(1500000, "grass-shots");
const TAG = process.argv[2] ?? "now";
const OUT = new URL(`../../shots/grass/${TAG}/`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SIZES = (process.env.SIZES ?? "1280x800,844x390").split(",").map((s) => s.split("x").map(Number));
const TIMES = (process.env.TIMES ?? "day,evening").split(",");
const QUALITIES = (process.env.QUALITIES ?? "1,0.5,0").split(",").map(Number);

const browser = await launchBrowser({ port: PORT });
const numbers = {};
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

try {
  for (const [w, h] of SIZES) {
    for (const time of TIMES) {
      const tab = await openTab(w, h);
      const ready = async () => {
        for (let n = 0; n < 60; n++) {
          if (await tab.evaluate(`!!(window.__walk && window.__walk.where && [...document.querySelectorAll("canvas")].some((c) => c.__info))`)) return true;
          await pause(500);
        }
        return false;
      };
      const open = async (place) => {
        await tab.goto(`/castle-walk?place=${place}&stages=20&annexes=all&done=1&evening=${time === "evening" ? 1 : 0}`, 4000);
        say(await ready(), `${w}x${h} ${time} ${place}: the walk is ready`);
        await pause(2500);
      };
      // the module of the quality as the page loaded it: after a change of the file the dev server gives it with a mark of time (?t=), and a plain address would be a module of its
      // own; the address is read from the world's drawing file as the server gives it
      const qualityUrl = `(await fetch("/src/world/view.ts").then((r) => r.text()).then((t) => (t.match(/["'](\\/src\\/world\\/quality\\.ts[^"']*)["']/) ?? [null, "/src/world/quality.ts"])[1]))`;
      const quality = (q) => tab.evaluate(`(async () => import(${qualityUrl}))().then((m) => { m.setQualitySource(${q >= 1 ? "null" : `() => (window.__q ??= { pixelRatio: 1, clouds: ${q}, wildflowers: ${q}, blades: ${q} })`}); window.__q = undefined; return "ok"; })`);
      const info = () => tab.evaluate(`JSON.stringify([...document.querySelectorAll("canvas")].filter((c) => c.__info).map((c) => c.__info())[0] ?? null)`).then(JSON.parse);
      const shot = async (name) => {
        await pause(1200);
        const m = await tab.measure(1500);
        const i = await info();
        const key = `${w}x${h}-${time}-${name}`;
        numbers[key] = { draws: m.draws, tris: m.tris, grass: i?.grass ?? null, mean: m.mean };
        await tab.shoot(`${OUT}${key}.png`);
        console.log(`${key.padEnd(44)} draws ${String(m.draws).padStart(4)} tris ${String(m.tris).padStart(7)} grass ${JSON.stringify(i?.grass ?? null)} frame ${m.mean} ms`);
        if (name.startsWith("q0-") && i?.grass) say(i.grass.triangles === 0, `${key}: no blades at the lowest quality`);
      };
      const put = (x, z, yaw, pitch = -0.2) => tab.evaluate(`window.__walk.put(${x}, ${z}, ${yaw}, ${pitch})`);

      await open("world");
      const v = await tab.evaluate(`(async () => { const p = await import("/src/lessons/topics/plots.ts"); const s = await import("/src/castle/outer/site/scatter.ts"); return JSON.stringify({ square: p.VILLAGE_SQUARE, bush: s.sitePlan().bushes[0] }); })()`).then(JSON.parse);
      // the bush of the square nearest its middle (a bed by the fountain): the first instance of the batch of the village's bushes that lies within the square
      const near = await tab.evaluate(`(() => {
        const c = [...document.querySelectorAll("canvas")].find((c) => c.__scene);
        let best = null;
        c.__scene().traverse((o) => {
          if (o.name !== "bushes" || !o.isInstancedMesh) return;
          const m = new o.matrixWorld.constructor();
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, m);
            const x = m.elements[12], z = m.elements[14];
            const d = Math.hypot(x - ${v.square.x}, z - ${v.square.z});
            if (!best || d < best.d) best = { x, z, d };
          }
        });
        return JSON.stringify(best);
      })()`).then(JSON.parse);
      // a place by the castle the hero can stand on: the first of these that is free
      const castleSpots = [[-14, -29.5], [-6, -33], [-20, -31], [0, -36]];
      for (const q of QUALITIES) {
        await quality(q);
        await put(v.square.x, v.square.z + 9, Math.PI, -0.25);
        await shot(`q${q}-square`);
        if (near) {
          await put(Math.round(near.x) + 0.5, Math.round(near.z) + 2.6, Math.PI, -0.45);
          await shot(`q${q}-fountain-bush`);
        }
        let stood = false;
        for (const [x, z] of castleSpots) if (!stood) stood = (await put(x, z, Math.PI, 0.05)) === true;
        say(stood, `${w}x${h} ${time} q${q}: a place by the castle`);
        await shot(`q${q}-castle`);
        // the hero may stand inside a bush of the wood; the shot is from three blocks west of it, looking at it
        const inside = await put(v.bush.at[0], v.bush.at[1], Math.PI / 2, -0.15);
        say(inside === true, `${w}x${h} ${time} q${q}: the hero may stand in the middle of a bush (${v.bush.at.join(", ")})`);
        await put(v.bush.at[0] - 3, v.bush.at[1], Math.PI / 2, -0.3);
        await shot(`q${q}-bush`);
      }
      await quality(1);
      // walking through a bush with the key: from two and a half blocks before it, two and a half seconds of W, it is beyond
      await put(v.bush.at[0] - 2.5, v.bush.at[1], Math.PI / 2, -0.15);
      await pause(800);
      await tab.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
      await pause(1500);
      await tab.shoot(`${OUT}${w}x${h}-${time}-through.png`);
      await pause(1000);
      await tab.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
      const after = await tab.evaluate(`JSON.stringify(window.__walk.where())`).then(JSON.parse);
      say(after.x > v.bush.at[0] + 0.9, `${w}x${h} ${time}: walked through the bush with W, from x ${(v.bush.at[0] - 2.5).toFixed(1)} to x ${after.x.toFixed(1)} (the bush at ${v.bush.at[0].toFixed(1)})`);

      await open("greenhouse");
      await shot("q1-greenhouse");

      // the village from above: the game's own view from above (the start screen's button), at each quality
      await tab.goto("/castle", 5000);
      if (time === "evening") {
        await tab.evaluate(`window.__game?.set("time", "night"); "ok"`);
        await pause(3000);
      }
      const at = await tab.evaluate(`(() => { const el = document.querySelector('[data-game="start.overview"]'); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      say(at !== null, `${w}x${h} ${time}: the button of the view from above`);
      if (at) {
        for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
        for (let n = 0; n < 30 && (await tab.evaluate(`window.__game?.state() ?? "none"`)) !== "overview"; n++) await pause(500);
        await pause(2500);
        for (const q of QUALITIES) {
          await quality(q);
          await shot(`q${q}-above`);
        }
        await quality(1);
      }
      if (tab.lines.length) console.log(tab.lines.slice(0, 8).join("\n"));
      await tab.close();
    }
  }
  writeFileSync(`${OUT}numbers.json`, JSON.stringify(numbers, null, 1));

  // the sheets: every shot of a size and a time side by side, a row for each quality
  const sheetTab = await openTab(1800, 1200);
  for (const [w, h] of SIZES) {
    for (const time of TIMES) {
      const rows = QUALITIES.map((q) => ["square", "fountain-bush", "castle", "bush", "above"].map((n) => `${w}x${h}-${time}-q${q}-${n}.png`));
      rows.push([`${w}x${h}-${time}-through.png`, `${w}x${h}-${time}-q1-greenhouse.png`]);
      const cell = 352;
      const html = `<body style="margin:0;background:#222;color:#eee;font:12px sans-serif">${rows
        .map((row) => `<div style="display:flex">${row.map((f) => `<figure style="margin:2px;width:${cell}px"><img style="width:${cell}px" src="data:image/png;base64,${readFileSync(OUT + f).toString("base64")}"><figcaption>${f}</figcaption></figure>`).join("")}</div>`)
        .join("")}</body>`;
      await sheetTab.send("Page.navigate", { url: `data:text/html;base64,${Buffer.from(html).toString("base64")}` });
      await pause(1500);
      await sheetTab.shoot(`${OUT}sheet-${w}x${h}-${time}.png`);
    }
  }
  await sheetTab.close();
} finally {
  await browser.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
