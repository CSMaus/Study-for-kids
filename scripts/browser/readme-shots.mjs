// the pictures of README.md (docs/readme-*.png), shot from the game as it is: the main screen (the start menu), the walk in the village by day and by night, the atlas open on the village, and the sandbox
// showing a solution (52 − 27, ice and fire). 1280x800, in English. needs the dev server on localhost:1273.
//   CDP_PORT=9480 node scripts/browser/readme-shots.mjs
import { browserOnPort, launchBrowser } from "./browser.mjs";
import { startScript } from "./walk.mjs";

const PORT = Number(process.env.CDP_PORT) || 9480;
process.env.CDP_PORT = String(PORT);
const { openTab, pause, limit } = await import("./castle-cdp.mjs");
limit(600000, "readme-shots");
const OUT = new URL("../../docs/", import.meta.url).pathname;
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 150) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(150);
  }
  return false;
};
const SEED = `(async () => {
  const { storeCastle } = await import("/src/lib/castle.ts");
  const { previewState } = await import("/src/castle/state/preview.ts");
  storeCastle(previewState("built"));
  return "seeded";
})()`;
const key = async (tab, k, code, vk) => {
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, text: k.length === 1 ? k : undefined });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk });
};
const shot = async (tab, name) => {
  await tab.shoot(`${OUT}${name}`);
  console.log(`shot docs/${name}`);
};

async function intoWalk(tab, night) {
  const page = `/castle${night ? "?night=1" : ""}`;
  await tab.goto(page, 3000);
  await tab.evaluate(SEED);
  await tab.goto(page, 3000);
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-game="start.continue"]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  await until(tab, `window.__walk && window.__walk.where().phase === "walk"`, 30000);
  await tab.evaluate(`document.head.insertAdjacentHTML("beforeend", '<style>[data-slot="walk-pad"][data-part="hint"] { display: none }</style>'); "ok"`);
  await pause(3000);
}

import { mkdirSync } from "node:fs";
mkdirSync(new URL("../../shots/readme-steps/", import.meta.url).pathname, { recursive: true });
/** the main screen that meets the player: the start menu of the game, before the walk */
async function menuShot() {
  const tab = await openTab(1280, 800);
  try {
    await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("en") });
    await tab.goto("/castle", 3000);
    await tab.evaluate(SEED);
    await tab.goto("/castle", 3000);
    await until(tab, `(${STATE}).startsWith("start")`, 30000);
    await pause(4000);
    await shot(tab, "readme-menu.png");
  } finally {
    await tab.close();
  }
}
try {
  // ONLY_WALK=1: the walk, the atlas and the far places only
  if (!process.env.ONLY_SANDBOX && !process.env.ONLY_WALK) await menuShot();
  for (const night of process.env.ONLY_SANDBOX || process.env.ONLY_MENU ? [] : [true, false]) {
    // (the night first: the day ends by the sea, and the game remembers where the hero stands)
    const tab = await openTab(1280, 800);
    try {
      await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("en") });
      await intoWalk(tab, night);
      await shot(tab, night ? "readme-walk-night.png" : "readme-walk-day.png");
      // the atlas: the whole map is the picture of the readme, the page of the dragons is looked at in shots/readme-steps/
      await key(tab, "m", "KeyM", 77);
      await until(tab, `document.querySelector('[data-slot="castle-atlas"] [data-tab="mountain"]')`, 15000);
      await pause(5000);
      const steps = new URL("../../shots/readme-steps/", import.meta.url).pathname;
      await shot(tab, night ? "readme-atlas-night.png" : "readme-atlas.png");
      await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-tab="mountain"]')?.click(); "ok"`);
      await pause(4000);
      await tab.shoot(`${steps}atlas-${night ? "night" : "day"}-dragons.png`);
      if (!night) {
        // the sea, by the teleport of the atlas itself (the home of the dragons is shot from the air: above-probe.mjs, TO=readme-dragon-home.png)
        for (const place of ["sea"]) {
          await tab.evaluate(`window.__goPlace(${JSON.stringify(place)}); "ok"`);
          await pause(12000);
          console.log(place, JSON.stringify(await tab.evaluate(`window.__walk?.where()`)));
          await shot(tab, `readme-${place}.png`);
        }
      }
    } finally {
      await tab.close();
    }
  }
  const tab = process.env.ONLY_WALK ? null : await openTab(1280, 800);
  if (tab) try {
    await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("en") });
    await tab.goto("/sandbox", 5000);
    await until(tab, `document.querySelector('[data-slot="example-pad"][data-part="field"]')`, 20000);
    await pause(1500);
    await tab.evaluate(`(() => { const field = [...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')].find((el) => el.offsetParent !== null); field.focus(); for (const key of ["5","2","-","2","7","Enter"]) field.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); return "ok"; })()`);
    await pause(3000);
    // STEP=n shoots the n-th step (0 is the task itself); STEPS=1 shoots every step into shots/readme-steps/ to choose from
    const pick = Number(process.env.STEP ?? 3);
    for (let n = 0; n <= (process.env.STEPS ? 8 : pick); n++) {
      if (n > 0) {
        await tab.evaluate(`document.querySelector('[data-part="step-button"][data-kind="next"]')?.click(); "ok"`);
        await pause(3200);
      }
      if (process.env.STEPS) {
        await tab.shoot(new URL(`../../shots/readme-steps/step-${n}.png`, import.meta.url).pathname);
        console.log(`shot shots/readme-steps/step-${n}.png`);
      }
    }
    if (!process.env.STEPS) await shot(tab, "readme-sandbox.png");
  } finally {
    await tab.close();
  }
} finally {
  if (own) await own.stop();
}
process.exit(0);
