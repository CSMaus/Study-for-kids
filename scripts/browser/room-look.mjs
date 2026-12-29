// a place of the walk seen from points of it, on the page of development /castle-walk:
//   PLACE=vestibule BY=entry AT="0,4,3.14,0.9;3,6,2.4,0.7" node scripts/browser/room-look.mjs      (x, z, the way it looks, up; SIZE=1280x800, NIGHT=1, NAME=dome)
// frames: shots/room-look/<name>-<size>-<day|night>-<n>.png. its own headless shell by the common rules; needs the dev server on :1273
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(120000, "room-look");
const OUT = new URL("../../shots/room-look/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const { PLACE = "vestibule", BY = "entry", AT = "0,4,3.14,0.6", NAME, NIGHT, SIZE = "1280x800" } = process.env;
const [W, H] = SIZE.split("x").map(Number);
const browser = await launchBrowser();
let red = 0;
try {
  const tab = await openTab(W, H, { mobile: H < 500 });
  await tab.goto(`/castle-walk?place=${PLACE}&by=${BY}${NIGHT ? "&night=1" : ""}`, 2000);
  let ready = false;
  for (let t = 0; t < 45000 && !ready; t += 200) {
    ready = await tab.evaluate(`!!window.__walk && window.__walk.where().phase === "walk" && window.__walk.where().place === "${PLACE}"`).catch(() => false);
    if (!ready) await pause(200);
  }
  if (!ready) throw new Error("the walk did not begin");
  await pause(1500);
  let n = 0;
  for (const point of AT.split(";")) {
    const [x, z, yaw, pitch, floor] = point.split(",").map(Number);
    const put = await tab.evaluate(`window.__walk.put(${x}, ${z}, ${yaw}, ${pitch}${floor === undefined ? "" : `, ${floor}`})`);
    await pause(900);
    const file = `${OUT}${NAME ?? PLACE}-${SIZE}-${NIGHT ? "night" : "day"}-${++n}.png`;
    await tab.shoot(file);
    if (!put) red++;
    console.log(`${put ? "ok " : "RED"} ${point} ${file}`);
  }
  for (const l of [...new Set(tab.lines)].filter((x) => /error/i.test(x)).slice(0, 4)) console.log(`    ${l.slice(0, 300)}`);
  await tab.close();
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await browser.stop();
}
process.exit(red ? 1 : 0);
