// the old stump by the river (src/castle/outer/site/stump.ts), looked at in the game itself, on the walk, with the child's own camera (behind the hero):
//   CDP_PORT=9398 node scripts/browser/stump-shots.mjs            (ONLY=path,slit,south,north,top; SIZES=844,1280; TIMES=day,night; SHEET=0 leaves the sheet out)
// for each size (844x390, 1280x800) and each time (day, night) the hero is put at the points of VIEWS and the frame is kept: shots/labyrinth-stump/<view>-<width>-<time>.png;
// then one sheet of the frames of the path and of the slit with their names is made by the same browser: shots/labyrinth-stump/look.png.
// it also tries the bodies of the stump: where the hero may be put (inside the trunk it may not; on a low step of a root it may) and whether the top is a perch of a jump.
// starts its own headless shell by the common rules (browser.mjs) and stops it; needs the dev server on :1273
import { mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9398;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "labyrinth-stump";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
limit(600000, "stump-shots");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

const WEST = (Math.PI * 3) / 2;
const NORTH = Math.PI;
const SOUTH = 0;
// a view: its name, the words under it on the sheet, where the hero stands and the way it looks (0 south, pi north, 3pi/2 west), how much it looks down, whether it is on the sheet
const VIEWS = [
  { id: "path", words: "с дорожки: герой в (−9; −18,5), смотрит на запад", at: [-9, -18.5], yaw: WEST, pitch: 0, sheet: true },
  { id: "slit", words: "с трёх блоков от щели: герой в (−13,5; −18,5), смотрит на запад", at: [-13.5, -18.5], yaw: WEST, pitch: 0, sheet: true },
  { id: "path-aside", words: "с дорожки, герой в (−9; −17,5) смотрит чуть левее пня и не закрывает его", at: [-9, -17.5], yaw: 4.85, pitch: 0, sheet: true },
  { id: "slit-aside", words: "с трёх с половиной блоков, герой сбоку в (−13; −20,3) и не закрывает щель", at: [-13, -20.3], yaw: 4.8, pitch: 0, sheet: true },
  { id: "south", words: "с юга: дощечка и грибы", at: [-17.3, -15.3], yaw: NORTH + 0.3, pitch: -0.1, sheet: false },
  { id: "north", words: "с северо-запада: мох и щепы", at: [-21.3, -21.1], yaw: 1.25, pitch: -0.15, sheet: false },
  { id: "west", words: "с запада: кора и корни со спины", at: [-21.7, -17.1], yaw: 1.92, pitch: -0.1, sheet: false },
  { id: "top", words: "сверху с востока: срез и трещина", at: [-14.6, -19.7], yaw: 4.9, pitch: -0.5, sheet: false },
];
const wanted = process.env.ONLY ? process.env.ONLY.split(",") : null;
const sizes = [[844, 390, true], [1280, 800, false]].filter(([w]) => !process.env.SIZES || process.env.SIZES.split(",").includes(String(w)));
const times = ["day", "night"].filter((t) => (process.env.TIMES ?? "day,night").split(",").includes(t));

const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 150) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(150);
  }
  return false;
};
const SEED = `(async () => {
  const { storeCastle } = await import("/src/lib/castle.ts");
  const { previewState } = await import("/src/castle/state/preview.ts");
  storeCastle(previewState("built"));
  await (await import("/src/i18n.ts")).default.changeLanguage("en");
  return "seeded";
})()`;

/** the game is opened and the walk begun from its menu, as a child begins it */
async function walk(tab, night) {
  const url = `/castle${night ? "?night=1" : ""}`;
  await tab.goto(url, 3000);
  await tab.evaluate(SEED);
  await tab.goto(url, 3000);
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: 2, y: 2, button: "left", clickCount: 1 });
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  const ok = await until(tab, `window.__walk && window.__walk.where().phase === "walk"`, 30000);
  // the child's usual camera: behind the hero
  await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
  await pause(2500);
  return ok;
}

