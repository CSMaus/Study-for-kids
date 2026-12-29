// the edge of the world (the wattle fence, src/castle/outer/site/fence.ts), looked at in the game itself, on the walk, with the child's own camera (behind the hero):
//   CDP_PORT=9397 node scripts/browser/fence-shots.mjs            (MODE=asis: the four edges as they are, by day, and the numbers of the ground; MODE=look (default): the sheet of the look)
//   ONLY=near,close   SIZES=844,1280   TIMES=day,night   SHEET=0 leaves the sheet out   COST=0 leaves the measure of the cost out   CASTLE=all builds the annexes too (default: built)
// frames: shots/world-fence/<view>-<width>-<time>.png; the sheet: shots/world-fence/look1.png (MODE=asis: asis.png).
// starts its own headless shell by the common rules (browser.mjs) and stops it; needs the dev server on :1273
import { mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9397;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "world-fence";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
limit(600000, "fence-shots");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

const MODE = process.env.MODE ?? "look";
const SOUTH = 0;
const EAST = Math.PI / 2;
const NORTH = Math.PI;
const WEST = (Math.PI * 3) / 2;
// a view: its name, the words under it on the sheet, the points the hero is tried at (the first it can stand on is taken) and the way it looks (0 south, pi/2 east, pi north, 3pi/2 west),
// how much it looks down, the times it is shot at (none: all)
const ASIS = [
  { id: "asis-west", words: "как есть, запад: герой у края x = −59,5, смотрит на запад", at: [[-59.5, -40], [-59.5, -42], [-59.5, -37]], yaw: WEST, pitch: 0 },
  { id: "asis-east", words: "как есть, восток: герой у края x = 41,5, смотрит на восток", at: [[41.5, -5], [41.5, -8], [41.5, 2]], yaw: EAST, pitch: 0 },
  { id: "asis-north", words: "как есть, север: герой у края z = −85,5, смотрит на север", at: [[-10, -85.5], [-14, -85.5], [-6, -85.5]], yaw: NORTH, pitch: 0 },
  { id: "asis-south", words: "как есть, юг: герой у края z = 61,5, смотрит на юг", at: [[0, 61.5], [3, 61.5], [-3, 61.5]], yaw: SOUTH, pitch: 0 },
];
const LOOK = JSON.parse(process.env.VIEWS ?? "null") ?? [
  { id: "near", words: "1. плетень с 10 блоков, герой в кадре (запад, x = −60, плетень на x = −70)", at: [[-59.8, -40], [-59.8, -42], [-59.8, -38]], yaw: WEST, pitch: 0 },
  { id: "close", words: "2. вплотную, от первого лица: сквозь щели видна та сторона (северо-запад, плетень на x = −59,4)", at: [[-57.9, -62], [-57.9, -63], [-57.9, -61]], yaw: WEST, pitch: 0, first: true },
  { id: "posts", words: "3. столб с фонариком и столб с птичьим домиком", at: [[-57.2, -62], [-57.2, -63]], yaw: WEST, pitch: 0, post: true },
  { id: "arch", words: "4. арка над речкой на западе, от первого лица с берега (герой дальше x = −60 пока не ходит)", at: [[-59.8, -24.4], [-59.8, -24], [-59.6, -29.6]], yaw: WEST - 0.26, pitch: 0, first: true },
  { id: "far", words: "5. издали, с террасы замка на запад: край мира", at: [[-47, -50], [-47, -48], [-48, -52]], yaw: WEST, pitch: 0.05 },
  { id: "side-west", words: "6. запад (герой на x = −59,8)", at: [[-59.8, -8], [-59.8, -6], [-59.8, -10]], yaw: WEST, pitch: 0 },
  { id: "side-east", words: "6. восток (герой на x = 41,8)", at: [[41.8, -5], [41.8, -8], [41.8, 2]], yaw: EAST, pitch: 0 },
  { id: "side-north", words: "6. север (плетень на z = −80,7, за ним трава и склон горы)", at: [[2, -78.2], [5, -78.2], [-3, -78.2], [-10, -78.4]], yaw: NORTH, pitch: 0 },
  { id: "side-south", words: "6. юг (герой на z = 61,8)", at: [[0, 61.8], [3, 61.8], [-3, 61.8]], yaw: SOUTH, pitch: 0 },
];
const VIEWS = MODE === "asis" ? ASIS : LOOK;
const wanted = process.env.ONLY ? process.env.ONLY.split(",") : null;
const sizes = [[844, 390, true], [1280, 800, false]].filter(([w]) => (process.env.SIZES ?? "844").split(",").includes(String(w)));
const times = ["day", "night"].filter((t) => (process.env.TIMES ?? (MODE === "asis" ? "day" : "day,night")).split(",").includes(t));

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
  storeCastle(previewState(${JSON.stringify(process.env.CASTLE ?? "built")}));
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

/** the numbers of the ground as the code has them: the edge of the walk, the lawns, the mountains' feet near the edge, the trees that stand outside the edge, the fence if there is one */
const FACTS = `(async () => {
  const r = (v) => Math.round(v * 10) / 10;
  const data = await import("/src/castle/outer/site/data.ts");
  const { BOUNDS } = await import("/src/castle/walk/world.ts");
  const { mountains } = await import("/src/world/sky.ts");
  const { plants } = await import("/src/world/layout.ts");
  const { sitePlan } = await import("/src/castle/outer/site/scatter.ts");
  const plan = sitePlan();
  const feet = mountains(data.WORLD_SEED).filter((s) => s.y < 3).map((s) => ({ x0: r(s.x - s.w / 2), x1: r(s.x + s.w / 2), z0: r(s.z - s.d / 2), z1: r(s.z + s.d / 2) }));
  const out = (t) => t.at[0] < BOUNDS.x0 || t.at[0] > BOUNDS.x1 || t.at[1] < BOUNDS.z0 || t.at[1] > BOUNDS.z1;
  const world = plants(data.WORLD_SEED);
  const span = (list) => list.length ? { n: list.length, x: [Math.min(...list.map((t) => t.at[0])), Math.max(...list.map((t) => t.at[0]))], z: [Math.min(...list.map((t) => t.at[1])), Math.max(...list.map((t) => t.at[1]))] } : { n: 0 };
  const fence = await import("/src/castle/outer/site/fence.ts").then((m) => m.fenceCost?.() ?? null).catch(() => null);
  return JSON.stringify({ BOUNDS, LAWN: data.LAWN, GRASS_LAWN: data.GRASS_LAWN, feet, siteTrees: span(plan.trees), siteTreesOutside: plan.trees.filter(out).map((t) => t.at), beyond: span(plan.beyond ?? []), worldTrees: span(world.trees), worldTreesOutside: world.trees.filter(out).map((t) => t.at), fence });
})()`;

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
      if (w === sizes[0][0] && time === times[0]) console.log(`facts ${await tab.evaluate(FACTS).catch((e) => `none: ${String(e).slice(0, 300)}`)}`);
      for (const v of VIEWS) {
        if (wanted && !wanted.includes(v.id)) continue;
        if (v.times && !v.times.includes(time)) continue;
        let put = false;
        let [tries, yaw] = [v.at, v.yaw];
        if (v.post) {
          // the hero stands four blocks inside the fence between a post with a bird's house and the nearest post with a jar, where the walk lets it stand, and looks at the fence
          const found = JSON.parse(await tab.evaluate(`(async () => {
            const { fenceOf, insideLine } = await import("/src/castle/outer/site/fence.ts");
            const { BOUNDS } = await import("/src/castle/walk/world.ts");
            const f = fenceOf();
            const out = [];
            for (const h of f.houses) {
              const j = [...f.jars].sort((a, b) => Math.hypot(a[0] - h[0], a[2] - h[2]) - Math.hypot(b[0] - h[0], b[2] - h[2]))[0];
              const m = [(h[0] + j[0]) / 2, (h[2] + j[2]) / 2];
              for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const p = [m[0] + dx * 4.5, m[1] + dz * 4.5];
                if (insideLine(f.line, p[0], p[1]) && insideLine(f.line, p[0] - dx * 3, p[1] - dz * 3) && p[0] > BOUNDS.x0 + 0.3 && p[0] < BOUNDS.x1 - 0.3 && p[1] > BOUNDS.z0 + 0.3 && p[1] < BOUNDS.z1 - 0.3) out.push({ at: p, yaw: Math.atan2(-dx, -dz), house: h, jar: j });
              }
            }
            // the west first: the open side, where no mountain stands near the camera
            return JSON.stringify(out.sort((a, b) => a.at[0] - b.at[0]));
          })()`));
          console.log(`posts ${JSON.stringify(found.slice(0, 6))}`);
          if (found.length > 0) tries = found.map((f) => [f.at[0], f.at[1], f.yaw]);
        }
        for (const [x, z, turned] of tries) {
          if (turned !== undefined) yaw = turned;
          put = await tab.evaluate(`window.__walk.put(${x}, ${z}, ${yaw}, ${v.pitch}, ${v.floor ?? 0})`);
          if (put === true) break;
        }
        await tab.evaluate(`window.__game?.set("camera", ${JSON.stringify(v.first ? "first" : "third")}); "ok"`);
        // the camera comes behind the hero, the grass of the place is grown
        await pause(3000);
        const where = await tab.evaluate(`JSON.stringify((({ x, z, yaw, floor }) => ({ x, z, yaw, floor }))(window.__walk.where())) + " camera " + JSON.stringify(window.__walk.camera())`);
        const file = `${DIR}${v.id}-${w}-${time}.png`;
        await tab.shoot(file);
        shot.push({ file, view: v, w, h, time });
        // the cost of the frame: the calls to draw and the triangles of the frames of two seconds (the median)
        const cost = process.env.COST === "0" ? null : await tab.measure(1500);
        say(put === true, `${v.id} ${w} ${time}: ${where}${cost ? ` draws ${cost.draws} tris ${cost.tris} worst ${cost.worst} ms` : ""}`);
      }
      for (const l of [...new Set(tab.lines)].slice(0, 8)) console.log(`console ${w} ${time}: ${l}`);
      await tab.close();
    }
  }

  // (WITH: frames shot by an earlier run that the sheet shows first, as [{ id, words }]: «before» beside «after». each is the frame of that view at the first size by day)
  for (const view of JSON.parse(process.env.WITH ?? "[]").reverse()) {
    VIEWS.unshift(view);
    shot.unshift({ file: `${DIR}${view.id}-${sizes[0][0]}-day.png`, view, w: sizes[0][0], h: sizes[0][1], time: "day" });
  }
  /* the sheet: every frame at its own size, with its name under it; the day and the night of a view side by side */
  if (process.env.SHEET !== "0" && shot.length > 0) {
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const figure = (s) => `<figure><img src="file://${s.file}" width="${s.w}" height="${s.h}"><figcaption>${esc(`${s.w}×${s.h}, ${s.time === "night" ? "ночь" : "день"}. ${s.view.words}`)}</figcaption></figure>`;
    const rows = [];
    for (const [w] of sizes) {
      const of = (v) => shot.filter((s) => s.w === w && s.view.id === v.id);
      // a view shot at both times is a row of its own; the views shot once are laid two in a row
      const single = [];
      for (const v of VIEWS) {
        const got = of(v);
        if (got.length > 1) rows.push(`<section>${got.map(figure).join("")}</section>`);
        else if (got.length === 1) single.push(got[0]);
      }
      for (let i = 0; i < single.length; i += 2) rows.push(`<section>${single.slice(i, i + 2).map(figure).join("")}</section>`);
    }
    const width = Math.max(...sizes.map(([w]) => w)) * 2 + 60;
    const title = process.env.TITLE ? process.env.TITLE : MODE === "asis" ? "Край мира как есть: четыре стороны (кадры из игры, камера за спиной героя)" : "Край мира: плетень, лист вида (кадры из игры, камера за спиной героя)";
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { margin: 16px; background: #1d1b2e; color: #eee; font: 18px/1.3 system-ui, sans-serif; width: ${width - 32}px; }
h1 { font-size: 24px; margin: 0 0 12px; } section { display: flex; gap: 16px; margin-bottom: 18px; align-items: flex-start; }
figure { margin: 0; } img { display: block; border: 1px solid #3b3760; } figcaption { margin-top: 4px; color: #d8d3f5; }
</style></head><body><h1>${title}</h1>${rows.join("\n")}</body></html>`;
    const name = MODE === "asis" ? "asis" : (process.env.SHEET_NAME ?? "look1");
    const page = `${DIR}${name}.html`;
    writeFileSync(page, html);
    const tab = await openTab(width, 800);
    await tab.goto(`file://${page}`, 2500);
    const high = (await tab.evaluate("document.documentElement.scrollHeight")) ?? 800;
    await tab.send("Emulation.setDeviceMetricsOverride", { width, height: high, deviceScaleFactor: 1, mobile: false });
    await pause(600);
    const s = await tab.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    writeFileSync(`${DIR}${name}.png`, Buffer.from(s.result.data, "base64"));
    console.log(`sheet ${DIR}${name}.png ${width}x${high}`);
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
