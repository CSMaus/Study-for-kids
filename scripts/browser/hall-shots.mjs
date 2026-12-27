// the hall of the burrow under the old stump (.local/labyrinth/v2/pieces/03-hall.md), seen in the game itself:
//   CDP_PORT=9399 node scripts/browser/hall-shots.mjs      (ONLY=look,detail,motion,still,cost; SIZES=844,1280; TIMES=day,night)
// look: the sheet shots/labyrinth-hall/look1.png (LOOK=look2 names another): from the platform, from the near bank, from the water along the river; both sizes; day and night above.
// detail (844x390, day): a wall near, the two banks, the river from its edge, the hero in the water, the stair and the platform, the root one goes up by, the vault.
// motion (844x390): six frames half a second apart of the river and of the vault, one sheet motion1.png. still: the same with less motion, two frames 1.5 s apart, and whether they differ.
// cost (844x390, the processor slowed 4 times): the calls to draw and the triangles of a frame, the work of the page in a frame (every callback of requestAnimationFrame is timed).
// frames: shots/labyrinth-hall/frames/. starts its own headless shell by the common rules (browser.mjs) and stops it; needs the dev server on :1273
import { mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9399;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "labyrinth-hall";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
const OUT = `${DIR}frames/`;
mkdirSync(OUT, { recursive: true });
limit(900000, "hall-shots");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

const [SOUTH, EAST, NORTH, WEST] = [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2];
const sizes = [[844, 390, true], [1280, 800, false]].filter(([w]) => !process.env.SIZES || process.env.SIZES.split(",").includes(String(w)));
const times = ["day", "night"].filter((t) => (process.env.TIMES ?? "day,night").split(",").includes(t));
const wanted = process.env.ONLY ? process.env.ONLY.split(",") : null;
const want = (id) => !wanted || wanted.includes(id);
const LOOK = process.env.LOOK ?? "look1";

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
  if (!ok) console.log(`no walk: state ${await tab.evaluate(STATE)}; ${[...new Set(tab.lines)].slice(0, 12).join(" || ")}`);
  await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
  await pause(2500);
  return ok;
}

let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
const put = (tab, x, z, yaw, pitch = 0, floor = 0) => tab.evaluate(`window.__walk.put(${x}, ${z}, ${yaw}, ${pitch}, ${floor})`);
const GO = `document.querySelector('[data-walk="go"]')`;
/** the hero goes down by the slit of the stump; true when it stands in the hall */
async function goDown(tab) {
  await put(tab, -14.2, -18.5, WEST);
  await pause(2000);
  await put(tab, -15.7, -18.5, WEST);
  await until(tab, `${GO} !== null`, 6000);
  await tab.evaluate(`${GO}?.click(); "ok"`);
  const down = await until(tab, `window.__walk.where().place === "hall" && window.__walk.where().phase === "walk" && !window.__walk.busy()?.travelling`, 20000);
  await pause(1800);
  return down;
}
/** a tab with the hero down in the hall */
async function hallTab(w, h, mobile, night, o = {}) {
  const tab = await openTab(w, h, { mobile, ...o });
  if (o.script) await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: o.script });
  say(await walk(tab, night), `${w} ${night ? "night" : "day"}: the walk began`);
  say(await goDown(tab), `${w} ${night ? "night" : "day"}: down in the hall`);
  return tab;
}
const notes = (tab, tag) => {
  for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools")).slice(0, 10)) console.log(`console ${tag}: ${l}`);
};

