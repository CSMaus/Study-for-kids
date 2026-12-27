// what the old stump by the river does (src/castle/outer/site/stumpView.ts), shot in the game itself as sheets of motion: frames one after another, each with what the stump says of
// itself at that frame (window.__walk.stump(): its light, how far its slit is open, its mushrooms):
//   CDP_PORT=9398 node scripts/browser/stump-life.mjs            (TIMES=day,night; ONLY=breath,turn,open,close,spring,knock,peek,still,looks)
// all at 844x390, by day and by night. the frames are kept in shots/labyrinth-stump/life/, the sheet is shots/labyrinth-stump/life.png.
// starts its own headless shell by the common rules (browser.mjs) and stops it; needs the dev server on :1273
import { mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9398;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "labyrinth-stump";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
// SUB=own keeps the frames of a second look (the orchestrator's own check) apart from the first: shots/labyrinth-stump/own/
const OUT = `${DIR}${process.env.SUB ?? "life"}/`;
mkdirSync(OUT, { recursive: true });
limit(900000, "stump-life");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

const [W, H] = [844, 390];
const WEST = (Math.PI * 3) / 2;
const NORTH = Math.PI;
// the hero looks east (the camera of the child stands west of it): the push and the spring are seen from the side
const KNOCK_YAW = 4.8;
const SPRING_YAW = 4.45;
const times = ["day", "night"].filter((t) => (process.env.TIMES ?? "day,night").split(",").includes(t));
const wanted = process.env.ONLY ? process.env.ONLY.split(",") : null;
const want = (id) => !wanted || wanted.includes(id);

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
const camera = (tab, mode) => tab.evaluate(`window.__game?.set("camera", "${mode}"); "ok"`);
const stump = async (tab) => JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.stump())`));
const r2 = (v) => Math.round(v * 100) / 100;
const told = (s) => `свет ${r2(s.level)}, щель ${r2(s.open)}, грибы ${s.yaw.map(r2).join(" ")}${s.press.some((p) => p > 0) ? `, сжатие ${s.press.map(r2).join(" ")}` : ""}${s.crumbs ? `, труха ${s.crumbs}` : ""}${s.sparks ? `, искры ${s.sparks}` : ""}`;

/** the sheets: each a title and its frames */
const sheets = [];
/** `count` frames one after another, `every` ms apart (a frame takes its own time to be shot: the true time of each is written under it) */
async function frames(tab, id, time, title, count, every) {
  const list = [];
  const began = Date.now();
  for (let n = 0; n < count; n++) {
    const at = Date.now() - began;
    const state = await stump(tab);
    const file = `${OUT}${id}-${time}-${String(n).padStart(2, "0")}.png`;
    await tab.shoot(file);
    list.push({ file, words: `${n + 1}. ${(at / 1000).toFixed(2)} с: ${told(state)}`, state });
    const left = (n + 1) * every - (Date.now() - began);
    if (left > 0) await pause(left);
  }
  sheets.push({ title: `${title} (${time === "night" ? "ночь" : "день"})`, list });
  return list;
}
const single = async (tab, id, time, words) => {
  const file = `${OUT}${id}-${time}.png`;
  const state = await stump(tab);
  await tab.shoot(file);
  return { file, words: `${words}: ${told(state)}`, state };
};

try {
  for (const time of times) {
    const tab = await openTab(W, H, { mobile: true });
    say(await walk(tab, time === "night"), `${time}: the walk began`);

    if (want("looks")) {
      /* part A: the bark from the path and near, the mushrooms and the grass at the slit, the board with the watering can */
      const list = [];
      await camera(tab, "third");
      await put(tab, -9, -17.5, 4.85);
      await pause(3000);
      list.push(await single(tab, "look-path", time, "А3: кора с дорожки (−9; −17,5)"));
      await camera(tab, "first");
      say((await put(tab, -14.2, -20.9, 5.25, -0.05)) === true, `${time} looks: the hero is put north-east of the stump`);
      await pause(1500);
      list.push(await single(tab, "look-bark", time, "А3: кора вблизи, с северо-востока, щель закрыта"));
      say((await put(tab, -15.9, -14.6, 4.08, -0.3)) === true, `${time} looks: the hero is put by the mushrooms`);
      await pause(1500);
      list.push(await single(tab, "look-mushrooms", time, "А4: грибы вблизи с юго-востока"));
      say((await put(tab, -17.0, -15.1, NORTH, -0.3)) === true, `${time} looks: the hero is put before the board`);
      await pause(1500);
      list.push(await single(tab, "look-board", time, "А5, Г1: дощечка с лейкой вблизи, с юга"));
      say((await put(tab, -15.6, -13.4, 3.56, -0.12)) === true, `${time} looks: the hero is put four blocks from the board`);
      await pause(1500);
      list.push(await single(tab, "look-board-far", time, "Г1: дощечка с четырёх блоков, из глаз героя в (−15,6; −13,4)"));
      say((await put(tab, -14.3, -18.5, WEST, -0.3)) === true, `${time} looks: the hero is put by the slit`);
      await pause(2500);
      list.push(await single(tab, "look-grass", time, "А4: трава у открытой щели"));
      sheets.push({ title: `Часть А: вид (${time === "night" ? "ночь" : "день"})`, list });
      await put(tab, -9, -17.5, 4.85);
      await pause(2500);
    }

    if (want("breath")) {
      /* B1: the light breathes, four seconds a breath from the path (nine blocks away) */
      await camera(tab, "third");
      await put(tab, -9, -17.5, 4.85);
      await pause(3500);
      const far = await frames(tab, "breath-far", time, "Б1: дыхание света с дорожки, 9 блоков, вдох 4 с, кадр каждые 0,35 с", 12, 350);
      const levels = far.map((f) => f.state.level);
      say(Math.max(...levels) - Math.min(...levels) > 0.3, `${time} breath far: light from ${r2(Math.min(...levels))} to ${r2(Math.max(...levels))}`);
      await camera(tab, "first");
      await put(tab, -14.2, -20.9, 5.25, -0.05);
      await pause(1500);
      await frames(tab, "breath-near", time, "Б1: дыхание вблизи (4,5 блока от пня, щель закрыта), вдох 3 с, кадр каждые 0,27 с", 12, 270);
    }

    if (want("turn")) {
      /* B2: the mushrooms turn to the hero one after another */
      await camera(tab, "first");
      await put(tab, -9, -17.5, 4.85);
      // far from the stump the caps turn back to where they grew
      await pause(3500);
      say((await stump(tab)).yaw.every((y) => y === 0), `${time} turn: the caps are at rest before`);
      say((await put(tab, -15.9, -14.6, 4.08, -0.3)) === true, `${time} turn: the hero is put by the mushrooms`);
      const list = await frames(tab, "turn", time, "Б2: грибы поворачивают шляпки к герою по очереди (0,4 с каждый), кадр каждые 0,12 с", 12, 120);
      say(list[list.length - 1].state.yaw.every((y) => y !== 0), `${time} turn: caps ${list[list.length - 1].state.yaw.map(r2).join(" ")}`);
    }

    if (want("open")) {
      /* B3: the slit opens when the hero is three blocks before it */
      await camera(tab, "first");
      await put(tab, -9, -17.5, 4.85);
      await pause(2500);
      say((await stump(tab)).open === 0, `${time} open: shut before`);
      await put(tab, -13.2, -18.5, WEST, -0.05);
      await pause(900);
      await put(tab, -14.0, -18.5, WEST, -0.05);
      const list = await frames(tab, "open", time, "Б3: раскрытие щели за 1,2 с, корешки от середины к краям, кадр каждые 0,1 с", 12, 100);
      // (the game's own time runs a little behind the clock of this script while frames are shot: the last frame may be a moment before the end)
      await pause(400);
      const after = (await stump(tab)).open;
      say(list[list.length - 1].state.open >= 0.9 && after === 1, `${time} open: ${list.map((f) => r2(f.state.open)).join(" ")}, then ${after}`);
    }

    if (want("peek")) {
      /* B5: in the mouth of the open slit the key looks into it, in four languages */
      await camera(tab, "third");
      await put(tab, -14.2, -18.5, WEST);
      await pause(2000);
      await put(tab, -15.7, -18.5, WEST);
      await pause(2500);
      const list = [];
      for (const lang of ["en", "ru", "fr", "ko"]) {
        await tab.evaluate(`(async () => { await (await import("/src/i18n.ts")).default.changeLanguage("${lang}"); return "ok"; })()`);
        await pause(3300);
        const label = await tab.evaluate(`document.querySelector('[data-walk="go"]')?.textContent ?? null`);
        const id = await tab.evaluate(`document.querySelector('[data-walk="go"]')?.getAttribute("data-go") ?? null`);
        list.push(await single(tab, `peek-${lang}-key`, time, `Б5 ${lang}: подпись клавиши «${label}»`));
        // (27.12: the key in the mouth now takes the hero down into the burrow, the work of piece 2; it is not pressed here, or the hero would leave the world and the sheets after
        // this one would be shot elsewhere. the line of the key is read in the four languages)
        const why = label ? "" : ` | ${await tab.evaluate(`JSON.stringify({ where: (({ x, z, phase, place }) => ({ x, z, phase, place }))(window.__walk.where()), stump: window.__walk.stump(), say: document.querySelector('[data-part="say"]')?.textContent ?? null, state: document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state"), walk: [...document.querySelectorAll("[data-walk]")].map((e) => e.getAttribute("data-walk")) })`)}`;
        say(!!id && id.startsWith("walk.stump.") && !!label, `${time} key ${lang}: "${label}" (${id})${why}`);
      }
      await tab.evaluate(`(async () => { await (await import("/src/i18n.ts")).default.changeLanguage("en"); return "ok"; })()`);
      sheets.push({ title: `Б5: подпись клавиши в устье на четырёх языках, без нажатия (${time === "night" ? "ночь" : "день"})`, list });
    }

    if (want("nosit")) {
      /* step 3, item 5: by the bench that stands near the slit the key offers the seat only outside the three blocks before the slit; within them it offers nothing until the hero is in the mouth */
      const SIT = `document.querySelector('[data-walk="sit"]') !== null`;
      const GO = `document.querySelector('[data-walk="go"]')?.textContent ?? null`;
      await camera(tab, "third");
      const list = [];
      await put(tab, -12.9, -15.6, WEST);
      await pause(2500);
      const [sitFar, slitFar] = [await tab.evaluate(SIT), (await stump(tab)).open];
      list.push(await single(tab, "nosit-far", time, `В5: у скамейки дальше трёх блоков от щели (−12,9; −15,6): «Sit» ${sitFar ? "есть" : "нет"}`));
      await put(tab, -13.6, -17.9, WEST);
      await pause(2500);
      const [sitNear, goNear] = [await tab.evaluate(SIT), await tab.evaluate(GO)];
      list.push(await single(tab, "nosit-near", time, `В5: у той же скамейки в трёх блоках перед щелью (−13,6; −17,9): «Sit» ${sitNear ? "есть" : "нет"}, подпись клавиши ${goNear === null ? "нет" : `«${goNear}»`}`));
      await put(tab, -15.7, -18.5, WEST);
      await pause(2500);
      const [sitMouth, goMouth] = [await tab.evaluate(SIT), await tab.evaluate(GO)];
      list.push(await single(tab, "nosit-mouth", time, `В5: в устье (−15,7; −18,5): «Sit» ${sitMouth ? "есть" : "нет"}, подпись клавиши «${goMouth}»`));
      sheets.push({ title: `В5: у щели клавиша не предлагает скамейку (${time === "night" ? "ночь" : "день"})`, list });
      say(sitFar === true && sitNear === false && goNear === null && sitMouth === false && !!goMouth, `${time} nosit: far sit ${sitFar} (slit ${slitFar}), near sit ${sitNear} key ${goNear}, mouth sit ${sitMouth} key "${goMouth}"`);
    }

    if (want("knock")) {
      /* B4: a push of the body against the trunk: crumbs of bark, the light flinches */
      // seen from the side, with the child's usual camera behind the hero: the hero looks east along the south side of the trunk, the camera stands west of it, outside the trunk
      await camera(tab, "third");
      await put(tab, -14.5, -21, KNOCK_YAW, -0.12);
      await pause(2500);
      // the hero is put against the north side of the trunk (z -20), as near as the walk lets a body stand: the crumbs fall on the open grass north of it
      let stood = false;
      for (const z of [-20.3, -20.32, -20.34, -20.36, -20.38]) {
        for (const x of [-18.0, -18.3, -17.7, -18.6]) {
          stood = stood || (await put(tab, x, z, KNOCK_YAW, -0.12)) === true;
          if (stood) break;
        }
        if (stood) break;
      }
      console.log(`knock: the hero stands at ${await tab.evaluate(`JSON.stringify((({ x, z }) => ({ x, z }))(window.__walk.where()))`)}`);
      const list = await frames(tab, "knock", time, "Г2, В4: толчок в ствол с севера, вид сбоку, камера за спиной героя снаружи ствола: 9 крошек 0,12–0,18 блока летят дугой и лежат секунду, свет вздрагивает; кадр каждые 0,18 с", 12, 180);
      const cam = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.camera())`));
      say(stood && list.some((f) => f.state.crumbs > 0), `${time} knock: stood ${stood}, crumbs ${list.map((f) => f.state.crumbs).join(" ")}`);
      say(cam.mode === "third" && cam.heroShown === true, `${time} knock: the camera is behind the hero, ${r2(cam.distance)} blocks from it (${JSON.stringify(cam)})`);
    }

    if (want("spring")) {
      /* B4: a mushroom springs under the hero's foot */
      // seen from the side: the hero looks east, the camera stands west of it, the stump is on the left
      await camera(tab, "third");
      await put(tab, -16.9, -14.9, SPRING_YAW, -0.2);
      await pause(3000);
      const stood = await put(tab, -17.2, -15.88, SPRING_YAW, -0.2);
      const list = await frames(tab, "spring", time, "Б4: гриб пружинит под ногой (0,3 с), вид сбоку; кадр каждые 0,06 с", 12, 60);
      say(stood === true && list.some((f) => f.state.press.some((p) => p > 0)), `${time} spring: stood ${stood}, press ${list.map((f) => r2(Math.max(...f.state.press))).join(" ")}`);
    }

    if (want("close")) {
      /* B3: the slit closes when the hero is more than eight blocks away */
      await camera(tab, "first");
      await put(tab, -14.4, -18.5, WEST);
      await pause(1800);
      say((await stump(tab)).open === 1, `${time} close: open before`);
      await put(tab, -9.6, -18.9, 4.76, 0.02);
      const list = await frames(tab, "close", time, "Б3: закрытие за 1,5 с, герой ушёл на дорожку (8,4 блока), кадр каждые 0,145 с", 12, 145);
      say(list[list.length - 1].state.open === 0, `${time} close: ${list.map((f) => r2(f.state.open)).join(" ")}`);
    }
    for (const l of [...new Set(tab.lines)].slice(0, 8)) console.log(`console ${time}: ${l}`);
    await tab.close();

    if (want("still")) {
      /* B7: with less motion the light is even, the slit opens at once, the mushrooms stand */
      const calm = await openTab(W, H, { mobile: true, reduced: true });
      say(await walk(calm, time === "night"), `${time} less motion: the walk began`);
      await camera(calm, "first");
      await put(calm, -9, -17.5, 4.85);
      await pause(1500);
      const list = [await single(calm, "still-far", time, "Б7 «меньше движения»: с дорожки")];
      await put(calm, -14.0, -18.5, WEST, -0.05);
      await pause(200);
      list.push(await single(calm, "still-open", time, "Б7: через 0,2 с после подхода щель уже открыта"));
      await pause(1300);
      list.push(await single(calm, "still-later", time, "Б7: ещё через 1,3 с свет тот же, грибы не повернулись"));
      await put(calm, -9.6, -18.9, 4.76, 0.02);
      await pause(200);
      list.push(await single(calm, "still-shut", time, "Б7: отошёл на 8,4 блока, щель закрыта сразу"));
      sheets.push({ title: `Б7: «меньше движения» (${time === "night" ? "ночь" : "день"})`, list });
      const [far, open, later, shut] = list.map((f) => f.state);
      say(far.level === 0.8 && open.open === 1 && later.level === 0.8 && later.yaw.every((y) => y === 0) && shut.open === 0, `${time} less motion: light ${far.level}/${later.level}, open ${open.open}, caps ${later.yaw.join(" ")}, shut ${shut.open}`);
      await calm.close();
    }
  }

  /* the sheet: every run of frames in rows of six, each frame at half its size, with what the stump said of itself under it */
  if (sheets.length > 0 && process.env.SHEET !== "0") {
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const [fw, fh] = [W / 2, H / 2];
    const body = sheets.map((s) => `<h2>${esc(s.title)}</h2><section>${s.list.map((f) => `<figure><img src="file://${f.file}" width="${fw}" height="${fh}"><figcaption>${esc(f.words)}</figcaption></figure>`).join("")}</section>`).join("\n");
    const width = 6 * (fw + 10) + 32;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { margin: 16px; background: #1d1b2e; color: #eee; font: 12px/1.25 system-ui, sans-serif; width: ${width - 32}px; }
h1 { font-size: 22px; margin: 0 0 10px; } h2 { font-size: 16px; margin: 14px 0 6px; color: #ffe2a8; }
section { display: flex; flex-wrap: wrap; gap: 10px; } figure { margin: 0; width: ${fw}px; } img { display: block; border: 1px solid #3b3760; } figcaption { margin-top: 3px; color: #d8d3f5; }
</style></head><body><h1>Пень у речки: листы движения (кадры из игры 844×390, под каждым кадром время и то, что пень сообщает о себе)</h1>${body}</body></html>`;
    // SHEET_NAME: the orchestrator's own sheet beside the agent's (own-life)
    const sheetName = process.env.SHEET_NAME ?? "life";
    const page = `${DIR}${sheetName}.html`;
    writeFileSync(page, html);
    const tab = await openTab(width, 800);
    await tab.goto(`file://${page}`, 3000);
    const high = (await tab.evaluate("document.documentElement.scrollHeight")) ?? 800;
    await tab.send("Emulation.setDeviceMetricsOverride", { width, height: high, deviceScaleFactor: 1, mobile: false });
    await pause(800);
    const s = await tab.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    writeFileSync(`${DIR}${sheetName}.png`, Buffer.from(s.result.data, "base64"));
    console.log(`sheet ${DIR}${sheetName}.png ${width}x${high}`);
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
