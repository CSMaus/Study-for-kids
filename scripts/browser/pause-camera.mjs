// the camera under the menus: node scripts/browser/pause-camera.mjs [width]
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. it walks, and opens the quick menu (C) and the menu (Escape) over the walk, and says whether the
// picture behind them is the one of the walk (the camera stays where the walk had it) or has jumped. a headless shell takes no mouse, so the way a real browser lets the mouse go on Escape
// (the page hears no key, only that the mouse was let go) is played by hand: the lock is shown as taken, then as let go. out: shots/pause/<name>-w<width>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(300000, "pause-camera");
const OUT = new URL("../../shots/pause/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
// a width (the height is 800) or "width x height", e.g. 844x390 for a phone on its side
const [w, h] = (() => {
  const [a, b] = String(process.argv[2] || "1280").split("x").map(Number);
  return [a || 1280, b || 800];
})();
const browser = await launchBrowser();
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
const tab = await openTab(w, h);
const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
const key = async (code, k, vk) => {
  for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
  await pause(900);
};
/** the picture of the walk as a small grid of colours, taken from the canvas of the world (under the menus, which are not in it) */
const grid = () =>
  tab.evaluate(`(() => {
    const c = [...document.querySelectorAll("canvas")].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!c) return null;
    const t = document.createElement("canvas"); t.width = 16; t.height = 10;
    const g = t.getContext("2d"); g.drawImage(c, 0, 0, 16, 10);
    return [...g.getImageData(0, 0, 16, 10).data];
  })()`);
const differs = (a, b) => {
  if (!a || !b) return 999;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
};
const shoot = (name) => tab.shoot(`${OUT}${name}-w${w}.png`);

await tab.goto("/", 1500);
await tab.evaluate(`localStorage.clear(); "ok"`);
await tab.goto("/", 7000);
await tab.evaluate(`(() => { const el = document.querySelector('[data-game="start.play"]'); el.click(); return "ok"; })()`);
for (let i = 0; i < 60 && (await state()) !== "walk"; i++) await pause(500);
await pause(2500);
// a few steps, so the camera of the walk is somewhere of its own
await tab.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
await pause(1200);
await tab.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
await pause(1500);
// the night comes while the hero walks (the cycle of day and night does this by itself): the picture of the world is made anew under the walk
await tab.evaluate(`window.__game.set("time", "night"), "ok"`);
await pause(3000);
const walk = await grid();
await shoot("walk");

await key("KeyC", "c", 67);
say((await state()) === "pause.wheel", `C открывает колесо [${await state()}]`);
await pause(1500);
const wheel = await grid();
await shoot("wheel");
// the icons drawn by squares: the name under each icon is clear of it
await tab.evaluate(`window.__game.set("icons", "pixel"), "ok"`);
await pause(800);
await shoot("wheel-pixel");
const touching = await tab.evaluate(`(() => [...document.querySelectorAll('[data-part="wheel-item"]')].filter((b) => {
  const i = b.querySelector('[data-part="icon"] > svg[data-set="pixel"]')?.getBoundingClientRect();
  const n = b.querySelector('[data-part="wheel-name"]')?.getBoundingClientRect();
  return i && n && i.bottom > n.top + 1;
}).length)()`);
say(touching === 0, `в пиксельных иконках надписи не налезают на иконки (налезают: ${touching})`);
await tab.evaluate(`window.__game.set("icons", "silhouette"), "ok"`);
say(differs(walk, wheel) < 12, `под колесом картинка прогулки, камера на месте (разница ${differs(walk, wheel).toFixed(1)})`);
await key("KeyC", "c", 67);
say((await state()) === "walk", `C закрывает колесо [${await state()}]`);
await pause(1200);

// Escape as a real browser gives it with the mouse taken: no key, only the lock let go
await tab.evaluate(`(() => {
  window.__lock = document.body;
  Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => window.__lock });
  document.dispatchEvent(new Event("pointerlockchange"));
  return "ok";
})()`);
await pause(400);
say((await state()) === "walk", `мышь захвачена, прогулка идёт [${await state()}]`);
await tab.evaluate(`(() => { window.__lock = null; document.dispatchEvent(new Event("pointerlockchange")); return "ok"; })()`);
await pause(1500);
say((await state()) === "pause.menu", `первый Esc (мышь отпущена) сразу открывает меню [${await state()}]`);
const menu = await grid();
await shoot("menu");
say(differs(walk, menu) < 12, `под меню картинка прогулки, камера на месте (разница ${differs(walk, menu).toFixed(1)})`);
// the same Escape, handed to the page by the browser late (here 700 ms after the mouse was let go) and before its key comes up: not a second press, the menu stays
await tab.send("Input.dispatchKeyEvent", { type: "keyDown", code: "Escape", key: "Escape", windowsVirtualKeyCode: 27 });
await pause(900);
say((await state()) === "pause.menu", `то же нажатие Esc, пришедшее с опозданием, не закрывает меню [${await state()}]`);
await tab.send("Input.dispatchKeyEvent", { type: "keyUp", code: "Escape", key: "Escape", windowsVirtualKeyCode: 27 });
await pause(400);
// a second press of its own: back to the walk
await key("Escape", "Escape", 27);
say((await state()) === "walk", `второе, настоящее нажатие Esc возвращает в игру [${await state()}]`);

// the order of Safari: the key comes first, while the mouse is still taken; then the mouse is let go; then the same key may come again before it is let up
for (let i = 0; i < 20 && (await state()) !== "walk"; i++) await pause(300);
await tab.evaluate(`(() => { window.__lock = document.body; document.dispatchEvent(new Event("pointerlockchange")); return "ok"; })()`);
await pause(500);
await tab.send("Input.dispatchKeyEvent", { type: "keyDown", code: "Escape", key: "Escape", windowsVirtualKeyCode: 27 });
await pause(200);
await tab.evaluate(`(() => { window.__lock = null; document.dispatchEvent(new Event("pointerlockchange")); return "ok"; })()`);
await pause(700);
await tab.send("Input.dispatchKeyEvent", { type: "keyDown", code: "Escape", key: "Escape", windowsVirtualKeyCode: 27 });
await pause(700);
say((await state()) === "pause.menu", `порядок Safari: первый Esc открывает меню и оно остаётся [${await state()}]`);
await tab.send("Input.dispatchKeyEvent", { type: "keyUp", code: "Escape", key: "Escape", windowsVirtualKeyCode: 27 });
await pause(300);
console.log(await tab.evaluate(`window.__game.trace()`));
await key("Escape", "Escape", 27);

// Escape with no mouse taken (a key the page hears)
for (let i = 0; i < 20 && (await state()) !== "walk"; i++) await pause(300);
await key("Escape", "Escape", 27);
say((await state()) === "pause.menu", `Esc клавишей открывает меню с первого раза [${await state()}]`);
for (const l of [...new Set(tab.lines)]) console.log(`console ${l.slice(0, 200)}`);
await tab.close();
await browser.stop();
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
