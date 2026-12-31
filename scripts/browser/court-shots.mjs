// the court of the castle with its two little gardens, seen by the hero on the walk.
//   node scripts/browser/court-shots.mjs      (SIZE=1280x800, NIGHT=1, STATE=all, AT="x,z,yaw,pitch;..." from the middle of the castle: 0 looks to the south, pi to the north)
// frames: shots/court/<size>-<day|night>-<n>.png. its own headless shell by the common rules; needs the dev server on :1273
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(110000, "court-shots");
const OUT = new URL("../../shots/court/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SIZE = process.env.SIZE ?? "1280x800";
const [W, H] = SIZE.split("x").map(Number);
const url = `/castle${process.env.NIGHT ? "?night=1" : ""}`;
const AT = (process.env.AT ?? "0,9.5,3.14,0.4;-9,6,3.5,0.25;9,6,2.8,0.25;-34,10,2.6,0.25,0;60,14,4.2,0.42,0").split(";").map((s) => s.split(",").map(Number));
let red = 0;
const browser = await launchBrowser();
try {
  const tab = await openTab(W, H, { mobile: H < 500 });
  const until = async (expression, most = 20000) => {
    for (let t = 0; t < most; t += 150) {
      if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
      await pause(150);
    }
    return false;
  };
  const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
  await tab.goto(url, 1200);
  await tab.evaluate(`(async () => { const { storeCastle } = await import("/src/lib/castle.ts"); const { previewState } = await import("/src/castle/state/preview.ts"); storeCastle(previewState(${JSON.stringify(process.env.STATE ?? "all")})); return "ok"; })()`);
  await tab.goto(url, 1200);
  await until(`${STATE} !== "none" && ${STATE} !== "loading"`);
  for (let n = 0; n < 6 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(`${STATE}.startsWith("walk")`, 8000);
  }
  await until(`window.__walk?.where().phase === "walk" && ${STATE}.startsWith("walk")`);
  const place = JSON.parse(await tab.evaluate(`(async () => { const { CASTLE_AT } = await import("/src/castle/outer/place.ts"); const { TY } = await import("/src/castle/outer/castle/data.ts"); return JSON.stringify({ ...CASTLE_AT, floor: TY }); })()`));
  // (a fifth number is the height the hero stands at: 0 is the ground outside the walls)
  for (const [n, [x, z, yaw, pitch, floor = place.floor]] of AT.entries()) {
    const stood = await tab.evaluate(`window.__walk.put(${place.x + x}, ${place.z + z}, ${yaw}, ${pitch}, ${floor})`);
    if (!stood) red++;
    await pause(n === 0 ? 3000 : 1300);
    await tab.shoot(`${OUT}${SIZE}-${process.env.NIGHT ? "night" : "day"}-${n + 1}.png`);
    console.log(`${stood ? "ok " : "RED"} ${n + 1}: ${x}, ${z}`);
  }
  for (const l of [...new Set(tab.lines)].filter((s) => /error|shader|webgl/i.test(s)).slice(0, 5)) {
    red++;
    console.log(`RED console ${l.slice(0, 400)}`);
  }
  await tab.close();
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await browser.stop();
}
process.exit(red ? 1 : 0);
