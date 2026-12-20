// the game as the whole app: node scripts/browser/game-shots.mjs [width...]
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. it opens the first page ("/"), which must be the main menu of the game, its sheets, the view
// from above, and the pages that had a panel at the side, and says whether a bar of a site or a panel at the side is anywhere. out: shots/game/<name>-w<width>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(420000, "game-shots");
const OUT = new URL("../../shots/game/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const widths = process.argv.slice(2).map(Number).filter(Boolean);
const SIZES = (widths.length ? widths : [480, 1280]).map((w) => [w, 800]);
const browser = await launchBrowser();
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

for (const [w, h] of SIZES) {
  const tab = await openTab(w, h);
  const state = () => tab.evaluate(`document.querySelector('[data-slot="game"]')?.dataset.gameState ?? "none"`);
  const click = async (sel) => {
    const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    if (!at) { say(false, `нет ${sel} w${w}`); return false; }
    for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
    await pause(600);
    return true;
  };
  /* what must be nowhere: the bar of a site, and a panel that stands at the side of the picture from top to bottom; and what must fit: every part of the game's own layer */
  const look = () => tab.evaluate(`(() => {
    const out = [];
    if (document.querySelector('[data-slot="topbar"], header nav')) out.push("полоса сайта");
    for (const el of document.querySelectorAll('[data-slot="task"], [data-slot="side"]')) { const r = el.getBoundingClientRect(); if (r.height > innerHeight * 0.9 && r.width < innerWidth * 0.6) out.push("боковая панель " + Math.round(r.width) + "x" + Math.round(r.height)); }
    for (const el of document.querySelectorAll('[data-part="main"], [data-part="book"], [data-part="dialog"], [data-slot="stage"] > [data-slot="task"], [data-slot="stage"] > [data-slot="side"]')) { const r = el.getBoundingClientRect(); if (r.width > 1 && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) out.push("за окном: " + (el.dataset.game || el.dataset.part || el.dataset.slot)); }
    for (const el of document.querySelectorAll('[data-part="main"] [data-part="item"]')) if (el.scrollWidth > el.clientWidth + 1) out.push("слова шире кнопки: " + el.textContent);
    return out;
  })()`);
  const shoot = async (name) => {
    await pause(500);
    await tab.shoot(`${OUT}${name}-w${w}.png`);
    const bad = await look();
    say(bad.length === 0, `${name} w${w} [${await state()}]${bad.length ? ": " + [...new Set(bad)].join("; ") : ""}`);
  };

  await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
  await tab.goto("/", 1500);
  await tab.evaluate(`localStorage.clear(); "ok"`);
  await tab.goto("/", 7000);
  say((await state()) === "start", `первая страница — главное меню игры [${await state()}] w${w}`);
  await shoot("start");
  for (const page of ["how", "settings", "saves"]) {
    await click(`[data-game="start.${page}"]`);
    await shoot(`start-${page}`);
    await click('[data-game="menu.back"]');
  }
  await click('[data-game="start.overview"]');
  await pause(5000);
  await shoot("overview");
  for (const [name, path] of [["lesson", "/topics/addition/lesson"], ["house", "/topics/addition/house/a"], ["topic", "/topics/addition"], ["sandbox", "/sandbox"]]) {
    await tab.goto(path, 5000);
    await shoot(name);
  }
  // the cats of the reward: four houses are written into the record as built, and the village is looked at by day: a cat sits by each house, each in a coat of its own
  await tab.evaluate(`(() => { const s = JSON.parse(localStorage.getItem("kids_state") ?? '{"version":1,"settings":{},"progress":{}}'); const was = s.progress.lessons ?? {}; s.progress.lessons = { ...was, open: was.open ?? {}, done: { "addition/house/a?5": { form: "house", seed: 5 }, "addition/house/b?6": { form: "house", seed: 6 }, "multiplication/house/a?7": { form: "house", seed: 7 }, "multiplication/house/b?8": { form: "house", seed: 8 } } }; localStorage.setItem("kids_state", JSON.stringify(s)); return "ok"; })()`);
  await tab.goto("/village", 7000);
  await shoot("cats-village");
  for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
  await tab.close();
}
await browser.stop();
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
