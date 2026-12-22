// the editor of the hero: node scripts/browser/hero-editor.mjs [width x height...]
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. a new game is begun (the save cleared): the editor must open over the walk by itself and is
// shot; each list of colours is opened (the list of the top is shot) and no name may spill out of its button or card, nor be a key of a text; a few choices are made (black hair, two pigtails, a star, a mint top, a boy, a square
// long chestnut beard with a handlebar moustache (the list of the beards shot), a name) and shot; "done" goes into the walk, where the hero is shot from behind (the view of the third
// person); the page is loaded again and the look must come back from the save; the editor is opened from the menu of the start screen and shot. an "m" at the end of a size opens the
// tab as a phone (390x844m). out: shots/hero/editor-<name>-w<width>x<height>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { PORT, limit, openTab, pause } from "./castle-cdp.mjs";

limit(300000, "hero-editor");
const OUT = new URL("../../shots/hero/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const sizes = process.argv.slice(2).filter(Boolean);
// HERO_LANG=fr (en, ko): the game in another language, to see that the longest names fit
const LANG = process.env.HERO_LANG ?? "ru";
const SIZES = (sizes.length ? sizes : ["1280", "390x844m", "780x360m"]).map((s) => {
  const [w, h] = s.replace(/m$/, "").split("x").map(Number);
  return [w, h || 800, s.endsWith("m")];
});
const browser = await launchBrowser({ port: PORT });
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

for (const [w, h, mobile] of SIZES) {
  // REDUCED=1: less motion is asked for, and the hero in the editor stands still, turned to show its face
  const tab = await openTab(w, h, { mobile, reduced: process.env.REDUCED === "1" });
  const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
  const until = async (name, tries = 60) => {
    for (let n = 0; n < tries && (await state()) !== name; n++) await pause(500);
    return state();
  };
  const press = (selector) => tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return "none"; el.click(); return "ok"; })()`);
  const click = async (selector) => {
    const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    if (!at) return "none";
    for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
    return "ok";
  };
  const tag = `w${w}x${h}${process.env.REDUCED === "1" ? "-still" : ""}${LANG === "ru" ? "" : `-${LANG}`}`;

  await tab.goto("/castle", 1500);
  await tab.evaluate(`localStorage.clear(); localStorage.setItem("kids_state", JSON.stringify({ version: 1, settings: { lang: ${JSON.stringify(LANG)} }, progress: {} })); "ok"`);
  await tab.goto("/castle", 6000);
  say((await click('[data-game="start.play"]')) === "ok", `${tag}: на стартовом экране есть «Играть»`);
  say((await until("pause.hero")) === "pause.hero", `${tag}: новая игра открывает редактор героя поверх прогулки`);
  await pause(2500);
  await tab.shoot(`${OUT}editor-new-${tag}.png`);
  const scrolls = await tab.evaluate(`(() => { const p = document.querySelector('[data-page="hero"]'); const v = document.querySelector('[data-part="look-preview"]'); if (!p || !v) return null; const r = v.getBoundingClientRect(); return { page: [p.clientWidth, p.scrollWidth], preview: [Math.round(r.width), Math.round(r.height)] }; })()`);
  say(scrolls !== null && scrolls.page[1] <= scrolls.page[0] + 1, `${tag}: лист редактора не уходит вбок (${JSON.stringify(scrolls)})`);
  say(scrolls !== null && scrolls.preview[0] >= 100 && scrolls.preview[1] >= 120, `${tag}: окно с героем видно (${scrolls?.preview?.join("x")})`);
  const drawn = await tab.evaluate(`(() => { const c = document.querySelector('[data-game="look.preview"] canvas'); if (!c) return "нет холста"; const r = c.getBoundingClientRect(); return [c.width, c.height, Math.round(r.width), Math.round(r.height)].join(" "); })()`);
  say(!String(drawn).startsWith("нет") && !String(drawn).startsWith("0 "), `${tag}: холст героя нарисован (${drawn})`);
  const cards = await tab.evaluate(`[...document.querySelectorAll('[data-look^="style."]')].map((c) => Math.round(c.getBoundingClientRect().height)).join(",")`);
  say(cards.split(",").every((x) => Number(x) <= 110), `${tag}: карточки причёсок невысокие (${cards})`);
  if (tab.lines.length) console.log(tab.lines.slice(-6).join("\n"));

  // nothing spills out of its box: every name of a card, of a colour button and of a colour in an open list stays inside it
  const spills = async () => tab.evaluate(`[...document.querySelectorAll('[data-page="hero"] :is([data-part="card"], [data-part="drop-button"], [data-part="drop-option"], [data-part="option"])')].filter((b) => { const r = b.getBoundingClientRect(); return [...b.querySelectorAll("span")].some((s) => { const q = s.getBoundingClientRect(); return q.width > 0 && (q.left < r.left - 1 || q.right > r.right + 1 || q.top < r.top - 1 || q.bottom > r.bottom + 1); }) || b.scrollWidth > b.clientWidth + 1; }).map((b) => b.dataset.look ?? b.textContent).join(", ")`);
  const keys = async () => tab.evaluate(`(document.querySelector('[data-page="hero"]')?.innerText ?? "").match(/\\[?look\\.[a-z.]+/g)?.join(", ") ?? ""`);
  say((await spills()) === "", `${tag}: надписи не вылезают за кнопки и карточки (${await spills()})`);
  for (const part of ["hair", "skin", "top", "trousers"]) {
    await press(`[data-look="${part}"]`);
    await pause(150);
    say((await spills()) === "", `${tag}: открытый список ${part}: названия внутри кнопок (${await spills()})`);
    say((await keys()) === "", `${tag}: открытый список ${part}: нет ключей вместо названий (${await keys()})`);
    if (part === "top") await tab.shoot(`${OUT}editor-list-${tag}.png`);
    await press(`[data-look="${part}"]`);
  }
  for (const choice of ["hair.black", "style.pigtails", "print.star", "ink.violet", "top.mint", "trousers.green", "sex.boy", "beard.square", "moustache.handlebar", "beardLength.long", "beardColour.chestnut"]) {
    const part = choice.split(".")[0];
    if (!["style", "print", "sex"].includes(part)) await press(`[data-look="${part}"]`);
    if (["beard", "moustache", "beardLength", "beardColour"].includes(part)) {
      await pause(150);
      say((await spills()) === "", `${tag}: открытый список ${part}: названия внутри кнопок (${await spills()})`);
      say((await keys()) === "", `${tag}: открытый список ${part}: нет ключей вместо названий (${await keys()})`);
      if (part === "beard") await tab.shoot(`${OUT}editor-beards-${tag}.png`);
    }
    say((await press(`[data-look="${choice}"]`)) === "ok", `${tag}: выбор ${choice}`);
  }
  say((await spills()) === "", `${tag}: с бородой надписи не вылезают (${await spills()})`);
  await tab.evaluate(`(() => { const el = document.querySelector('[data-look="name"]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, "Маша"); el.dispatchEvent(new Event("input", { bubbles: true })); return "ok"; })()`);
  await pause(1200);
  await tab.evaluate(`document.querySelector('[data-page="hero"]')?.scrollTo(0, 0); "ok"`);
  await tab.shoot(`${OUT}editor-changed-${tag}.png`);
  await tab.evaluate(`(() => { const p = document.querySelector('[data-page="hero"]'); p?.scrollTo(0, p.scrollHeight); window.scrollTo(0, 0); return "ok"; })()`);
  await pause(400);
  await tab.shoot(`${OUT}editor-end-${tag}.png`);
  const look = await tab.evaluate(`JSON.stringify(window.__game?.saved().look)`);
  say(look.includes('"hair":"black"') && look.includes('"name":"Маша"') && look.includes('"style":"pigtails"') && look.includes('"beard":"square"') && look.includes('"moustache":"handlebar"') && look.includes('"beardLength":"long"') && look.includes('"sex":"boy"'), `${tag}: вид сохранён сразу (${look})`);

  say((await press('[data-game="look.done"]')) === "ok", `${tag}: есть «Готово»`);
  say((await until("walk", 10)) === "walk", `${tag}: «Готово» ведёт в прогулку`);
  await tab.evaluate(`window.__game.set("camera", "third"); "ok"`);
  await pause(2000);
  await tab.shoot(`${OUT}editor-walk-${tag}.png`);

  await tab.goto("/castle", 6000);
  const back = await tab.evaluate(`JSON.stringify(window.__game?.saved().look)`);
  say(back === look, `${tag}: после перезагрузки вид героя тот же`);
  // on a low screen the lines under the name of the game are hidden, the greeting with them
  say(h <= 560 || LANG !== "ru" || (await tab.evaluate(`document.querySelector('[data-game="hello"]')?.textContent ?? ""`)) === "Привет, Маша!", `${tag}: в меню приветствие по имени`);
  say((await click('[data-game="start.hero"]')) === "ok", `${tag}: в меню есть «Мой герой»`);
  say((await until("start.hero", 10)) === "start.hero", `${tag}: пункт меню открывает редактор`);
  await pause(2500);
  await tab.shoot(`${OUT}editor-menu-${tag}.png`);
  await tab.close?.();
}
await browser.stop();
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
