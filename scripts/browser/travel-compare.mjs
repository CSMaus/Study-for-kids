// the sketch beside the game at the same moments of the passage: node scripts/browser/travel-compare.mjs [portal-tag] [tornado-tag]
// starts the headless shell by the common rules (browser.mjs). the sketch's frames (shots/travel-sketches-26/portal5, tornado5) on the left, the game's frames recorded by travel-frames.mjs
// (shots/travel-frames/<tag>/square-sandbox-1280-day) on the right, one row a moment. out: shots/travel-portal/compare.png (the portal) and compare-tornado.png
import { writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(120000, "travel-compare");
const [portalTag = "portal-r2", tornadoTag = "tornado-r2"] = process.argv.slice(2);
const ROOT = new URL("../../", import.meta.url).pathname;
const OUT = `${ROOT}shots/travel-portal/`;
// the moments matched by what is seen (the sketch counts its own seconds, the game its frames of 1/60 s)
const PAIRS = {
  portal: [["0_66", "045", "распад, окно зажглось"], ["0_9", "058", "обломки втягиваются в кольцо"], ["1_2", "066", "окно открывается"], ["1_45", "078", "место в окне"], ["1_75", "087", "камера проходит окно"], ["2_3", "100", "сборка"]],
  tornado: [["0_66", "052", "распад, воронка начинается"], ["1_25", "062", "взгляд вверх в воронку"], ["1_55", "075", "воронка и круг неба"], ["2_0", "092", "место уходит вверх, свет"], ["2_3", "112", "новое место спускается воронкой"], ["2_6", "126", "сборка"]],
};
const browser = await launchBrowser();
try {
  for (const [kind, tag, name] of [["portal", portalTag, "compare"], ["tornado", tornadoTag, "compare-tornado"]]) {
    const rows = PAIRS[kind].map(([s, f, what]) => `<div class="row"><img src="file://${ROOT}shots/travel-sketches-26/${kind}5/${kind}-${s}-1280-day.png"><img src="file://${ROOT}shots/travel-frames/${tag}/square-sandbox-1280-day/${f}.jpg"><p>${what}: набросок ${s.replace("_", ",")} с · игра кадр ${f}</p></div>`).join("");
    const page = `${OUT}${name}.html`;
    writeFileSync(page, `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:#eee;font:16px sans-serif}.row{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:4px}.row img{width:100%}.row p{grid-column:1/3;margin:0 0 6px}</style><h3 style="margin:6px">${kind}: слева набросок, справа игра</h3>${rows}`);
    const tab = await openTab(1280, 800);
    await tab.goto(`file://${page}`, 1500);
    const height = await tab.evaluate("document.body.scrollHeight");
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1280, height, deviceScaleFactor: 1, mobile: false });
    await pause(800);
    await tab.shoot(`${OUT}${name}.png`);
    await tab.close();
    console.log(`${name}.png`);
  }
} finally {
  await browser.stop();
}
process.exit(0);