let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
const shot = [];
try {
  for (const [w, h, mobile] of sizes) {
    for (const time of times) {
      const tab = await openTab(w, h, { mobile });
      say(await walk(tab, time === "night"), `${w} ${time}: the walk began`);
      for (const v of VIEWS) {
        if (wanted && !wanted.includes(v.id)) continue;
        const put = await tab.evaluate(`window.__walk.put(${v.at[0]}, ${v.at[1]}, ${v.yaw}, ${v.pitch}, 0)`);
        // the camera comes behind the hero, the grass of the place is grown
        await pause(3000);
        const where = await tab.evaluate(`JSON.stringify((({ x, z, yaw, floor }) => ({ x, z, yaw, floor }))(window.__walk.where())) + " camera " + JSON.stringify(window.__walk.camera())`);
        const file = `${DIR}${v.id}-${w}-${time}.png`;
        await tab.shoot(file);
        shot.push({ file, view: v, w, h, time });
        say(put === true, `${v.id} ${w} ${time}: ${where}`);
      }
      if (w === sizes[0][0] && time === times[0]) {
        // what stands round the stump: the trees of the wood, the benches and the lanterns of the path
        console.log(`plan ${await tab.evaluate(`(async () => { const p = (await import("/src/castle/outer/site/scatter.ts")).sitePlan(); const r = (v) => Math.round(v * 100) / 100; return JSON.stringify({ wood: p.trees.filter((t) => !t.ring).map((t) => t.at.join(";") + (t.pink ? "p" : "")), benches: p.benches.map((b) => [b.box.x0, b.box.x1, b.box.z0, b.box.z1].map(r)), lanterns: p.lanterns.map((l) => l.at), bushes: p.bushes.length, blooms: p.blooms.length }); })()`)}`);
      }
      if (w === sizes[0][0] && time === times[0] && !wanted) {
        // the bodies: the hero cannot be put in the trunk or in the slit; it can stand on the low steps of a root; no perch of a jump is as high as the trunk's top
        const tries = [
          ["the middle of the trunk", -18, -18.5, 0, false],
          ["the slit", -17, -18.5, 0, false],
          ["the lowest step of the north-east root", -15.2, -19.74, 0.25, true],
          ["the second step of the south-east root", -15.55, -17.34, 0.5, true],
          ["the third step of the south-east root", -15.9, -17.4, 0.75, true],
          ["the ground before the slit", -15.6, -18.5, 0, true],
        ];
        for (const [name, x, z, floor, may] of tries) {
          const stood = await tab.evaluate(`window.__walk.put(${x}, ${z}, ${WEST}, 0, ${floor})`);
          say(stood === may, `${name} (${x}; ${z}) at ${floor}: ${stood ? "stood on" : "not stood on"}`);
        }
        await tab.evaluate(`window.__walk.put(-15.6, -18.5, ${WEST}, 0, 0)`);
        const perches = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.perches(4).map((p) => [p.x, p.z, p.top]))`));
        const highest = Math.max(0, ...perches.map((p) => p[2]));
        say(highest < 1.5, `perches within 4 blocks of the slit: ${perches.length}, the highest ${highest} (${JSON.stringify(perches.slice(0, 6))})`);
      }
      for (const l of [...new Set(tab.lines)].slice(0, 8)) console.log(`console ${w} ${time}: ${l}`);
      await tab.close();
    }
  }

  /* the measure: how many pixels high the trunk is on the narrow screen from the path. the frame is shot with the trunk and its bark, and again with them made too small to see; the rows
     where the two differ are the trunk (the hero stands a block and a half aside, as far from the stump as on the path, so it does not cover it) */
  if (!wanted && process.env.MEASURE !== "0") {
    const tab = await openTab(844, 390, { mobile: true });
    await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { const t = (window.__THREE_DEVTOOLS__ ??= new EventTarget()); window.__scenes = []; t.addEventListener("observe", (e) => { if (e.detail && e.detail.isScene) window.__scenes.push(e.detail); }); })()` });
    await walk(tab, false);
    await tab.evaluate(`window.__walk.put(-9, -17.5, 4.85, 0, 0)`);
    await pause(3000);
    const withTrunk = (await tab.shoot()).toString("base64");
    /* the measure of the light: the same frame with all that shines of the stump taken out (its cracks and rims, the inside of the slit, the glow before it, the patches on the grass);
       the pixels of the middle of the picture that differ are the shining area seen from the path by day */
    const LIGHTS = `["stump.light", "stump.halo", "stump.patch.near", "stump.patch.far"]`;
    const show = (on) => tab.evaluate(`(() => { let n = 0; for (const s of window.__scenes) s.traverse((o) => { if (${LIGHTS}.includes(o.name)) { o.userData.was ??= o.visible; o.visible = ${on} ? o.userData.was : false; n++; } }); return n; })()`);
    const lightsFound = await show(false);
    await pause(600);
    const dark = (await tab.shoot(`${DIR}measure-without-light.png`)).toString("base64");
    await show(true);
    const litIn = async (box) => JSON.parse(await tab.evaluate(`(async () => {
      const [bx0, by0, bx1, by1] = ${JSON.stringify(box)};
      const load = (b) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = "data:image/png;base64," + b; });
      const [a, b] = await Promise.all([load(${JSON.stringify(withTrunk)}), load(${JSON.stringify(dark)})]);
      const data = (img) => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0); return x.getImageData(0, 0, img.width, img.height).data; };
      const [da, db, w, h] = [data(a), data(b), a.width, a.height];
      let all = 0, bright = 0, x0 = w, x1 = -1, y0 = h, y1 = -1;
      for (let y = Math.max(0, by0); y < Math.min(h, by1); y++) for (let x = Math.max(0, bx0); x < Math.min(w, bx1); x++) {
        const k = (y * w + x) * 4;
        const d = Math.abs(da[k] - db[k]) + Math.abs(da[k + 1] - db[k + 1]) + Math.abs(da[k + 2] - db[k + 2]);
        if (d > 30) { all++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
        if (d > 120) bright++;
      }
      return JSON.stringify({ all, bright, box: [x0, y0, x1, y1], scale: w / 844 });
    })()`));
    const hidden = await tab.evaluate(`(async () => {
      // the trunk and the roots are one shape of painted bark (stumpView.ts, "stump.bark"): it is taken out of the picture whole
      let mesh = null;
      for (const s of window.__scenes) s.traverse((o) => { if (o.name === "stump.bark") mesh = o; });
      if (!mesh) return "no mesh";
      mesh.visible = false;
      return "the bark hidden";
    })()`);
    await tab.evaluate(`window.__walk.put(-9, -17.5, 4.85, 0, 0)`);
    await pause(1200);
    const without = (await tab.shoot(`${DIR}measure-without-trunk.png`)).toString("base64");
    const size = JSON.parse(await tab.evaluate(`(async () => {
      const load = (b) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = "data:image/png;base64," + b; });
      const [a, b] = await Promise.all([load(${JSON.stringify(withTrunk)}), load(${JSON.stringify(without)})]);
      const data = (img) => { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d"); x.drawImage(img, 0, 0); return x.getImageData(0, 0, img.width, img.height).data; };
      const [da, db, w, h] = [data(a), data(b), a.width, a.height];
      const rows = [];
      for (let y = 0; y < h; y++) {
        let n = 0, x0 = w, x1 = -1;
        // only the middle of the picture is looked at, where the stump is: an animal or a cloud that moved elsewhere between the two frames is not the trunk
        for (let x = Math.round(w * 0.4); x < Math.round(w * 0.7) && y > h * 0.3 && y < h * 0.75; x++) { const k = (y * w + x) * 4; if (Math.abs(da[k] - db[k]) + Math.abs(da[k + 1] - db[k + 1]) + Math.abs(da[k + 2] - db[k + 2]) > 90) { n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); } }
        rows.push([n, x0, x1]);
      }
      let best = [0, 0], from = -1;
      for (let y = 0; y <= h; y++) { const on = y < h && rows[y][0] >= 4; if (on && from < 0) from = y; if (!on && from >= 0) { if (y - from > best[1] - best[0]) best = [from, y]; from = -1; } }
      const inRun = rows.slice(best[0], best[1]);
      return JSON.stringify({ top: best[0], bottom: best[1], high: best[1] - best[0], left: Math.min(...inRun.map((r) => r[1])), right: Math.max(...inRun.map((r) => r[2])) });
    })()`));
    // the light is counted where the stump is in the picture: its trunk, and the ground before the slit to the right of it and below it (what moved elsewhere between the frames is not it)
    const lit = await litIn([size.left - 8, size.top - 8, size.right + 70, size.bottom + 30]);
    say(lit.bright >= 60, `the light of the stump on 844x390 from the path by day (${lightsFound} shining things hidden for the second frame, picture scale ${lit.scale}): ${lit.all} px differ, ${lit.bright} of them strongly, within columns ${lit.box[0]} to ${lit.box[2]}, rows ${lit.box[1]} to ${lit.box[3]}`);
    say(size.high >= 40, `the trunk on 844x390 from the path (${hidden}): ${size.high} px high (rows ${size.top} to ${size.bottom}), ${size.right - size.left + 1} px wide (columns ${size.left} to ${size.right})`);
    await tab.close();
  }

  /* the sheet: the frames of the path and of the slit, each at its own size, with its name under it */
  const onSheet = shot.filter((s) => s.view.sheet);
  if (process.env.SHEET !== "0" && onSheet.length > 0) {
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const figure = (s) => `<figure><img src="file://${s.file}" width="${s.w}" height="${s.h}"><figcaption>${esc(`${s.w}×${s.h}, ${s.time === "night" ? "ночь" : "день"}, ${s.view.words}`)}</figcaption></figure>`;
    const rows = [];
    for (const [w] of sizes) for (const v of VIEWS.filter((x) => x.sheet)) rows.push(`<section>${onSheet.filter((s) => s.w === w && s.view.id === v.id).map(figure).join("")}</section>`);
    // the ninth frame: the cut from above by day, at the wide size
    const above = shot.find((s) => s.view.id === "top" && s.time === "day" && s.w === 1280) ?? shot.find((s) => s.view.id === "top" && s.time === "day");
    if (above) rows.push(`<section>${figure(above)}</section>`);
    // the bark from the other three sides, on the narrow screen by day (the east side is the frames of the slit above)
    const sides = ["south", "north", "west"].map((id) => shot.find((s) => s.view.id === id && s.time === "day" && s.w === 844)).filter(Boolean);
    if (sides.length > 0) rows.push(`<section>${sides.map(figure).join("")}</section>`);
    const width = Math.max(...sizes.map(([w]) => w)) * 2 + 60;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { margin: 16px; background: #1d1b2e; color: #eee; font: 18px/1.3 system-ui, sans-serif; width: ${width - 32}px; }
h1 { font-size: 24px; margin: 0 0 12px; } section { display: flex; gap: 16px; margin-bottom: 18px; align-items: flex-start; }
figure { margin: 0; } img { display: block; border: 1px solid #3b3760; } figcaption { margin-top: 4px; color: #d8d3f5; }
</style></head><body><h1>Пень у речки: лист вида (кадры из игры, камера за спиной героя)</h1>${rows.join("\n")}</body></html>`;
    const page = `${DIR}look.html`;
    writeFileSync(page, html);
    const tab = await openTab(width, 800);
    await tab.goto(`file://${page}`, 2500);
    const high = (await tab.evaluate("document.documentElement.scrollHeight")) ?? 800;
    await tab.send("Emulation.setDeviceMetricsOverride", { width, height: high, deviceScaleFactor: 1, mobile: false });
    await pause(600);
    const s = await tab.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    writeFileSync(`${DIR}look.png`, Buffer.from(s.result.data, "base64"));
    console.log(`sheet ${DIR}look.png ${width}x${high}`);
    await tab.close();
  }
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await own?.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
