// the heroine of the walk, seen from behind and from the front: node scripts/browser/hero-shots.mjs [width]
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. out: shots/hero/<name>-w<width>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(240000, "hero-shots");
const OUT = new URL("../../shots/hero/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const w = Number(process.argv[2]) || 1280;
const browser = await launchBrowser();
const tab = await openTab(w, 800);
const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
const hold = async (code, key, vk, ms) => {
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", code, key, windowsVirtualKeyCode: vk });
  await pause(ms);
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", code, key, windowsVirtualKeyCode: vk });
};

await tab.goto("/", 1500);
await tab.evaluate(`localStorage.clear(); "ok"`);
await tab.goto("/", 7000);
await tab.evaluate(`(() => { document.querySelector('[data-game="start.play"]').click(); return "ok"; })()`);
for (let i = 0; i < 60 && (await state()) !== "walk"; i++) await pause(500);
await pause(2500);
await tab.shoot(`${OUT}back-w${w}.png`);
// a few steps toward the camera: the heroine turns to face it
await hold("KeyS", "s", 83, 450);
await pause(900);
await tab.shoot(`${OUT}front-w${w}.png`);
await hold("KeyA", "a", 65, 300);
await pause(900);
await tab.shoot(`${OUT}side-w${w}.png`);
await tab.close();
await browser.stop();
console.log("готово");
process.exit(0);