/** the three points of the sheet of the look: where the hero is put (none: where it came in), and what the frame is */
const POINTS = [
  { id: "platform", at: null, words: "с площадки входа, как вошёл" },
  { id: "bank", at: [11.6, 11, WEST, -0.06, 1], words: "со своего берега на запад: луч, лестница, площадка" },
  { id: "water", at: [10.2, 6.2, WEST, 0.05, -2.5], words: "от воды у отмели вдоль речки на запад" },
];
const DETAILS = [
  { id: "wall", at: [-3, -8.5, NORTH, 0.22, 0], words: "северная стена вблизи: корни, жила кристалла, налёт у пола" },
  { id: "wall-west", at: [-10, -7.5, WEST, 0.1, 0], words: "западная стена над водой: жила, блики" },
  { id: "bank-near", at: [12.5, 11, WEST, -0.5, 1], words: "пол своего берега: мох, следы, камешки" },
  { id: "bank-far", at: [-3, -8, EAST, -0.5, 0], words: "пол того берега" },
  { id: "river", at: [-1, 9.7, NORTH, -0.3, 1], words: "речка с края своего берега" },
  { id: "swim", at: [-1, 3, EAST, -0.3, -3], words: "герой в воде (идёт по пояс)" },
  { id: "stair", at: [10.5, 10.2, 4.4, 0.16, 1], words: "лестница, площадка и корень-выход с берега" },
  { id: "root", at: [-11.6, 10.4, 5.4, 0.12, 9], words: "корень-выход на площадке" },
  { id: "cushion", at: [-6.5, 9.5, SOUTH, -0.2, 1], words: "мох под лестницей и бок лестницы (камера над речкой)" },
  { id: "vault", at: [0, -8, SOUTH, 0.75, 0], words: "свод над речкой с того берега" },
  { id: "far-view", at: [8, -10, 5.6, 0.05, 0], words: "с того берега на площадку и лестницу" },
];

/** the sheet of the things (ONLY=things; the sheet is look2.png): 844×390 by day and by night, and the first look at 1280×800 by day */
const THINGS = [
  { id: "t-first", at: null, words: "с площадки, первый взгляд: доски в луче, жерди через речку", wide: true },
  { id: "t-boards", at: [3.2, 9.9, EAST, -0.42, 1], words: "доски вблизи: числа, зарубки по клеткам" },
  { id: "t-boards-side", at: [9, 9.6, 0.5, -0.5, 1.6], words: "доски сбоку, с досок: кто на ком лежит" },
  { id: "t-poles", at: [1.3, 9.5, NORTH + 0.22, -0.5, 1], words: "жерди и семь пар пазов сверху с берега (герой сбоку)" },
  { id: "t-seven", at: [0, 10.6, WEST, -0.1, 1], words: "столбик с «7» у первого паза, с берега (герой сбоку)" },
  { id: "t-mushroom", at: [5.2, -7.6, NORTH - 0.12, 0.1, 0], words: "гриб-фонарь и арка из двух корней" },
  { id: "t-ledge", at: [-12.8, 9.6, NORTH - 0.38, -0.12, 9], words: "уступ с сундуком с площадки" },
  { id: "t-wade", at: [7, 3, NORTH, -0.5, -3], words: "герой в речке: идёт по пояс" },
];

