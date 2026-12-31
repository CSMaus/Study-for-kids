// the castle as it stands at a step of its building, seen from high above and turned round: is there an open wall, an empty tower, a place one looks through.
//   AT=15,16 node scripts/browser/castle-steps.mjs      (SIZE=1280x800, NIGHT=1, TURNS="0,500;500,0", WHEEL=6)
// each turn is a drag of the picture by so many pixels, across and down, after the one before it. needs the dev server on :1273; out: shots/castle-steps/<step>-<n>-<size>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(110000, "castle-steps");
const OUT = new URL("../../shots/castle-steps/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const { AT = "15,16", SIZE = "1280x800", NIGHT, TURNS = "0,260;420,0", WHEEL = "5" } = process.env;
const [W, H] = SIZE.split("x").map(Number);
const browser = await launchBrowser();
let red = 0;
try {
  const tab = await openTab(W, H);
  const mouse = (type, x, y, more = {}) => tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 1, clickCount: 1, ...more });
  for (const at of AT.split(",")) {
    await tab.goto(`/castle?view=true&at=${at}${NIGHT ? "&night=true" : ""}`, 1500);
    let built = null;
    for (let t = 0; t < 20000 && !built; t += 250) {
      built = await tab.evaluate(`JSON.stringify(window.__castle?.built?.() ?? null)`).then(JSON.parse).catch(() => null);
      if (!built) await pause(250);
    }
    if (!built) {
      red++;
      console.log(`RED ${at}: the castle did not come`);
      continue;
    }
    await pause(2500);
    const [x, y] = [W * 0.45, H * 0.45];
    for (let n = 0; n < Number(WHEEL); n++) {
      await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY: -120 });
      await pause(60);
    }
    let shot = 0;
    for (const turn of ["0,0", ...TURNS.split(";")]) {
      const [dx, dy] = turn.split(",").map(Number);
      if (dx || dy) {
        const [x0, y0] = [x - dx / 2, y - dy / 2];
        await mouse("mousePressed", x0, y0);
        for (let k = 1; k <= 8; k++) await mouse("mouseMoved", x0 + (dx * k) / 8, y0 + (dy * k) / 8);
        await mouse("mouseReleased", x0 + dx, y0 + dy, { buttons: 0 });
      }
      await pause(900);
      await tab.shoot(`${OUT}${at}-${++shot}-${SIZE}.png`);
    }
    // GROW="300,900,1500": the next part is built by the button of the page, and shot so many milliseconds after the press, from where the last turn has left the camera
    if (process.env.GROW) {
      const t0 = Date.now();
      await tab.evaluate(`document.querySelector('[data-castle="next"]')?.click(); "ok"`);
      for (const ms of process.env.GROW.split(",").map(Number)) {
        await pause(Math.max(0, t0 + ms - Date.now()));
        await tab.shoot(`${OUT}${at}-grow-${String(ms).padStart(4, "0")}-${SIZE}.png`);
      }
    }
    console.log(`ok  ${at}: ${built.at(-1)} (${built.length})`);
  }
  await tab.close();
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await browser.stop();
}
process.exit(red ? 1 : 0);
