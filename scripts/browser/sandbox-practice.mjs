// the child solving in the sandbox (the owner, 26.12.2026): "Реши сам" in the tab "Пример", the buttons of the answers of a house, a wrong number that replaces the example, the hint
// that shows the example over the picture. shot at 1280x800 and 844x390, by day and by night, in en, ru, fr and ko; prints for each shot whether the buttons of the answers are all
// seen in the panel without scrolling and whether the example changed after a wrong answer. starts the headless shell by the common rules (browser.mjs) on CDP_PORT (9397 when not
// given), needs the dev server on :1273.
//   node scripts/browser/sandbox-practice.mjs [out-folder]     out: shots/<out-folder>/ (default sandbox-practice). LANGS="en,ru" picks the languages
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { startScript } from "./walk.mjs";

const PORT = Number(process.env.CDP_PORT) || 9397;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(600000, "sandbox-practice");
const OUT = new URL(`../../shots/${process.argv[2] ?? "sandbox-practice"}/`, import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const SIZES = [
  { name: "wide", width: 1280, height: 800, mobile: false },
  { name: "across", width: 844, height: 390, mobile: true },
];
const LANGS = (process.env.LANGS ?? "en,ru,fr,ko").split(",");

const click = (selector) => `(() => { const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.offsetParent !== null); if (!el) return false; el.scrollIntoView({ block: "nearest" }); el.click(); return true; })()`;
const question = `document.querySelector('[data-slot="sandbox-practice"] [data-part="question"]')?.innerText ?? ""`;
const wrong = `(() => { const p = document.querySelector('[data-slot="sandbox-practice"]'); const b = [...p.querySelectorAll("[data-choice]")].find((e) => e.dataset.choice !== p.dataset.answer); b.click(); return b.dataset.choice; })()`;
const right = `(() => { const p = document.querySelector('[data-slot="sandbox-practice"]'); const b = [...p.querySelectorAll("[data-choice]")].find((e) => e.dataset.choice === p.dataset.answer); b.click(); return b.dataset.choice; })()`;
/** whether every button of an answer and the words under them are seen at once, inside the window and the panel, with the panel scrolled to its top */
const seen = `(() => {
  const side = document.querySelector('[data-slot="side"]');
  for (let up = document.querySelector('[data-slot="sandbox-practice"]'); up; up = up.parentElement) if (up.scrollTop > 0) up.scrollTop = 0;
  const box = side.getBoundingClientRect();
  const parts = [...document.querySelectorAll('[data-slot="sandbox-practice"] [data-choice], [data-slot="sandbox-practice"] [data-slot="verdict"]')];
  const out = parts.filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > Math.min(innerHeight, box.bottom) + 1 || r.top < box.top - 1 || r.right > innerWidth + 1; }).map((e) => e.dataset.choice ?? "verdict");
  return JSON.stringify({ buttons: document.querySelectorAll('[data-slot="sandbox-practice"] [data-choice]').length, out });
})()`;

const browser = await launchBrowser({ port: PORT });
let red = 0;
try {
  for (const size of SIZES) {
    for (const lang of LANGS) {
      for (const night of [false, true]) {
        const tab = await openTab(size.width, size.height, { mobile: size.mobile, reduced: true });
        await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript(lang) });
        await tab.goto(`/sandbox${night ? "?night=1" : ""}`, 5000);
        await pause(800);
        // the panel before: the button "Реши сам" seen, and whether the panel now scrolls
        const startSeen = await tab.evaluate(`(() => { const b = document.querySelector('[data-practice="start"]'); const side = document.querySelector('[data-slot="side"]'); if (!b) return "none"; const r = b.getBoundingClientRect(); const scrolls = [...side.querySelectorAll("*")].concat(side).some((e) => e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflowY !== "visible"); return JSON.stringify({ bottom: Math.round(r.bottom), height: Math.round(r.height), inView: r.bottom <= innerHeight, panelScrolls: scrolls }); })()`);
        console.log(`    start button ${startSeen}`);
        await tab.shoot(`${OUT}${size.name}-${lang}-${night ? "night" : "day"}-start.png`);
        const started = await tab.evaluate(click('[data-practice="start"]'));
        await pause(400);
        const before = await tab.evaluate(question);
        const pressed = await tab.evaluate(wrong);
        await pause(400);
        const after = await tab.evaluate(question);
        const look = JSON.parse(await tab.evaluate(seen));
        const name = `${size.name}-${lang}-${night ? "night" : "day"}`;
        await tab.shoot(`${OUT}${name}-wrong.png`);
        const changed = before !== after;
        if (!started || !changed || look.buttons !== 4 || look.out.length) red++;
        console.log(`${!started || !changed || look.buttons !== 4 || look.out.length ? "RED" : "ok "} ${name}: started ${started}, ${before} -> pressed ${pressed} -> ${after}, buttons ${look.buttons}, out of view [${look.out.join(",")}]`);
        if (lang === "ru" || lang === "en") {
          await tab.evaluate(right);
          await pause(300);
          await tab.shoot(`${OUT}${name}-right.png`);
          await tab.evaluate(click('[data-practice="next"]'));
          await pause(300);
          await tab.evaluate(click('[data-task="hint"]'));
          await pause(1200);
          await tab.shoot(`${OUT}${name}-hint.png`);
          console.log(`    hint: ${await tab.evaluate(`document.querySelector('[data-part="example-line"]')?.innerText ?? "no line"`)} / asked ${await tab.evaluate(question)}`);
        }
        if (tab.lines.length) console.log(tab.lines.slice(0, 5).join("\n"));
        await tab.close();
      }
    }
  }
} finally {
  await browser.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
