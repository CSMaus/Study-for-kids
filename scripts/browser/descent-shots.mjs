// the way down under the old stump (.local/labyrinth/v2/pieces/02-descent.md, step 1: the way works), gone in the game itself:
//   CDP_PORT=9399 node scripts/browser/descent-shots.mjs            (SIZES=844,1280; TIMES=day,night; ONLY=pass,motion,reload; SHEET=0 leaves the sheets out)
// for each size (844x390, 1280x800): at the open slit the line of the key in four languages; the key is pressed and the hero is in the hall on the platform, looking north; the stair,
// the near bank, the river (walked into with the keys, swum to the shoal, walked out by its steps), the root with its line in four languages, the key pressed and the hero up at the stump.
// the sheet of motion (844x390): down the stair, and off its side onto the bank, 12 frames each, seen from the side. the reload: a page reloaded under the ground begins above at the stump.
// frames: shots/labyrinth-descent/frames/, sheets: shots/labyrinth-descent/pass.png and motion.png.
// starts its own headless shell by the common rules (browser.mjs) and stops it; needs the dev server on :1273
import { mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9399;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "labyrinth-descent";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
const OUT = `${DIR}${process.env.SUB ?? "frames"}/`;
mkdirSync(OUT, { recursive: true });
limit(900000, "descent-shots");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

const [SOUTH, EAST, NORTH, WEST] = [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2];
const LANGS = ["en", "ru", "fr", "ko"];
const sizes = [[844, 390, true], [1280, 800, false]].filter(([w]) => !process.env.SIZES || process.env.SIZES.split(",").includes(String(w)));
const times = ["day", "night"].filter((t) => (process.env.TIMES ?? "day").split(",").includes(t));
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
/** the game is opened and the walk begun from its menu, as a child begins it; `seed` first stores a built castle (a reload that is checked leaves what is kept as it is) */
async function walk(tab, night, seed = true) {
  const url = `/castle${night ? "?night=1" : ""}`;
  await tab.goto(url, 3000);
  if (seed) {
    await tab.evaluate(SEED);
    await tab.goto(url, 3000);
  }
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: 2, y: 2, button: "left", clickCount: 1 });
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  const ok = await until(tab, `window.__walk && window.__walk.where().phase === "walk"`, 30000);
  // a walk that did not begin says why: the state of the game and what the page wrote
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
const r2 = (v) => Math.round(v * 100) / 100;
const put = (tab, x, z, yaw, pitch = 0, floor = 0) => tab.evaluate(`window.__walk.put(${x}, ${z}, ${yaw}, ${pitch}, ${floor})`);
const where = async (tab) => JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.where())`));
const told = (p) => `${p.place} (${r2(p.x)}; ${r2(p.z)}) пол ${r2(p.floor)} взгляд ${r2(p.yaw)}`;
const language = (tab, lang) => tab.evaluate(`(async () => { await (await import("/src/i18n.ts")).default.changeLanguage("${lang}"); return "ok"; })()`);
const GO = `document.querySelector('[data-walk="go"]')`;
const keyLine = async (tab) => ({ label: await tab.evaluate(`${GO}?.textContent ?? null`), id: await tab.evaluate(`${GO}?.getAttribute("data-go") ?? null`) });
const mapName = (tab) => tab.evaluate(`[...document.querySelectorAll('[data-slot="mini-map"]')].map((e) => e.textContent).filter(Boolean).join(" | ")`);
const KEYS = { w: ["KeyW", 87], a: ["KeyA", 65], s: ["KeyS", 83], d: ["KeyD", 68] };
const key = (tab, k, down) => tab.send("Input.dispatchKeyEvent", { type: down ? "keyDown" : "keyUp", key: k, code: KEYS[k][0], windowsVirtualKeyCode: KEYS[k][1] });
/** a key of the walk is held for a while */
const hold = async (tab, k, ms) => {
  await key(tab, k, true);
  await pause(ms);
  await key(tab, k, false);
};
/** the hero goes down by the slit of the stump: put before it, then in its mouth, and the key is pressed; true when it stands in the hall */
async function goDown(tab) {
  await put(tab, -14.2, -18.5, WEST);
  await pause(2000);
  await put(tab, -15.7, -18.5, WEST);
  await until(tab, `${GO} !== null`, 6000);
  await tab.evaluate(`${GO}?.click(); "ok"`);
  return until(tab, `window.__walk.where().place === "hall" && window.__walk.where().phase === "walk" && !window.__walk.busy()?.travelling`, 20000);
}

const pass = [];
const motion = [];
const shoot = async (tab, id, words, list = pass) => {
  const file = `${OUT}${id}.png`;
  await tab.shoot(file);
  list.push({ file, words });
  return file;
};

try {
  for (const [w, h, mobile] of sizes) {
    for (const time of times) {
      if (!want("pass")) continue;
      const tag = `${w}-${time}`;
      const tab = await openTab(w, h, { mobile });
      say(await walk(tab, time === "night"), `${tag}: the walk began`);

      /* at the open slit: the line of the key in four languages */
      await put(tab, -14.2, -18.5, WEST);
      await pause(2000);
      await put(tab, -15.7, -18.5, WEST);
      await pause(2500);
      for (const lang of LANGS) {
        await language(tab, lang);
        await pause(1200);
        const k = await keyLine(tab);
        say(k.id === "walk.stump.down" && !!k.label, `${tag} slit ${lang}: key "${k.label}" (${k.id})`);
        await shoot(tab, `slit-${lang}-${tag}`, `${w}×${h} ${time}, у щели до нажатия, ${lang}: «${k.label}»`);
      }
      await language(tab, "en");
      await pause(600);

      /* the key is pressed: the hero stands on the platform of the hall, looking north */
      const before = Date.now();
      await tab.evaluate(`${GO}?.click(); "ok"`);
      await pause(350);
      await shoot(tab, `passage-${tag}`, `${w}×${h} ${time}, 0,35 с после нажатия: экран прохода`);
      const down = await until(tab, `window.__walk.where().place === "hall" && window.__walk.where().phase === "walk" && !window.__walk.busy()?.travelling`, 20000);
      const took = Date.now() - before;
      await pause(1500);
      const at = await where(tab);
      say(down && at.place === "hall" && Math.abs(at.floor - 9) < 0.01 && at.yaw > EAST && at.yaw < NORTH && at.pitch < -0.3, `${tag} down in ${took} ms: ${told(at)}, взгляд вниз ${r2(at.pitch)}`);
      const name = await mapName(tab);
      say(/Burrow/.test(name ?? ""), `${tag} the small map names the place: "${name}"`);
      await shoot(tab, `platform-${tag}`, `${w}×${h} ${time}, сразу после входа: угол площадки, взгляд на северо-восток и вниз; карта «${name}»`);
      for (const lang of LANGS.slice(1)) {
        await language(tab, lang);
        await pause(900);
        console.log(`${tag} map ${lang}: "${await mapName(tab)}"`);
      }
      await language(tab, "en");

      /* the stair, the near bank */
      say((await put(tab, -4.5, 12, EAST, -0.25, 6.5)) === true, `${tag}: the hero is put on the fifth tread of the stair`);
      await pause(2200);
      await shoot(tab, `stair-${tag}`, `${w}×${h} ${time}, лестница: герой на пятой ступени (−4,5; 12), взгляд на восток`);
      say((await put(tab, 10, 10, 4.3, -0.05, 1)) === true, `${tag}: the hero is put on the near bank`);
      await pause(2200);
      await shoot(tab, `bank-${tag}`, `${w}×${h} ${time}, свой берег (10; 10), взгляд на запад: лестница и площадка`);

      /* into the river with the keys, east to the shoal, out by its steps */
      await put(tab, 2, 9.6, NORTH, -0.15, 1);
      await pause(800);
      await hold(tab, "w", 900);
      await pause(900);
      const wet = await where(tab);
      const swimCam = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.camera())`));
      say(wet.floor < -2 && wet.z < 9 && swimCam.mode === "third" && swimCam.heroShown, `${tag} walked off the bank into the river: ${told(wet)}, camera ${swimCam.mode} ${r2(swimCam.distance)}`);
      await shoot(tab, `river-${tag}`, `${w}×${h} ${time}, герой в речке: вошёл с берега клавишей, пол ${r2(wet.floor)}`);
      // (the camera comes round behind the hero as it goes: the look is set east again every third of a second, so the way is straight)
      await key(tab, "w", true);
      for (let n = 0; n < 24; n++) {
        await tab.evaluate(`window.__walk.turn(${EAST}, -0.15); "ok"`);
        await pause(300);
      }
      await key(tab, "w", false);
      const shoal = await where(tab);
      console.log(`${tag} swum east: ${told(shoal)}`);
      say(shoal.x > 9 && shoal.floor > -3, `${tag} came onto the shoal by swimming east: ${told(shoal)}`);
      await tab.evaluate(`window.__walk.turn(${SOUTH}, -0.2); "ok"`);
      await pause(1500);
      await shoot(tab, `shoal-${tag}`, `${w}×${h} ${time}, отмель у восточной стены (приплыл клавишей), взгляд на юг: ступени на свой берег`);
      await hold(tab, "w", 2600);
      const out = await where(tab);
      say(Math.abs(out.floor - 1) < 0.01 && out.z > 9 && out.rescued === 0, `${tag} out of the water by the steps of the shoal with the keys: ${told(out)}, put back ${out.rescued} times`);
      await pause(800);
      await shoot(tab, `out-${tag}`, `${w}×${h} ${time}, вышел из воды по ступеням на свой берег: (${r2(out.x)}; ${r2(out.z)}) пол ${r2(out.floor)}`);

      /* the root: its line in four languages, the key, the hero up at the stump looking east */
      say((await put(tab, -13.6, 12.2, WEST, -0.1, 9)) === true, `${tag}: the hero is put at the root`);
      await pause(2200);
      for (const lang of LANGS) {
        await language(tab, lang);
        await pause(1200);
        const k = await keyLine(tab);
        say(k.id === "walk.burrow.up" && !!k.label, `${tag} root ${lang}: key "${k.label}" (${k.id})`);
        await shoot(tab, `root-${lang}-${tag}`, `${w}×${h} ${time}, у корня на площадке, ${lang}: «${k.label}»`);
      }
      await language(tab, "en");
      await pause(600);
      await tab.evaluate(`${GO}?.click(); "ok"`);
      const up = await until(tab, `window.__walk.where().place === "world" && window.__walk.where().phase === "walk" && !window.__walk.busy()?.travelling`, 20000);
      await pause(2500);
      const top = await where(tab);
      const cam = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.camera())`));
      say(up && Math.abs(top.yaw - EAST) < 0.01 && Math.hypot(top.x + 13.9, top.z + 18.5) < 0.6 && cam.mode === "third", `${tag} up at the stump: ${told(top)}, camera ${cam.mode}`);
      await shoot(tab, `up-${tag}`, `${w}×${h} ${time}, выход наверх: герой в 2,6 блока перед щелью лицом на восток (камера за спиной, со стороны пня)`);
      // the way back: the hero turns round to the stump, and in the mouth of the slit the key is there again
      await put(tab, -15.7, -18.5, WEST);
      await pause(2200);
      const again = await keyLine(tab);
      say(again.id === "walk.stump.down", `${tag} back in the mouth of the slit the key is there again: "${again.label}"`);
      await shoot(tab, `again-${tag}`, `${w}×${h} ${time}, снова в устье щели: «${again.label}»`);
      for (const l of [...new Set(tab.lines)].slice(0, 10)) console.log(`console ${tag}: ${l}`);
      await tab.close();
    }
  }

  if (want("motion")) {
    /* the sheet of motion, 844x390: down the stair seen from the side (the camera north of the hero, over the bank), and off the side of the stair onto the bank */
    const tab = await openTab(844, 390, { mobile: true });
    say(await walk(tab, false), `motion: the walk began`);
    say(await goDown(tab), `motion: down in the hall`);
    await pause(1200);
    const frames = async (id, title, count, every, during) => {
      const list = [];
      const began = Date.now();
      const doing = during();
      for (let n = 0; n < count; n++) {
        const t = Date.now() - began;
        const p = await where(tab);
        const file = `${OUT}${id}-${String(n).padStart(2, "0")}.png`;
        await tab.shoot(file);
        list.push({ file, words: `${n + 1}. ${(t / 1000).toFixed(2)} с: (${r2(p.x)}; ${r2(p.z)}) пол ${r2(p.floor)}, над полом ${r2(p.lift)}`, pose: p });
        const left = (n + 1) * every - (Date.now() - began);
        if (left > 0) await pause(left);
      }
      await doing;
      motion.push({ title, list });
      return list;
    };
    // (the camera comes round behind the hero as it goes: the look is set again and again while a key is held, so the hero goes straight and the camera stays at its side)
    const steer = async (k, yaw, pitch, ms) => {
      await key(tab, k, true);
      for (let t = 0; t < ms; t += 110) {
        await tab.evaluate(`window.__walk.turn(${yaw}, ${pitch}); "ok"`);
        await pause(Math.min(110, ms - t));
      }
      await key(tab, k, false);
    };
    // the hero looks south, so the camera stands north of it and sees the stair from the side; the key "a" takes it east, down the treads
    say((await put(tab, -9.6, 12, SOUTH, -0.1, 9)) === true, `motion: the hero is put at the head of the stair`);
    await pause(2500);
    const down = await frames("stair", "Спуск по лестнице: герой идёт на восток клавишей, камера сбоку (с севера); кадр каждые 0,42 с", 12, 420, () => steer("a", SOUTH, -0.1, 4800));
    const floors = down.map((f) => f.pose.floor);
    const foot = await where(tab);
    say(floors[0] > 8 && floors.every((f, n) => n === 0 || (f <= floors[n - 1] + 0.01 && f >= floors[n - 1] - 2.01)) && foot.floor === 1 && foot.x > 5 && down.every((f) => f.pose.lift === 0 && (f.pose.floor === 1 || f.pose.z > 11)), `motion stair: floors ${floors.map(r2).join(" ")}, at the foot ${told(foot)}`);
    // the hero looks west on a tread, so the camera stands east of it, over the lower treads; the key "d" takes it north, off the side of the stair
    say((await put(tab, -4.5, 12.3, WEST, -0.15, 6.5)) === true, `motion: the hero is put on the fifth tread`);
    await pause(2500);
    const fall = await frames("fall", "Падение с лестницы на берег: шаг с края ступени на север, камера сбоку (с востока); кадр каждые 0,09 с", 12, 90, async () => {
      await steer("d", WEST, -0.15, 330);
      // the look is held while the hero falls and lands, so the camera stays east of it
      for (let n = 0; n < 8; n++) {
        await tab.evaluate(`window.__walk.turn(${WEST}, -0.15); "ok"`);
        await pause(100);
      }
    });
    await pause(900);
    const landed = await where(tab);
    say(fall.some((f) => f.pose.lift > 1) && Math.abs(landed.floor - 1) < 0.01 && landed.lift === 0 && landed.rescued === 0, `motion fall: lifts ${fall.map((f) => r2(f.pose.lift)).join(" ")}, landed ${told(landed)}, put back ${landed.rescued}`);
    for (const l of [...new Set(tab.lines)].slice(0, 10)) console.log(`console motion: ${l}`);
    await tab.close();
  }

  if (want("reload")) {
    /* a page reloaded while the hero is under the ground: the walk begins above, at the stump */
    const tab = await openTab(1280, 800);
    say(await walk(tab, false), `reload: the walk began`);
    say(await goDown(tab), `reload: down in the hall`);
    await put(tab, 7, 10, NORTH, 0, 1);
    // the page keeps where the hero is every second and a half
    await pause(4000);
    say(await walk(tab, false, false), `reload: the walk began again after the reload`);
    const p = await where(tab);
    say(p.place === "world" && Math.hypot(p.x + 13.9, p.z + 18.5) < 0.6, `reload: the hero is ${told(p)}`);
    await pause(1500);
    await shoot(tab, "reload-1280-day", "1280×800: страница обновлена в норе, герой наверху у пня", []);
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
    // SHEET_PREFIX: the orchestrator's own sheets beside the agent's (own-pass, own-motion)
    name = `${process.env.SHEET_PREFIX ?? ""}${name}`;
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
  if (process.env.SHEET !== "0" && pass.length > 0) {
    const wide = (f) => (f.file.includes("-1280-") ? 250 : 185);
    const groups = sizes.flatMap(([w, h]) => times.map((time) => ({ title: `${w}×${h}, ${time === "night" ? "ночь наверху" : "день наверху"}`, list: pass.filter((f) => f.file.endsWith(`-${w}-${time}.png`)) })));
    await sheet("pass", "Спуск под пень, шаг 1: проход работает (кадры из игры; зал пока голый: один земляной материал, ровный свет)", groups, 400, wide, 4);
  }
  if (process.env.SHEET !== "0" && motion.length > 0) await sheet("motion", "Спуск под пень: листы движения (844×390, под кадром время, место героя, высота пола и высота над полом)", motion, 422, () => 195, 4);
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await own?.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
