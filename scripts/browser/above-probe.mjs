// the view from above as it opens, with nothing pressed: node scripts/browser/above-probe.mjs [name]
// starts the headless shell by the common rules (browser.mjs) on ABOVE_PORT (9394), needs the dev server on :1273. it opens the view from above from the start screen, shoots it as it is
// and after each of six turns of the wheel, and prints what the castle's hook says of the camera, and what the page wrote to the console.
// out: shots/village-square/<name>-<n>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.ABOVE_PORT) || 9394;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(240000, "above-probe");
const OUT = new URL("../../shots/village-square/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const name = process.argv[2] ?? "probe-above";
const browser = await launchBrowser({ port: PORT });
const [W, H] = (process.env.SIZE ?? "1280x800").split("x").map(Number);
try {
  const tab = await openTab(W, H);
  await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
  await tab.goto("/", 1500);
  await tab.evaluate(`localStorage.clear(); localStorage.setItem("i18nextLng", "ru"); "ok"`);
  await tab.goto("/", 6000);
  const at = await tab.evaluate(`(() => { const r = document.querySelector('[data-game="start.overview"]')?.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : null; })()`);
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
  await pause(8000);
  const view = () => tab.evaluate(`JSON.stringify((() => { const v = window.__castle?.view?.(); return v ? { pose: v.camera.pose, mode: v.camera.mode } : null; })())`);
  console.log(`state ${await tab.evaluate(`window.__game?.state()`)} view ${await view()}`);
  await tab.shoot(`${OUT}${name}-0-w${W}x${H}.png`);
  for (let n = 1; n <= Number(process.env.WHEEL ?? 6); n++) {
    await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: W / 2, y: H / 2, deltaX: 0, deltaY: 240 });
    await pause(1500);
    if (n % 3 === 0) {
      console.log(`wheel ${n} view ${await view()}`);
      await tab.shoot(`${OUT}${name}-${n}-w${W}x${H}.png`);
    }
  }
  for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router"))) console.log(`console ${l.slice(0, 400)}`);
  await tab.close();
} finally {
  await browser.stop();
}
