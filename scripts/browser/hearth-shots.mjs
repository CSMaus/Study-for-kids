// the fireplace of the library with its fire: node scripts/browser/hearth-shots.mjs
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. the gallery of the castle shows the library from the view "near" (it looks at the
// fireplace) with the set of the chest, by day and in the evening, and two frames apart to see the flame move. out: shots/hearth/<name>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(180000, "hearth-shots");
const OUT = new URL("../../shots/hearth/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser();
const tab = await openTab(1280, 800);
for (const [name, query] of [
  ["day", "set=1"],
  ["evening", "set=1&evening=1"],
]) {
  await tab.goto(`/castle-gallery?room=library&view=near&${query}`, 7000);
  // the gallery's own panel lies over the hearth: it is hidden for the shot
  await tab.evaluate(`(() => { const h = [...document.querySelectorAll("h1, h2, h3")].find((e) => e.textContent?.trim() === "castle"); let p = h?.parentElement; while (p && p.parentElement && p.getBoundingClientRect().height < 300) p = p.parentElement; if (p) p.style.display = "none"; return "ok"; })()`);
  await pause(400);
  await tab.shoot(`${OUT}${name}-a.png`);
  await pause(350);
  await tab.shoot(`${OUT}${name}-b.png`);
}
for (const l of [...new Set(tab.lines)]) console.log(`console ${l.slice(0, 200)}`);
await tab.close();
await browser.stop();
console.log("готово");
process.exit(0);
