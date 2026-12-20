// the list of the controls on a touch screen: node scripts/browser/touch-controls.mjs [width x height...]
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. the page is told the pointer is a finger (pointer: coarse), the list of the controls is opened
// from the start menu, and every gesture is checked to have its picture.
// out: shots/menu/touch-controls-w<width>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(240000, "touch-controls");
const OUT = new URL("../../shots/menu/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const sizes = process.argv.slice(2).filter(Boolean);
const SIZES = (sizes.length ? sizes : ["390x844"]).map((s) => {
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
  await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "pointer", value: "coarse" }, { name: "any-pointer", value: "coarse" }] });
  await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
  await tab.goto("/castle", 6000);
  const at = await tab.evaluate(`(() => { const el = document.querySelector('[data-game="pause.controls"]'); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  say(at !== null, `в меню есть «Управление» w${w}`);
  if (at) for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
  await pause(800);
  const rows = await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[data-game="controls"] [data-part="touch"]')].map((el) => ({ kind: el.dataset.kind, icon: !!el.querySelector('[data-part="icon"]') })))`).then(JSON.parse);
  say(rows.length > 0, `жесты в списке: ${rows.length}`);
  for (const row of rows) say(row.icon, `у жеста ${row.kind} есть картинка`);
  await tab.shoot(`${OUT}touch-controls-w${w}.png`);
  await tab.close?.();
}
await browser.stop();
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
