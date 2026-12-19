// class 8 of the acceptance, section 8: the four languages at 390 wide, the panel of the castle page with the map open at an item where a long name stands (a door, the greenhouse, the stargazer's tower).
// one picture a language (shots/$CASTLE_OUT/lang-<lang>-w390.png) and one line: sideways scroll, the widest element past the screen, buttons under 44 px, the panel's share of the screen.
// usage: node castle-langs.mjs     it writes the language to the storage of the browser on port 9391 only
import { DIR, limit, openTab, pause } from "./castle-cdp.mjs";

limit(300000, "castle-langs");
const tab = await openTab(390, 844, { mobile: true });
for (const lang of ["en", "ru", "fr", "ko"]) {
  await tab.goto("/save", 2500);
  await tab.evaluate(`(() => { const s = JSON.parse(localStorage.getItem("kids_state") || '{"version":1,"settings":{},"progress":{}}'); s.settings.lang = ${JSON.stringify(lang)}; localStorage.setItem("kids_state", JSON.stringify(s)); })()`);
  await tab.goto("/castle?view=1&steps=10", 6000);
  for (let i = 0; i < 23; i++) { await tab.evaluate(`document.querySelector('[data-castle="next"]')?.click()`); await pause(150); }
  await tab.evaluate(`(() => { const d = document.querySelector('[data-slot="castle"] details, details'); if (d) d.open = true; })()`);
  await pause(2500);
  const r = JSON.parse(await tab.evaluate(`JSON.stringify((() => {
    const panel = document.querySelector('[data-slot="castle"]');
    const bad = [...document.querySelectorAll("button, input, summary, a")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (b.height < 44 || b.width < 44) && getComputedStyle(e).visibility !== "hidden"; }).map((e) => (e.textContent || e.getAttribute("aria-label") || e.tagName).trim().slice(0, 18) + " " + Math.round(e.getBoundingClientRect().width) + "x" + Math.round(e.getBoundingClientRect().height));
    const wide = [...document.querySelectorAll("*")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.tagName + "." + (e.getAttribute("data-slot") || e.getAttribute("data-part") || "")).slice(0, 5);
    return { lang: document.documentElement.lang, text: document.querySelector('[data-part="counter"]')?.textContent, overX: document.documentElement.scrollWidth > innerWidth, wide, bad: bad.slice(0, 6), panelH: panel ? Math.round(panel.getBoundingClientRect().height) : null };
  })())`));
  console.log(`${lang}: ${JSON.stringify(r)}`);
  await tab.shoot(`${DIR}lang-${lang}-w390.png`);
}
for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
await tab.close();
process.exit(0);
