// the motion of the middle of a passage on one sheet: 12 frames in a row, 33 ms apart (every second frame of 1/60 s), four to a row, from frames recorded by travel-frames.mjs.
//   node scripts/browser/travel-motion.mjs <tornado-tag> [first-frame] [portal-tag] [first-frame]
// out: shots/travel-portal/motion-tornado.png and motion-portal.png (the portal only when its tag is given)
import { existsSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(120000, "travel-motion");
const [tornadoTag, tornadoFrom = "066", portalTag, portalFrom = "060"] = process.argv.slice(2);
const ROOT = new URL("../../", import.meta.url).pathname;
const OUT = `${ROOT}shots/travel-portal/`;
const browser = await launchBrowser();
try {
  for (const [kind, tag, from] of [["tornado", tornadoTag, tornadoFrom], ["portal", portalTag, portalFrom]]) {
    if (!tag) continue;
    // CASE=square-sandbox-844-night takes another size and time (the sheet is then motion-<kind>-844-night.png)
    const sub = process.env.CASE ?? "square-sandbox-1280-day";
    const dir = `${ROOT}shots/travel-frames/${tag}/${sub}`;
    const frames = Array.from({ length: 12 }, (_, i) => String(Number(from) + i * 2).padStart(3, "0")).filter((f) => existsSync(`${dir}/${f}.jpg`));
    const cells = frames.map((f, i) => `<figure><img src="file://${dir}/${f}.jpg"><figcaption>${f} · +${i * 33} мс</figcaption></figure>`).join("");
    const name = `motion-${kind}${process.env.CASE ? sub.replace("square-sandbox", "") : ""}`;
    const page = `${OUT}${name}.html`;
    writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:#eee;font:14px sans-serif}main{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:4px}figure{margin:0}img{width:100%;display:block}</style><h3 style="margin:6px">${kind}: 12 кадров подряд через 33 мс (${tag})</h3><main>${cells}</main>`);
    const tab = await openTab(1280, 800);
    await tab.goto(`file://${page}`, 1500);
    const height = await tab.evaluate("document.body.scrollHeight");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height, deviceScaleFactor: 1, mobile: false });
    await pause(800);
    await tab.shoot(`${OUT}${name}.png`);
    await tab.close();
    console.log(`${name}.png ${frames.length} frames`);
  }
} finally {
  await browser.stop();
}
process.exit(0);
