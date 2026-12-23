// the trainings of multiplication and division (23.12.2026): 3 · 4, 7 · 8, 12 : 3 as sharing and as grouping, 17 : 5 with a remainder, a comparison ("на сколько" and
// "во сколько раз"), each step of each: the question, every level of the hint, every slip among the buttons with what the page tells, and the right answer, at two screens.
//   node scripts/browser/mult-shots.mjs [name ...]
// starts the headless shell by the common rules (browser.mjs) on CDP_PORT (9398 when not given), needs the dev server on :1273. out: shots/mult/
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9398;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(1500000, "mult-shots");
const OUT = new URL("../../shots/mult/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const SIZES = [
  { name: "wide", width: 1280, height: 800, mobile: false },
  { name: "across", width: 844, height: 390, mobile: true },
];
// the examples asked for: the topic, the kind of the task, and what its numbers must be
const EXAMPLES = [
  { name: "3x4", topic: "multiplication", kind: "mid", match: "n.r === 3 && n.c === 4", level: "visible" },
  { name: "3x4-numbers", topic: "multiplication", kind: "mid", match: "n.r === 3 && n.c === 4", level: "numbers" },
  { name: "7x8", topic: "multiplication", kind: "hard", match: "n.r * n.c === 56", level: "visible" },
  { name: "12div3-share", topic: "division", kind: "share", match: "n.p === 12 && n.d === 3" },
  { name: "12div3-group", topic: "division", kind: "group", match: "n.p === 12 && n.d === 3" },
  { name: "17div5", topic: "division", kind: "rest", match: "n.p === 17 && n.d === 5" },
  { name: "compare", topic: "division", kind: "compare", match: "n.a === 12 && n.b === 4" },
  { name: "rows-covered", topic: "multiplication", kind: "rows", match: "true", level: "covered" },
  { name: "share-numbers", topic: "division", kind: "share", match: "true", level: "numbers" },
];
const only = process.argv.slice(2);
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

/** in the page, by the engine of the dev server: a seed whose lesson has the example at the level asked, its steps, the answers before it, the levels of each hint and the slips among the buttons */
const FIND = ({ topic, kind, match, level }) => `(async () => {
  const [{ buildLesson, viewOf, submit, start, hintLevels }, { TOPICS }] = await Promise.all([import("/src/lessons/engine/index.ts"), import("/src/lessons/topics/index.ts")]);
  const spec = TOPICS[${JSON.stringify(topic)}].lesson;
  for (let seed = 0; seed < 4000; seed++) {
    const lesson = buildLesson(spec, seed);
    const t = lesson.tasks.findIndex((task, i) => { const n = task.numbers; const first = lesson.steps.find((s) => s.taskIndex === i); return task.kind === ${JSON.stringify(kind)} && ${level ? `first.level === ${JSON.stringify(level)} &&` : ""} (${match}); });
    if (t < 0) continue;
    const steps = lesson.steps.filter((s) => s.taskIndex === t).map((step) => {
      const view = viewOf(lesson, { ...start(lesson), step: step.index });
      const slips = {};
      for (const choice of view.choices) {
        if (choice === step.answer) continue;
        const told = viewOf(lesson, submit(lesson, { ...start(lesson), step: step.index }, String(choice)));
        slips[told.slip ? told.slip.kind : "other-" + choice] = choice;
      }
      return { index: step.index, level: step.level, answer: step.answer, levels: hintLevels(step), choices: view.choices, slips };
    });
    return JSON.stringify({ seed, numbers: lesson.tasks[t].numbers, steps, answers: lesson.steps.map((s) => s.answer) });
  }
  return "null";
})()`;
const choose = (value) => `(() => { const b = [...document.querySelectorAll("[data-choice]")].find((el) => el.dataset.choice === ${JSON.stringify(String(value))}); if (!b) return "none"; b.click(); return "ok"; })()`;
const press = (task) => `(() => { const b = document.querySelector('[data-task="${task}"]'); if (!b) return "none"; b.click(); return "ok"; })()`;
const READ = `JSON.stringify({ entry: document.querySelector('[data-part="entry"]')?.innerText ?? "", condition: document.querySelector('[data-part="condition"]')?.innerText ?? "", hint: document.querySelector('[data-part="hint"]')?.innerText ?? "", verdict: document.querySelector('[data-slot="verdict"]')?.innerText ?? "", say: document.querySelector('[data-slot="stage-say"]')?.innerText ?? "" })`;
const oneLine = (text) => text.replace(/\s+/g, " ").trim();

