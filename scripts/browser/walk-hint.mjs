// the line of the controls at the start of the walk ("Ходить: клавиши …" / "Ходить: круг слева …") against the name of the place under the map ("Деревня") and the other things of the
// screen (24.12.2026: on 844x390 the line lay over "Деревня"). in each language and size, by day and by night, with a mouse and (844 only) with a finger: a shot of the start of the
// walk, and RED when the line overlaps the name of the place, the goal under it, the map, the circle, the jump or the buttons of the walk, or leaves the screen, or its text is smaller
// than 12 px.
//   CDP_PORT=9440 node scripts/browser/walk-hint.mjs [out]      (LANGS=en,ru,fr,ko  SIZES=1280,844  TIMES=day,night  TOUCH=0 to skip the finger)
import { mkdirSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";
import { openTab, pause, limit, PORT } from "./castle-cdp.mjs";
import { startScript } from "./walk.mjs";

limit(900000, "walk-hint");
const OUT = new URL(`../../shots/${process.argv[2] ?? "walk-hint"}/`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const LANGS = (process.env.LANGS ?? "en,ru,fr,ko").split(",");
const SIZES = (process.env.SIZES ?? "1280,844").split(",");
const TIMES = (process.env.TIMES ?? "day,night").split(",");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 150) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(150);
  }
  return false;
};
const SEED = `(async () => {
  const { storeCastle } = await import("/src/lib/castle.ts");
  const { previewState } = await import("/src/castle/state/preview.ts");
  storeCastle(previewState("built"));
  return "seeded";
})()`;
/** the boxes of the line and of what it must keep clear of, and the size of its text */
const MEASURE = `(() => {
  const seen = (el) => { if (!el) return null; const cs = getComputedStyle(el); if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity === 0) return null; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 ? r : null; };
  const hint = document.querySelector('[data-slot="walk-pad"][data-part="hint"]');
  const h = seen(hint);
  if (!h) return JSON.stringify({ none: true });
  const others = {
    place: '[data-slot="mini-map"][data-part="place"]',
    goal: '[data-slot="mini-map"][data-part="goal"]',
    map: '[data-slot="mini-map"][data-part="map"]',
    stick: '[data-slot="walk-pad"][data-part="stick"]',
    jump: '[data-slot="walk-pad"][data-part="jump"]',
    pad: '[data-slot="stage-world"] > [data-slot="walk-pad"][data-part="pad"]',
    say: '[data-slot="walk-pad"][data-part="say"]',
    hud: '[data-slot="game-menu"][data-part="hud"]',
  };
  const hits = [];
  for (const [name, sel] of Object.entries(others)) for (const el of document.querySelectorAll(sel)) {
    const r = seen(el);
    if (!r) continue;
    const w = Math.min(r.right, h.right) - Math.max(r.left, h.left), t = Math.min(r.bottom, h.bottom) - Math.max(r.top, h.top);
    if (w > 0.5 && t > 0.5) hits.push(name + " " + Math.round(w) + "x" + Math.round(t));
  }
  const off = h.left < 0 || h.top < 0 || h.right > innerWidth || h.bottom > innerHeight;
  return JSON.stringify({ text: hint.innerText, box: [h.left, h.top, h.right, h.bottom].map(Math.round), font: parseFloat(getComputedStyle(hint).fontSize), hits, off, touch: matchMedia("(pointer: coarse)").matches });
})()`;

let red = 0;
const cases = [];
for (const size of SIZES) for (const time of TIMES) for (const touch of size === "844" && process.env.TOUCH !== "0" ? [false, true] : [false]) cases.push({ size, time, touch });
try {
  for (const { size, time, touch } of cases) {
    for (const lang of LANGS) {
      const tab = size === "844" ? await openTab(844, 390, { mobile: true }) : await openTab(1280, 800);
      try {
        if (touch) await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
        await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript(lang) });
        const page = `/castle${time === "night" ? "?night=1" : ""}`;
        await tab.goto(page, 3000);
        await tab.evaluate(SEED);
        await tab.goto(page, 3000);
        await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
        for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
          await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
          await until(tab, `(${STATE}).startsWith("walk")`, 30000);
        }
        await until(tab, `window.__walk && window.__walk.where().phase === "walk"`, 30000);
        await pause(2200);
        const m = JSON.parse(await tab.evaluate(MEASURE));
        const name = `${size}-${time}${touch ? "-touch" : ""}-${lang}`;
        await tab.shoot(`${OUT}${name}.png`);
        if (m.none) {
          console.log(`RED ${name}: no line of the controls`);
          red++;
          continue;
        }
        const bad = [...m.hits.map((h) => `на ${h}`), ...(m.off ? ["за краем экрана"] : []), ...(m.font < 12 ? [`шрифт ${m.font} px`] : [])];
        if (touch && !m.touch) bad.push("касание не включилось (pointer: coarse)");
        if (bad.length) red++;
        console.log(`${bad.length ? "RED" : "ok "} ${name}: ${m.box.join(",")} ${m.font}px «${m.text.replace(/\s+/g, " ")}»${bad.length ? " — " + bad.join("; ") : ""}`);
      } finally {
        await tab.close();
      }
    }
  }
} finally {
  if (own) await own.stop();
}
console.log(`shots ${OUT}`);
process.exit(red ? 1 : 0);
