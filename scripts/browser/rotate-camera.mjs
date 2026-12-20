// a phone turned while the game is open: node scripts/browser/rotate-camera.mjs
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. the walk and the view from above are opened upright (390x844), the screen is turned (844x390)
// with no reload, and the camera and the picture are compared with the same screen opened already turned. a turn back is tried too.
// out: shots/rotate/<where>-<step>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(400000, "rotate-camera");
const OUT = new URL("../../shots/rotate/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser();
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
const UP = [390, 844];
const SIDE = [844, 390];

/** the camera of the world as the page has it: its place, where it looks, its aspect, and the size of the canvas */
const CAMERA = `(() => { const c = [...document.querySelectorAll('[data-slot="stage-world"] > canvas')].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0]; const r = c?.getBoundingClientRect(); const cam = window.__camera?.(); return JSON.stringify({ canvas: r ? [Math.round(r.width), Math.round(r.height)] : null, buffer: c ? [c.width, c.height] : null, cam }); })()`;

const metrics = (tab, [w, h]) => tab.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: true, screenOrientation: w > h ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 } });

const open = async (size, where) => {
  const tab = await openTab(size[0], size[1], { mobile: true });
  await metrics(tab, size);
  await tab.goto("/castle", 1500);
  await tab.evaluate(`localStorage.clear(); "ok"`);
  await tab.goto("/castle", 6000);
  const at = await tab.evaluate(`(() => { const el = document.querySelector('[data-game="${where === "overview" ? "start.overview" : "start.play"}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  if (at) for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
  await pause(where === "overview" ? 6000 : 9000);
  return tab;
};

for (const where of ["overview", "walk"]) {
  // turned while open
  const tab = await open(UP, where);
  await tab.shoot(`${OUT}${where}-1-upright.png`);
  const before = await tab.evaluate(CAMERA);
  await metrics(tab, SIDE);
  await pause(2500);
  await tab.shoot(`${OUT}${where}-2-turned.png`);
  const turned = await tab.evaluate(CAMERA);
  await metrics(tab, UP);
  await pause(2500);
  await tab.shoot(`${OUT}${where}-3-back.png`);
  const back = await tab.evaluate(CAMERA);
  await tab.close?.();
  // opened already turned
  const fresh = await open(SIDE, where);
  await fresh.shoot(`${OUT}${where}-4-fresh-side.png`);
  const freshCam = await fresh.evaluate(CAMERA);
  await fresh.close?.();
  console.log(`   ${where}: upright ${before}\n   turned ${turned}\n   back ${back}\n   fresh ${freshCam}`);
  const t = JSON.parse(turned);
  say(t.canvas && t.canvas[0] === SIDE[0] && t.canvas[1] === SIDE[1], `${where}: холст после поворота во весь экран ${JSON.stringify(t.canvas)}`);
  say(t.buffer && t.buffer[0] === SIDE[0] && t.buffer[1] === SIDE[1], `${where}: картинка после поворота перерисована в новом размере ${JSON.stringify(t.buffer)}`);
}
await browser.stop();
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
