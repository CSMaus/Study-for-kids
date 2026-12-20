// the view of the castle from inside: does "inside" open a room, and do the strip of rooms and its arrows go from room to room? node scripts/browser/overview-inside.mjs [path]
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. out: a line a step, pictures in shots/overview/.
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(240000, "overview-inside");
const OUT = new URL("../../shots/overview/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const path = process.argv[2] ?? "/castle?view=1&steps=40";
const browser = await launchBrowser();
const tab = await openTab(1280, 800);
await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
await tab.goto(path, 9000);
const state = () => tab.evaluate(`(() => {
  const strip = document.querySelector('[data-slot="castle-view"][data-part="rooms"]');
  const sides = [...document.querySelectorAll('[data-slot="castle-view"][data-part="sides"] button')].map((b) => b.textContent.trim() + (b.disabled ? "(выкл)" : "") + (b.getAttribute("aria-pressed") === "true" ? "*" : ""));
  const rooms = strip ? [...strip.querySelectorAll("[data-room]")].map((li) => li.dataset.room + ":" + li.dataset.state + (li.querySelector('[aria-current]') ? "*" : "")) : null;
  return JSON.stringify({ game: window.__game?.state?.(), sides, rooms, label: document.querySelector('[data-slot="stage-world"] canvas')?.getAttribute("aria-label")?.slice(0, 40) });
})()`);
const click = async (js, name) => {
  const at = await tab.evaluate(`(() => { const el = ${js}; if (!el) return null; const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, el.disabled === true]; })()`);
  if (!at) { console.log(`нет: ${name}`); return; }
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
  await pause(2500);
  console.log(`${name}${at[2] ? " (выключена)" : ""} -> ${await state()}`);
};
console.log(`начало -> ${await state()}`);
await click(`[...document.querySelectorAll('[data-slot="castle-view"][data-part="sides"] button')][1]`, "внутри");
await tab.shoot(`${OUT}inside-1.png`);
await click(`[...document.querySelectorAll('[data-slot="castle-view"][data-part="rooms"] > button, [data-slot="castle-view"][data-part="rooms"] button')].at(-1)`, "следующая");
await tab.shoot(`${OUT}inside-2.png`);
await click(`[...document.querySelectorAll('[data-slot="castle-view"][data-part="rooms"] [data-room][data-state="open"] button')].at(-1)`, "последняя открытая комната");
await tab.shoot(`${OUT}inside-3.png`);
for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
await tab.close();
await browser.stop();
process.exit(0);
