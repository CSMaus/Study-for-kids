// one picture a page: node castle-shoot.mjs <width> <name=path>...   out: shots/$CASTLE_OUT/shoot-<name>-w<width>.png (a wait of 8 s after the load)
// the browser: the one on CDP_PORT (9391 by default) when there is one, else a headless shell started for this run and stopped at its end (browser.mjs)
import { mkdirSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9391;
process.env.CDP_PORT = String(PORT);
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const { DIR, limit, openTab } = await import("./castle-cdp.mjs");

limit(240000, "castle-shoot");
mkdirSync(DIR, { recursive: true });
const [width, ...pairs] = process.argv.slice(2);
const w = Number(width);
try {
  const tab = await openTab(w, w <= 600 ? 844 : 800, { mobile: w <= 600 });
  for (const pair of pairs) {
    // the name ends at the first "=": the address may hold more of them
    const cut = pair.indexOf("=");
    const name = pair.slice(0, cut);
    const path = pair.slice(cut + 1);
    await tab.goto(path, 8000);
    await tab.shoot(`${DIR}shoot-${name}-w${w}.png`);
  }
  for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
  await tab.close();
} finally {
  await own?.stop();
}
process.exit(0);
