// the training camp in the walk: node scripts/browser/camp-shots.mjs [width x height...]
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. the hero is put on the camp's bridge facing the gate, then inside the yard, and the
// view from above is shot over the camp.
// out: shots/camp/<name>-w<width>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(300000, "camp-shots");
const OUT = new URL("../../shots/camp/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const sizes = process.argv.slice(2).filter(Boolean);
const SIZES = (sizes.length ? sizes : ["1280"]).map((s) => {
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
  const walking = async () => {
    for (let n = 0; n < 60 && (await state()) !== "walk"; n++) await pause(500);
    await pause(1500);
  };
  await tab.goto("/castle", 1500);
  await tab.evaluate(`localStorage.clear(); "ok"`);
  await tab.goto("/castle", 6000);
  const at = await tab.evaluate(`(() => { const el = document.querySelector('[data-game="start.play"]'); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  if (at) for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
  await walking();
  // on the village's bank before the camp's bridge, looking north (yaw 0 looks to -z in the walk) at the gate
  await tab.evaluate(`window.__walkTo(22, -20, 0); "ok"`);
  await walking();
  await tab.shoot(`${OUT}bridge-w${w}.png`);
  // inside the yard, by the board, looking north over the stations
  await tab.evaluate(`window.__walkTo(22, -31, 0); "ok"`);
  await walking();
  await tab.shoot(`${OUT}yard-w${w}.png`);
  const where = await tab.evaluate(`JSON.stringify(window.__game?.pose?.() ?? null)`);
  console.log(`   поза: ${where}`);
  say((await state()) === "walk", `героиня гуляет в лагере [${await state()}]`);
}
await browser.stop();
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
