// the hero with a beard in the village and in a room of the castle, from behind and from the front: node scripts/browser/hero-beard.mjs [beard] [moustache] [length] [colour]
// starts the headless shell by the common rules (browser.mjs) on CDP_PORT, needs the dev server on :1273. the page of development /castle-walk is opened in each place, the hero is given a
// beard through window.__walk.look (as the editor gives it), shot from behind in the view of the third person, then walks toward the camera to face it and is shot again.
// PLACES=world,vestibule (the default). out: shots/hero/beard-<place>-<back|front>-<beard>-<moustache>-<length>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { PORT, limit, openTab, pause } from "./castle-cdp.mjs";

limit(300000, "hero-beard");
const OUT = new URL("../../shots/hero/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const BEARD = process.argv[2] ?? "wide";
const MOUSTACHE = process.argv[3] ?? "handlebar";
const LENGTH = process.argv[4] ?? "medium";
const COLOUR = process.argv[5] ?? "#a0603a";
const NAME = `${BEARD}-${MOUSTACHE}-${LENGTH}`;
const PLACES = (process.env.PLACES ?? "world,vestibule").split(",");
const browser = await launchBrowser({ port: PORT });

for (const place of PLACES) {
  const tab = await openTab(1280, 800);
  const key = async (code, key, vk, ms = 0) => {
    await tab.send("Input.dispatchKeyEvent", { type: "keyDown", code, key, windowsVirtualKeyCode: vk });
    if (ms) await pause(ms);
    await tab.send("Input.dispatchKeyEvent", { type: "keyUp", code, key, windowsVirtualKeyCode: vk });
  };
  await tab.goto(`/castle-walk?place=${place}&stages=20&annexes=all&done=1`, 9000);
  for (let i = 0; i < 40 && !(await tab.evaluate(`!!window.__walk && window.__walk.where().phase === "walk"`)); i++) await pause(500);
  // the third person: the hero is seen from behind
  await key("KeyV", "v", 86);
  await tab.evaluate(`window.__walk.look({ colours: { hair: "#2e2530", beard: ${JSON.stringify(COLOUR)} }, style: "short", beard: ${JSON.stringify(BEARD)}, moustache: ${JSON.stringify(MOUSTACHE)}, beardLength: ${JSON.stringify(LENGTH)} }); "ok"`);
  await pause(2500);
  await tab.shoot(`${OUT}beard-${place}-back-${NAME}.png`);
  // FORWARD=ms: first a walk into the place (by a door of a room the camera has no room behind), then a few steps toward the camera: the hero turns to face it
  if (process.env.FORWARD) {
    await key("KeyW", "w", 87, Number(process.env.FORWARD));
    await pause(1200);
  }
  await key("KeyS", "s", 83, 450);
  await pause(1200);
  await tab.shoot(`${OUT}beard-${place}-front-${NAME}.png`);
  if (tab.lines.length) console.log(tab.lines.slice(-5).join("\n"));
  await tab.close();
}
await browser.stop();
console.log("готово");
process.exit(0);
