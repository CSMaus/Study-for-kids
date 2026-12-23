// audit A: a training page and a house page, used as a child uses them: answers chosen (the right one found by trying), the hint, the place kept after leaving and after a reload,
// the end with its buttons, and the fit at 844x390.  node scripts/browser/audit-a-lesson.mjs [path] (default /topics/addition/lesson); shots in shots/audit-a/
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(580000, "audit-a-lesson");
const OUT = new URL("../../shots/audit-a/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const PATH = process.argv[2] ?? "/topics/addition/lesson";
const NAME = PATH.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
const SIZE = (process.env.SIZE ?? "844x390").split("x").map(Number);

const STATE = `JSON.stringify({
  path: location.pathname + location.search,
  progress: document.querySelector('[data-part="progress"]')?.innerText,
  entry: document.querySelector('[data-part="entry"]')?.innerText,
  question: document.querySelector('[data-part="question"]')?.innerText,
  choices: [...document.querySelectorAll('[data-choice]')].map((e) => e.dataset.choice).join(","),
  feedback: document.querySelector('[data-slot="verdict"]')?.innerText ?? [...document.querySelectorAll('[aria-live="polite"]')].map((e) => e.innerText).join(" | "),
  hint: document.querySelector('[data-part="hint"]')?.innerText,
  done: !!document.querySelector('[data-step="done"]'),
  doneButtons: [...document.querySelectorAll('[data-step="done"] a, [data-step="done"] button')].map((e) => e.innerText.trim() + "→" + (e.getAttribute("href") ?? "")).join(" / "),
  bar: [...document.querySelectorAll('[data-part="bar"] a, [data-part="bar"] button')].map((e) => e.innerText.trim() + "→" + (e.getAttribute("href") ?? "")).join(" / "),
})`;
/** is every button of the panel inside the screen or reachable by scrolling its panel; which are cut */
const FIT = `JSON.stringify((() => { const p = document.querySelector('[data-slot="task-panel"]') ?? document.querySelector('[aria-label][data-step]'); if (!p) return "no panel"; const r = p.getBoundingClientRect(); let s = p; while (s && s.scrollHeight <= s.clientHeight + 1) s = s.parentElement; return { panel: [Math.round(r.top), Math.round(r.bottom), Math.round(r.left), Math.round(r.right)], vh: innerHeight, vw: innerWidth, pageScroll: document.scrollingElement.scrollHeight > innerHeight + 1, scroller: s ? (s.dataset.slot ?? s.tagName) : null, choicesOut: [...document.querySelectorAll('[data-choice]')].filter((c) => { const b = c.getBoundingClientRect(); return b.bottom > innerHeight || b.right > innerWidth; }).length }; })())`;

const browser = await launchBrowser({ port: PORT });
try {
  const tab = await openTab(SIZE[0], SIZE[1], { mobile: SIZE[0] < 900 });
  const log = async (label) => console.log(`${label}: ${await tab.evaluate(STATE)}`);
  // a clean device: the record emptied, so the lesson starts from its beginning
  await tab.goto("/", 1500);
  await tab.evaluate("localStorage.clear(), 'ok'");
  await tab.goto(PATH, 6000);
  await log("открыта");
  console.log("fit", await tab.evaluate(FIT));
  await tab.shoot(`${OUT}${NAME}-${SIZE.join("x")}-start.png`);
  // the hint
  await tab.evaluate(`document.querySelector('[data-task="hint"]')?.click(), 'ok'`);
  await pause(600);
  await log("подсказка 1");
  await tab.evaluate(`document.querySelector('[data-task="hint"]')?.click(), 'ok'`);
  await pause(600);
  await log("подсказка 2");
  await tab.shoot(`${OUT}${NAME}-${SIZE.join("x")}-hint.png`);
  let steps = 0;
  const wrongs = [];
  for (let guard = 0; guard < 80; guard++) {
    const s = JSON.parse(await tab.evaluate(STATE));
    if (s.done) break;
    // try the choices one by one until "next" comes
    const before = s.progress + "|" + s.entry;
    let solved = false;
    const choices = s.choices.split(",").filter(Boolean);
    for (const c of choices) {
      await tab.evaluate(`document.querySelector('[data-choice="${c}"]:not([disabled])')?.click(), 'ok'`);
      await pause(350);
      const after = JSON.parse(await tab.evaluate(STATE));
      if (await tab.evaluate(`!!document.querySelector('[data-task="next"]')`)) {
        solved = true;
        break;
      }
      if (after.progress + "|" + after.entry !== before) {
        wrongs.push(`${before} → после неверного ${c}: ${after.progress} | ${after.entry} | ${after.question}`);
        break;
      }
    }
    if (!solved) continue;
    steps++;
    if (steps === 2) {
      await log("шаг 2 решён");
      // leave and come back, then reload: the place must stay
      await tab.evaluate(`(() => { history.pushState({}, "", "/sandbox"); dispatchEvent(new PopStateEvent("popstate")); return "ok"; })()`);
      await pause(2000);
      await tab.evaluate("history.back(), 'ok'");
      await pause(4000);
      await log("ушли в песочницу и вернулись");
      await tab.goto(PATH, 6000);
      await log("после перезагрузки");
      if (!(await tab.evaluate(`!!document.querySelector('[data-task="next"]')`))) continue;
    }
    await tab.evaluate(`document.querySelector('[data-task="next"]').click(), 'ok'`);
    await pause(500);
  }
  for (const w of wrongs.slice(0, 6)) console.log("смена после ошибки:", w);
  await log(`конец (решено шагов ${steps})`);
  console.log("fit end", await tab.evaluate(FIT));
  await tab.shoot(`${OUT}${NAME}-${SIZE.join("x")}-end.png`);
  // after the end: reload — what is shown?
  await tab.goto(PATH, 6000);
  await log("перезагрузка после конца");
  for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("React DevTools") && !l.includes("code-split"))) console.log("console", l.slice(0, 200));
  await tab.close();
} catch (err) {
  console.error(String(err?.stack ?? err));
} finally {
  await browser.stop();
}
