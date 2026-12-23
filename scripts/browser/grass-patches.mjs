// the grass in patches (23.12.2026): node scripts/browser/grass-patches.mjs [tag]
// starts the headless shell by the common rules (browser.mjs) on GRASS_PORT (9396), needs the dev server on :1273. for each size (1280x800, 844x390):
//   - the start of the walk of the world (/castle-walk?place=world): the frames of the first seconds, the worst and how many were longer than 50 ms;
//   - the grass's own calls and triangles (`__info().grass`), the frame's, and the mean frame at four places: the square, between the houses west of the square, the road south to the
//     plots of sand, and the edge of the lawn in the south of the village; a shot of each to shots/grass-patches/<tag>/;
//   - the hero walked with W from the square south along the road to the plots of sand: the frames on the way, and that it got there.
// the numbers go to shots/grass-patches/<tag>/numbers.json
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.GRASS_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");

limit(600000, "grass-patches");
const TAG = process.argv[2] ?? "now";
const OUT = new URL(`../../shots/grass-patches/${TAG}/`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SIZES = (process.env.SIZES ?? "1280x800,844x390").split(",").map((s) => s.split("x").map(Number));
const LONG = 50;
/** the places: where the hero stands, which way it looks (0 south, PI north, PI / 2 east) and the pitch of the camera */
const SPOTS = [
  ["square", 0, 20, Math.PI, -0.25],
  ["between-houses", -24, 30, (3 * Math.PI) / 4, -0.3],
  ["road-to-sandbox", 0, 22, 0, -0.3],
  // looking south at the end of the lawn of the grass, past the edge of the walk (castle/outer/site/data.ts, GRASS_LAWN)
  ["lawn-edge", -12, 58, 0, -0.15],
  // where there was grass before: the platform's lawn west of the road of the north, and the lawn by the castle
  ["platform-lawn", -6, -6, Math.PI, -0.25],
  ["castle-lawn", -14, -29.5, Math.PI, 0.05],
];

const browser = await launchBrowser({ port: PORT });
const numbers = {};
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

try {
  for (const [w, h] of SIZES) {
    const tab = await openTab(w, h);
    const row = (numbers[`${w}x${h}`] = {});
    await tab.goto(`/castle-walk?place=world&stages=20&annexes=all&done=1`, 500);
    let ready = false;
    for (let n = 0; n < 80 && !ready; n++) {
      ready = await tab.evaluate(`!!(window.__walk && window.__walk.where && [...document.querySelectorAll("canvas")].some((c) => c.__info))`);
      if (!ready) await pause(250);
    }
    say(ready, `${w}x${h}: the walk is ready`);
    await pause(4000);
    // the frames from the first one drawn to now
    row.start = JSON.parse(await tab.evaluate(`(() => {
      const f = window.__q1.frames, gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
      return JSON.stringify({ frames: f.length, worst: Math.round(Math.max(0, ...gaps)), long: gaps.filter((g) => g > ${LONG}).length });
    })()`));
    console.log(`${w}x${h} start: ${JSON.stringify(row.start)}`);
    const info = () => tab.evaluate(`JSON.stringify([...document.querySelectorAll("canvas")].filter((c) => c.__info).map((c) => c.__info())[0] ?? null)`).then(JSON.parse);
    // the dev server may load the page again when another file changes: the walk is waited for again before each place
    const again = async () => {
      for (let n = 0; n < 80; n++) {
        if (await tab.evaluate(`!!(window.__walk && window.__walk.put && [...document.querySelectorAll("canvas")].some((c) => c.__info))`)) return;
        await pause(250);
      }
    };
    for (const [name, x, z, yaw, pitch] of SPOTS) {
      await again();
      const stood = await tab.evaluate(`window.__walk.put(${x}, ${z}, ${yaw}, ${pitch})`);
      say(stood === true, `${w}x${h} ${name}: the hero stands at ${x}, ${z}`);
      await pause(1200);
      const m = await tab.measure(1500);
      const i = await info();
      row[name] = { draws: m.draws, tris: m.tris, mean: m.mean, grass: i?.grass ?? null };
      console.log(`${w}x${h} ${name.padEnd(16)} draws ${m.draws} tris ${m.tris} frame ${m.mean} ms grass ${JSON.stringify(i?.grass ?? null)}`);
      await tab.shoot(`${OUT}${w}x${h}-${name}.png`);
    }
    // the walk: from the south edge of the square along the road to the plots of sand
    await again();
    await tab.evaluate(`window.__walk.put(0, 20, 0, -0.2)`);
    await pause(800);
    await tab.evaluate(`window.__q1.mark = performance.now(); "ok"`);
    await tab.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
    await pause(5000);
    await tab.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
    row.walk = JSON.parse(await tab.evaluate(`(() => {
      const p = window.__q1, f = p.frames.filter((x) => x[0] >= p.mark), gaps = f.slice(1).map((x, i) => x[0] - f[i][0]);
      return JSON.stringify({ frames: f.length, mean: Math.round((gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length)) * 10) / 10, worst: Math.round(Math.max(0, ...gaps)), long: gaps.filter((g) => g > ${LONG}).length });
    })()`));
    const after = await tab.evaluate(`JSON.stringify(window.__walk.where())`).then(JSON.parse);
    row.walk.to = [Math.round(after.x * 10) / 10, Math.round(after.z * 10) / 10];
    console.log(`${w}x${h} walk: ${JSON.stringify(row.walk)}`);
    say(after.z > 30, `${w}x${h}: walked south along the road to z ${after.z.toFixed(1)}`);
    if (tab.lines.length) console.log(tab.lines.slice(0, 8).join("\n"));
    await tab.close();
  }
  writeFileSync(`${OUT}numbers.json`, JSON.stringify(numbers, null, 1));
} finally {
  await browser.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
