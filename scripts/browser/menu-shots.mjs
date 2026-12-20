// the one menu of the game and the view from above: node scripts/browser/menu-shots.mjs [width...]
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. it checks that Escape opens the same menu from the walk and from the view from above, that the
// map of the menu is the world's outside the castle, that the key that frees the mouse leaves the walk going, and that the view from above has no tasks until a site or the castle is pressed.
// out: shots/menu/<name>-w<width>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(420000, "menu-shots");
const OUT = new URL("../../shots/menu/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
// a size is a width (the height is 800) or "width x height", e.g. 844x390 for a phone on its side
const sizes = process.argv.slice(2).filter(Boolean);
const SIZES = (sizes.length ? sizes : ["480", "1280"]).map((s) => {
  const [w, h] = s.split("x").map(Number);
  return [w, h || 800];
});
const browser = await launchBrowser();
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

for (const [w, h] of SIZES) {
  const tab = await openTab(w, h);
  const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
  const has = (sel) => tab.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
  const text = (sel) => tab.evaluate(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? ""`);
  const click = async (sel) => {
    const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    if (!at) { say(false, `нет ${sel} w${w}`); return false; }
    for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
    await pause(600);
    return true;
  };
  const tapAt = async (x, y) => {
    for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
    await pause(900);
  };
  const key = async (code, k, type = "keyDown") => {
    await tab.send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: code === "Escape" ? 27 : code === "AltLeft" ? 18 : code === "KeyC" ? 67 : 0 });
    await pause(400);
  };
  const press = async (code, k) => {
    await key(code, k, "keyDown");
    await key(code, k, "keyUp");
  };
  const shoot = async (name) => {
    await pause(500);
    await tab.shoot(`${OUT}${name}-w${w}.png`);
    console.log(`ok  ${name} w${w} [${await state()}]`);
  };
  const items = () => tab.evaluate(`[...document.querySelectorAll('[data-part="main"] [data-part="item"]')].map((el) => el.textContent.trim()).join(" | ")`);

  await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
  await tab.goto("/", 1500);
  await tab.evaluate(`localStorage.clear(); "ok"`);
  await tab.goto("/", 7000);
  say((await state()) === "start", `первая страница — меню [${await state()}]`);
  console.log(`    название: ${await text('[data-game="start"] [data-part="title"]')} / ${await text('[data-game="start"] [data-part="text"]')}`);
  console.log(`    пункты: ${await items()}`);
  await shoot("start");
  await click('[data-game="pause.controls"]');
  say((await state()) === "start.controls", `управление открывается из меню [${await state()}]`);
  await shoot("start-controls");
  await click('[data-game="menu.back"]');

  // the view from above: the world, no task until something is pressed
  await click('[data-game="start.overview"]');
  await pause(6000);
  say((await state()) === "overview", `обзор сверху открыт [${await state()}]`);
  say(!(await has('[data-slot="side"], [data-slot="task"], [data-game="sign.dialog"]')), "в обзоре сверху нет задачек и панели, пока ничего не нажато");
  await shoot("overview");
  // a press on the castle (the middle of the far part of the picture) and on a site of the village: found by the development hook of the signs' places is not there, so the screen is tried
  const made = await tab.evaluate(`typeof window.__castleView`);
  console.log(`    крючок вида: ${made}`);
  // the picture is pressed over a grid of points until a site of the village and the castle have each opened their task
  const found = {};
  for (const fy of [0.15, 0.25, 0.35, 0.5, 0.6, 0.7, 0.8]) {
    for (const fx of [0.4, 0.5, 0.6]) {
      if (found.house && found.castle) break;
      await tapAt(w * fx, h * fy);
      if (!(await has('[data-game="sign.dialog"]'))) continue;
      const sign = await tab.evaluate(`document.querySelector('[data-game="sign.dialog"]').dataset.sign`);
      const kind = sign.startsWith("house") ? "house" : "castle";
      if (!found[kind]) {
        found[kind] = sign;
        console.log(`    нажатие ${fx},${fy}: ${sign}`);
        await shoot(`overview-task-${kind}`);
      }
      await click('[data-game="sign.dialog"] [data-part="dialog-close"], [data-game="sign.dialog"] button[aria-label]');
      if (await has('[data-game="sign.dialog"]')) { say(false, "диалог не закрылся"); break; }
    }
  }
  say(!!found.castle, `нажатие на замок открывает задачку замка [${found.castle}]`);
  say(!!found.house, `нажатие на участок открывает задачки домика [${found.house}]`);
  await press("Escape", "Escape");
  say((await state()) === "start", `Esc из обзора сверху открывает меню с первого нажатия [${await state()}]`);

  // the walk: Escape opens the same menu
  await click('[data-game="start.play"], [data-game="start.continue"]');
  for (let i = 0; i < 40 && (await state()) !== "walk"; i++) await pause(500);
  say((await state()) === "walk", `прогулка [${await state()}]`);
  await key("AltLeft", "Alt", "keyDown");
  say((await state()) === "walk", `с зажатым Alt игра идёт дальше [${await state()}]`);
  await key("AltLeft", "Alt", "keyUp");
  await press("Escape", "Escape");
  say((await state()) === "pause.menu", `Esc в прогулке открывает меню [${await state()}]`);
  console.log(`    пункты: ${await items()}`);
  await shoot("pause");
  await press("Escape", "Escape");
  say((await state()) === "walk", `Esc из меню — в игру [${await state()}]`);
  // the quick menu: the circle round the hero, by its key
  await press("KeyC", "c");
  say((await state()) === "pause.wheel", `клавиша C открывает круговое меню [${await state()}]`);
  console.log(`    круг: ${await tab.evaluate(`[...document.querySelectorAll('[data-part="wheel-item"]')].map((el) => el.textContent.trim()).join(" | ")`)}`);
  await shoot("wheel");
  await press("KeyC", "c");
  say((await state()) === "walk", `та же клавиша закрывает его [${await state()}]`);
  await click('[data-game="hud.wheel"]');
  say((await state()) === "pause.wheel", `кнопка на экране открывает круговое меню [${await state()}]`);
  await click('[data-wheel="pause.map"]');
  say((await state()) === "pause.map", `карта [${await state()}]`);
  say(await has('[data-part="world-map"]'), "вне замка карта — карта мира с местами");
  console.log(`    места: ${await tab.evaluate(`[...document.querySelectorAll('[data-part="world-place"]')].map((el) => el.textContent.trim() + (el.dataset.here !== undefined ? "*" : "")).join(" | ")`)}`);
  await shoot("map-world");
  await click('[data-place="castle"]');
  for (let i = 0; i < 40 && (await state()) !== "walk"; i++) await pause(500);
  say((await state()) === "walk", `нажатие на «Замок» переносит героя и возвращает в игру [${await state()}]`);
  await pause(1500);
  await shoot("map-went-castle");
  for (const l of [...new Set(tab.lines)]) console.log(`console ${l.slice(0, 300)}`);
  await tab.close();
}
await browser.stop();
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
