// the setting of the passage through the atlas (Торнадо / Портал) in the game's own settings, in four languages and two sizes: node scripts/browser/travel-setting-shots.mjs
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. for each language and size it opens the settings from the main menu, brings the row of the
// passage into sight, shoots it, presses the other choice and reads that the game kept it. out: shots/travel-portal/setting-<lang>-w<width>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(300000, "travel-setting-shots");
const OUT = new URL("../../shots/travel-portal/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const browser = await launchBrowser();
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
try {
  for (const [w, h, mobile] of [[1280, 800, false], [844, 390, true]]) {
    const tab = await openTab(w, h, { mobile });
    const click = async (sel) => {
      const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      if (!at) return false;
      for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
      await pause(500);
      return true;
    };
    for (const lang of ["en", "ru", "fr", "ko"]) {
      await tab.goto("/", 1500);
      await tab.evaluate(`(() => { const s = JSON.parse(localStorage.getItem("kids_state") || '{"version":1,"settings":{},"progress":{}}'); s.settings.lang = ${JSON.stringify(lang)}; localStorage.setItem("kids_state", JSON.stringify(s)); return "ok"; })()`);
      await tab.goto("/", 5000);
      say(await click('[data-game="start.settings"]'), `${lang} w${w}: settings opened`);
      const shown = await click('[data-setting="travel.tornado"]');
      const words = await tab.evaluate(`[...document.querySelectorAll('[data-setting^="travel."]')].map((b) => b.textContent.trim()).join(" / ") + " | " + (document.querySelector('[data-setting="travel.tornado"]')?.closest('[data-part]')?.parentElement?.textContent ?? "").slice(0, 80)`);
      say(shown, `${lang} w${w}: ${words}`);
      await tab.shoot(`${OUT}setting-${lang}-w${w}.png`);
      await click('[data-setting="travel.portal"]');
      const kept = await tab.evaluate(`Object.keys(localStorage).map((k) => localStorage.getItem(k)).some((v) => v && v.includes('"travel":"portal"'))`);
      say(kept, `${lang} w${w}: portal kept in storage`);
    }
    await tab.close();
  }
} finally {
  await browser.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