const browser = await launchBrowser({ port: PORT });
try {
  for (const size of SIZES) {
    const tab = await openTab(size.width, size.height, { mobile: size.mobile });
    await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
    await tab.goto("/", 2000);
    for (const example of EXAMPLES.filter((e) => !only.length || only.includes(e.name))) {
      const found = JSON.parse(await tab.evaluate(FIND(example)));
      if (!found) {
        say(false, `${example.name}: нет сида с этим примером`);
        continue;
      }
      /** the page opened again at a step, every step before it answered rightly */
      const reach = async (index) => {
        await tab.evaluate(`localStorage.clear(); "ok"`);
        await tab.goto(`/topics/${example.topic}/lesson?seed=${found.seed}`, 3000);
        for (const answer of found.answers.slice(0, index)) {
          await tab.evaluate(choose(answer));
          await pause(100);
          await tab.evaluate(press("next"));
          await pause(100);
        }
        await pause(1500);
      };
      console.log(`${example.name} ${size.name}: сид ${found.seed}, числа ${JSON.stringify(found.numbers)}`);
      for (const [s, step] of found.steps.entries()) {
        const base = `${OUT}${example.name}-s${s + 1}`;
        await reach(step.index);
        const ask = JSON.parse(await tab.evaluate(READ));
        say(true, `  шаг ${s + 1} (${step.level}) «${ask.entry}» кнопки ${step.choices.join(", ")} | ${oneLine(ask.condition)}`);
        await tab.shoot(`${base}-ask-${size.name}.png`);
        for (let level = 1; level <= step.levels; level++) {
          await tab.evaluate(press("hint"));
          // the counts over the rows stay two seconds after the last of them: the shot is taken while they stand
          await pause(Number(process.env.HINT_PAUSE) || 1500);
          const hinted = JSON.parse(await tab.evaluate(READ));
          say(hinted.hint !== "", `    подсказка ${level}/${step.levels}: ${oneLine(hinted.hint)} | условие: ${oneLine(hinted.condition)}`);
          await tab.shoot(`${base}-hint${level}-${size.name}.png`);
        }
        for (const [kind, value] of Object.entries(step.slips)) {
          await reach(step.index);
          await tab.evaluate(choose(value));
          await pause(1800);
          const told = JSON.parse(await tab.evaluate(READ));
          say(told.verdict !== "", `    ошибка ${kind} (${value}): «${oneLine(told.verdict)}» | условие: ${oneLine(told.condition)}`);
          await tab.shoot(`${base}-slip-${kind}-${size.name}.png`);
        }
        await reach(step.index);
        await tab.evaluate(choose(step.answer));
        await pause(Number(process.env.HINT_PAUSE) || 1500);
        const right = JSON.parse(await tab.evaluate(READ));
        say(true, `    верно: «${oneLine(right.entry)}» ${oneLine(right.say)}`);
        await tab.shoot(`${base}-right-${size.name}.png`);
      }
    }
    for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools"))) say(false, `console ${size.name}: ${l.slice(0, 300)}`);
    await tab.close();
  }
} catch (err) {
  red++;
  console.error(String(err?.stack ?? err));
} finally {
  await browser.stop();
}
console.log(`shots ${OUT}`);
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