const look = [];
const detail = [];
const motion = [];
const things = [];
try {
  if (wanted?.includes("things")) {
    for (const [w, h, mobile, time] of [[844, 390, true, "day"], [844, 390, true, "night"], [1280, 800, false, "day"]]) {
      const tag = `${w}-${time}`;
      const tab = await hallTab(w, h, mobile, time === "night");
      for (const p of THINGS.filter((p) => w === 844 || p.wide)) {
        if (p.at) {
          say((await put(tab, ...p.at)) === true, `${tag}: put for ${p.id}`);
          await pause(2200);
        }
        const file = `${OUT}${p.id}-${tag}.png`;
        await tab.shoot(file);
        things.push({ file, words: `${w}×${h}, ${time === "night" ? "ночь наверху" : "день наверху"}: ${p.words}` });
      }
      notes(tab, tag);
      await tab.close();
    }
  }

  if (wanted?.includes("dust")) {
    const tab = await hallTab(844, 390, true, false);
    await put(tab, 5.2, 10, EAST, 0.1, 1.3);
    await pause(2200);
    const list = [];
    const began = Date.now();
    for (let n = 0; n < 6; n++) {
      const file = `${OUT}dust-${String(n).padStart(2, "0")}.png`;
      await tab.shoot(file);
      list.push({ file, words: `${n + 1}. ${((Date.now() - began) / 1000).toFixed(2)} с` });
      await pause(Math.max(0, (n + 1) * 1000 - (Date.now() - began)));
    }
    motion.push({ title: "Пылинки в луче над досками: опускаются; кадр каждую секунду", list });
    notes(tab, "dust");
    await tab.close();
  }
  if (want("look") || want("detail")) {
    for (const [w, h, mobile] of sizes) {
      for (const time of times) {
        const tag = `${w}-${time}`;
        const tab = await hallTab(w, h, mobile, time === "night");
        if (want("look")) {
          for (const p of POINTS) {
            if (p.at) {
              say((await put(tab, ...p.at)) === true, `${tag}: put for ${p.id}`);
              await pause(2200);
            }
            const file = `${OUT}${p.id}-${tag}.png`;
            await tab.shoot(file);
            look.push({ file, words: `${w}×${h}, ${time === "night" ? "ночь наверху" : "день наверху"}: ${p.words}` });
          }
        }
        if (want("detail") && w === 844 && time === "day") {
          for (const p of DETAILS) {
            say((await put(tab, ...p.at)) === true, `${tag}: put for ${p.id}`);
            await pause(2200);
            const file = `${OUT}${p.id}-${tag}.png`;
            await tab.shoot(file);
            detail.push({ file, words: p.words });
          }
        }
        notes(tab, tag);
        await tab.close();
      }
    }
  }

  const frames = async (tab, id, title, count, every) => {
    const list = [];
    const began = Date.now();
    for (let n = 0; n < count; n++) {
      const t = Date.now() - began;
      const file = `${OUT}${id}-${String(n).padStart(2, "0")}.png`;
      const bytes = await tab.shoot(file);
      list.push({ file, words: `${n + 1}. ${(t / 1000).toFixed(2)} с`, bytes });
      const left = (n + 1) * every - (Date.now() - began);
      if (left > 0) await pause(left);
    }
    motion.push({ title, list });
    return list;
  };
  if (want("motion")) {
    const tab = await hallTab(844, 390, true, false);
    await put(tab, -1, 9.7, NORTH, -0.3, 1);
    await pause(2200);
    await frames(tab, "flow", "Речка с края своего берега: нити течения идут на восток (вправо); кадр каждые 0,5 с", 6, 500);
    await put(tab, 0, -8, SOUTH, 0.75, 0);
    await pause(2200);
    await frames(tab, "glints", "Свод над речкой с того берега (взгляд на юг и вверх, восток слева): сетка бликов плывёт на запад (вправо); кадр каждые 0,5 с", 6, 500);
    await put(tab, -10, -7.5, WEST, 0.1, 0);
    await pause(2200);
    await frames(tab, "wall-glints", "Западная стена над водой: блики и свет жилы; кадр каждые 0,5 с", 6, 500);
    notes(tab, "motion");
    await tab.close();
  }
  if (want("still")) {
    const tab = await hallTab(844, 390, true, false, { reduced: true });
    await put(tab, -1, 9.7, NORTH, -0.3, 1);
    await pause(2500);
    const river = await frames(tab, "still-flow", "«Меньше движения», речка: два кадра через 1,5 с", 2, 1500);
    await put(tab, 0, -8, SOUTH, 0.75, 0);
    await pause(2500);
    const vault = await frames(tab, "still-glints", "«Меньше движения», свод: два кадра через 1,5 с", 2, 1500);
    console.log(`still: river frames ${river[0].bytes.equals(river[1].bytes) ? "the same" : "differ"}, vault frames ${vault[0].bytes.equals(vault[1].bytes) ? "the same" : "differ"}`);
    notes(tab, "still");
    await tab.close();
  }

  if (want("cost")) {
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
    const tab = await hallTab(844, 390, true, false, { script: wrap });
    const rows = [];
    for (const p of [POINTS[0], POINTS[2], DETAILS.at(-1)]) {
      if (p.at) await put(tab, ...p.at);
      await pause(2500);
      await tab.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await pause(1500);
      const from = await tab.evaluate(`performance.now()`);
      const drawn = await tab.measure(5000);
      const work = JSON.parse(await tab.evaluate(`(() => {
        const f = window.__cost.frames.filter((x) => x[0] >= ${from}).map((x) => x[1]).sort((a, b) => a - b);
        const q = (k) => (f.length ? Math.round(f[Math.min(f.length - 1, Math.floor(f.length * k))] * 100) / 100 : 0);
        return JSON.stringify({ frames: f.length, p50: q(0.5), p95: q(0.95), worst: q(1) });
      })()`));
      await tab.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      rows.push({ view: p.id, ...drawn, work });
      console.log(`cost ${p.id} x4: calls ${drawn.draws} (most ${drawn.maxDraws}), triangles ${drawn.tris} (most ${drawn.maxTris}); work of a frame p50 ${work.p50} ms, p95 ${work.p95}, worst ${work.worst}; gap mean ${drawn.mean} ms, worst ${drawn.worst}, over 50 ms: ${drawn.slow}; ${drawn.frames} frames`);
    }
    writeFileSync(`${DIR}${process.env.COST ?? "cost1"}.json`, JSON.stringify(rows, null, 1));
    notes(tab, "cost");
    await tab.close();
  }

  /* the sheets */
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const sheet = async (name, heading, groups, fw, fh, across) => {
    const body = groups.map((g) => `${g.title ? `<h2>${esc(g.title)}</h2>` : ""}<section>${g.list.map((f) => `<figure><img src="file://${f.file}" width="${fw}" height="${fh(f)}"><figcaption>${esc(f.words)}</figcaption></figure>`).join("")}</section>`).join("\n");
    const width = across * (fw + 10) + 32;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { margin: 16px; background: #1d1b2e; color: #eee; font: 12px/1.25 system-ui, sans-serif; width: ${width - 32}px; }
h1 { font-size: 22px; margin: 0 0 10px; } h2 { font-size: 16px; margin: 14px 0 6px; color: #ffe2a8; }
section { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; } figure { margin: 0; width: ${fw}px; } img { display: block; border: 1px solid #3b3760; } figcaption { margin-top: 3px; color: #d8d3f5; }
</style></head><body><h1>${esc(heading)}</h1>${body}</body></html>`;
    const page = `${DIR}${name}.html`;
    writeFileSync(page, html);
    const tab = await openTab(width, 800);
    await tab.goto(`file://${page}`, 3000);
    const high = (await tab.evaluate("document.documentElement.scrollHeight")) ?? 800;
    await tab.send("Emulation.setDeviceMetricsOverride", { width, height: high, deviceScaleFactor: 1, mobile: false });
    await pause(800);
    const s = await tab.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    writeFileSync(`${DIR}${name}.png`, Buffer.from(s.result.data, "base64"));
    console.log(`sheet ${DIR}${name}.png ${width}x${high}`);
    await tab.close();
  };
  const tall = (f) => (f.file.includes("-1280-") ? 350 : 259);
  if (look.length > 0) {
    const groups = sizes.flatMap(([w, h]) => times.map((time) => ({ title: `${w}×${h}, ${time === "night" ? "ночь наверху (луч серебряный, вдвое слабее)" : "день наверху (луч золотой)"}`, list: look.filter((f) => f.file.endsWith(`-${w}-${time}.png`)) })));
    await sheet(LOOK, "Зал с речкой под старым пнём, заход 1: оболочка и вода (кадры из игры)", groups, 560, tall, 3);
  }
  if (things.length > 0) {
    const groups = [["844-day", "844×390, день наверху"], ["844-night", "844×390, ночь наверху"], ["1280-day", "1280×800, день наверху"]].map(([tag, title]) => ({ title, list: things.filter((f) => f.file.endsWith(`-${tag}.png`)) }));
    await sheet("look2", "Зал с речкой, шаг 2а: вещи (кадры из игры)", groups, 560, tall, 3);
  }
  if (detail.length > 0) await sheet(`${LOOK}-detail`, "Зал с речкой: стены, берега, вода, корень вблизи (844×390, день наверху)", [{ title: "", list: detail }], 560, tall, 3);
  if (motion.length > 0) await sheet(process.env.MOTION ?? "motion1", "Зал с речкой: листы движения (844×390)", motion, 422, () => 195, 6);
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await own?.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
