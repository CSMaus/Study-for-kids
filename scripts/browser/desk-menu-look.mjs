// the menu on a desk, to lay two builds side by side: the start screen, the settings and the editor of the hero at 1280x800 (a mouse), each a picture; and where the parts stand, as
// numbers, so two builds can be compared without the moving picture behind the menu.
//   CDP_PORT=9395 node scripts/browser/desk-menu-look.mjs <site> <name>        out: shots/phone-fixes/desk-<name>-menu.png, -settings.png, -hero.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9395;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(240000, "desk-menu-look");
const OUT = new URL("../../shots/phone-fixes/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SITE = process.argv[2] ?? "/";
const NAME = process.argv[3] ?? "now";

const browser = await launchBrowser({ port: PORT });
try {
  const tab = await openTab(1280, 800);
  await tab.goto(SITE, 5000);
  await tab.evaluate(`localStorage.clear(); localStorage.setItem("kids_state", JSON.stringify({ version: 1, settings: { lang: "en", reducedMotion: null }, progress: {} })); "set"`);
  await tab.goto(SITE, 9000);
  const click = async (selector, wait = 1200) => {
    const p = JSON.parse(await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return "null"; const r = el.getBoundingClientRect(); return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2]); })()`));
    if (!p) return console.log(`RED no ${selector}`);
    await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p[0], y: p[1] });
    await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x: p[0], y: p[1], button: "left", clickCount: 1 });
    await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: p[0], y: p[1], button: "left", clickCount: 1 });
    await pause(wait);
    // the pointer goes away, so no button is drawn as pointed at
    await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 798 });
    await pause(300);
  };
  /** where the parts of the menu stand: left, top, width, height of each */
  const boxes = (selectors) => tab.evaluate(`JSON.stringify(${JSON.stringify(selectors)}.map((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return s + " " + (r ? [r.left, r.top, r.width, r.height].map(Math.round).join(",") : "none"); }))`);
  console.log(`${NAME} menu: ${await boxes(['[data-part="main"]', '[data-part="main"] > [data-part="title"]', '[data-game="start.play"]', '[data-game="start.settings"]', '[data-game="start.saves"]'])}`);
  await tab.shoot(`${OUT}desk-${NAME}-menu.png`);
  await click('[data-game="start.settings"]');
  console.log(`${NAME} settings: ${await boxes(['[data-part="book"][data-kind="sheet"]', '[data-game="menu.back"]', '[data-setting="camera.third"]', '[data-setting="cycle"]', '[data-setting="effects"]', '[data-setting="fullscreen"]', '[data-setting="icons.pixel"]'])}`);
  await tab.shoot(`${OUT}desk-${NAME}-settings.png`);
  await click('[data-game="start.hero"]', 3500);
  console.log(`${NAME} hero: ${await boxes(['[data-part="book"][data-kind="sheet"]', '[data-part="look-preview"]', '[data-look="name"]', '[data-look="sex.girl"]', '[data-part="drop-button"][data-look="hair"]', '[data-look="style.long"]', '[data-look="print.star"]', '[data-game="look.done"]'])}`);
  await tab.shoot(`${OUT}desk-${NAME}-hero.png`);
  if (tab.lines.length) console.log(`${NAME} the page said: ${[...new Set(tab.lines)].slice(0, 5).join(" | ").slice(0, 600)}`);
  await tab.close();
} finally {
  await browser.stop();
}
