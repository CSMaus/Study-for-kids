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
  // the page did not open: what the browser said is all there is to see, and nothing after this can be checked
  if ((await state()) !== "start") {
    for (const l of [...new Set(tab.lines)]) console.log(`console ${l.slice(0, 600)}`);
    await shoot("start");
    await tab.close();
    continue;
  }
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
  // the labels (with the mark "you are here") and the button of the castle's plan: none meets another, and each is whole inside the panel of the map
  const layout = async (sel) =>
    JSON.parse(
      await tab.evaluate(`JSON.stringify((() => {
        const panel = document.querySelector('[data-part="world-map"]').getBoundingClientRect();
        const boxes = [...document.querySelectorAll(${JSON.stringify(sel)})].map((el) => { const r = el.getBoundingClientRect(); return { id: el.dataset.place || el.dataset.room || el.dataset.part || el.textContent.trim(), l: r.left, t: r.top, r: r.right, b: r.bottom, cut: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1 }; });
        const meet = [];
        for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], b = boxes[j]; if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) meet.push(a.id + "/" + b.id); }
        const out = boxes.filter((x) => x.l < panel.left || x.r > panel.right || x.t < panel.top || x.b > panel.bottom || x.cut).map((x) => x.id);
        return { meet, out };
      })())`),
    );
  const labels = await layout('[data-part="world-place"], [data-part="world-here"], [data-part="world-unfold"], [data-part="world-title"], [data-game="map.return"]');
  say(labels.meet.length === 0 && labels.out.length === 0, `подписи карты мира не наезжают и не обрезаны [${labels.meet.join(", ")} | ${labels.out.join(", ")}]`);
  await shoot("map-world");
  // the plan of the castle unfolds from the map; in a new game every room is shown and none is open
  await click('[data-part="world-unfold"]');
  await pause(600);
  const fresh = await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[data-part="castle-plan-room"]')].map((el) => [el.dataset.room, el.dataset.state]))`).then((s) => JSON.parse(s));
  console.log(`    комнаты: ${fresh.map(([id, st]) => `${id}(${st})`).join(" ")}`);
  say(fresh.length === 9 && fresh.every(([, st]) => st === "unbuilt"), "в новой игре все 9 комнат показаны и не построены");
  await shoot("map-castle-new");
  await click('[data-part="world-unfold"]');
  say(!(await has('[data-part="castle-plan"]')), "та же кнопка сворачивает карту замка");
  await click('[data-place="castle"]');
  for (let i = 0; i < 40 && (await state()) !== "walk"; i++) await pause(500);
  say((await state()) === "walk", `нажатие на «Замок» переносит героя и возвращает в игру [${await state()}]`);
  await pause(1500);
  await shoot("map-went-castle");

  const where = () => tab.evaluate(`JSON.stringify(window.__walk?.where?.() ?? null)`).then((s) => JSON.parse(s));
  const openMap = async () => {
    await press("KeyM", "m");
    for (let i = 0; i < 10 && (await state()) !== "pause.map"; i++) await pause(300);
  };

  // a room: the whole castle with every seal still on and the tower of music not built: open rooms, rooms built with a shut door, a room not built; a press on an open one takes the hero inside
  await tab.evaluate(`(async () => { const c = await import("/src/lib/castle.ts"); const s = await import("/src/castle/plan/series.ts"); const p = await import("/src/castle/plan/plan.ts"); const ids = await import("/src/castle/ids.ts"); const whole = s.startOf(s.seriesOf(p.PLAN), s.seriesOf(p.PLAN).length); c.storeCastle({ ...whole, built: whole.built.filter((x) => x !== ids.ROOM_STAGE.music), unsealed: [] }); return "ok"; })()`);
  await pause(1500);
  await openMap();
  say((await state()) === "pause.map", `карта открыта снова [${await state()}]`);
  await click('[data-part="world-unfold"]');
  await pause(600);
  const rooms = await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[data-part="castle-plan-room"]')].map((el) => [el.dataset.room, el.dataset.state, el.textContent.trim()]))`).then((s) => JSON.parse(s));
  console.log(`    комнаты: ${rooms.map(([id, st, t]) => `${id}(${st}: ${t})`).join(" ")}`);
  const kinds = new Set(rooms.map(([, st]) => st));
  say(kinds.has("open") && kinds.has("shut") && kinds.has("unbuilt"), "на карте замка есть открытые, построенные с закрытой дверью и не построенные комнаты");
  const plan = await layout('[data-part="castle-plan-room"], [data-part="world-unfold"], [data-part="world-title"], [data-game="map.return"]');
  say(plan.meet.length === 0 && plan.out.length === 0, `комнаты карты замка не наезжают и не обрезаны [${plan.meet.join(", ")} | ${plan.out.join(", ")}]`);
  await shoot("map-castle");
  await click('[data-part="castle-plan-room"][data-room="throne"]');
  for (let i = 0; i < 40 && (await state()) !== "walk"; i++) await pause(500);
  await pause(2500);
  const inRoom = await where();
  say((await state()) === "walk" && inRoom?.place === "throne", `нажатие на комнату переносит героя в неё [${inRoom?.place}]`);
  await shoot("map-went-room");
  for (const l of [...new Set(tab.lines)]) console.log(`console ${l.slice(0, 300)}`);
  await tab.close();
}
await browser.stop();
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
