// the explanations of addition and subtraction (23.12.2026): the examples 8 + 5, 15 − 7, 38 + 27, 52 − 27 and 47 + 5 on the page of the training, at the step that is
// answered with the numbers only, and a wrong answer of each kind of slip (one off, ten off, a ten forgotten, the digits turned) with what the page tells, at two screens.
//   node scripts/browser/tens-shots.mjs
// starts the headless shell by the common rules (browser.mjs) on CDP_PORT (9398 when not given), needs the dev server on :1273. out: shots/tens/
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9398;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(600000, "tens-shots");
const OUT = new URL("../../shots/tens/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const SIZES = [
  { name: "wide", width: 1280, height: 800, mobile: false },
  { name: "across", width: 844, height: 390, mobile: true },
];
// the examples asked for, and the slips each is shot with (a slip is shot where its number is among the buttons)
const EXAMPLES = [
  { topic: "addition", a: 8, b: 5, slips: ["count", "cross"] },
  { topic: "subtraction", a: 15, b: 7, slips: ["count", "cross"] },
  { topic: "addition", a: 38, b: 27, slips: ["count", "ten", "cross", "turned"] },
  { topic: "subtraction", a: 52, b: 27, slips: ["count", "ten", "cross", "turned"] },
  { topic: "addition", a: 47, b: 5, slips: ["count", "ten", "cross", "turned"] },
];
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

/** in the page, by the engine of the dev server: a seed whose lesson has the example, the step of it to shoot (the one with numbers only, or else its last), the answers before it, and for each slip a number among the buttons of that step that is told as it */
const FIND = (topic, a, b) => `(async () => {
  const [{ buildLesson, viewOf, submit, start }, { TOPICS }] = await Promise.all([import("/src/lessons/engine/index.ts"), import("/src/lessons/topics/index.ts")]);
  const spec = TOPICS[${JSON.stringify(topic)}].lesson;
  // the example itself, or, when its list has not got it (each pair of ones is in a list once, with tens in turn), an example of the same kind with the same ones
  const same = (task) => task.numbers.a === ${a} && task.numbers.b === ${b};
  const like = (task) => task.numbers.a % 10 === ${a % 10} && task.numbers.b % 10 === ${b % 10} && task.numbers.a >= 10 && (task.numbers.b >= 10) === ${b >= 10} && task.numbers.a % 10 !== 0;
  for (const match of [same, like]) for (let seed = 0; seed < 3000; seed++) {
    const lesson = buildLesson(spec, seed);
    const t = lesson.tasks.findIndex(match);
    if (t < 0) continue;
    const own = lesson.steps.filter((s) => s.taskIndex === t);
    const step = own.find((s) => s.level === "numbers") ?? own[own.length - 1];
    const view = viewOf(lesson, { ...start(lesson), step: step.index });
    const slips = {};
    for (const choice of view.choices) {
      if (choice === step.answer) continue;
      const told = viewOf(lesson, submit(lesson, { ...start(lesson), step: step.index }, String(choice)));
      if (told.slip && !(told.slip.kind in slips)) slips[told.slip.kind] = choice;
    }
    return JSON.stringify({ seed, example: lesson.tasks[t].numbers.a + " " + lesson.tasks[t].numbers.b, step: step.index, level: step.level, answer: step.answer, before: lesson.steps.slice(0, step.index).map((s) => s.answer), choices: view.choices, slips });
  }
  return "null";
})()`;
const choose = (value) => `(() => { const b = [...document.querySelectorAll("[data-choice]")].find((el) => el.dataset.choice === ${JSON.stringify(String(value))}); if (!b) return "none"; b.click(); return "ok"; })()`;
const press = (task) => `(() => { const b = document.querySelector('[data-task="${task}"]'); if (!b) return "none"; b.click(); return "ok"; })()`;
const READ = `JSON.stringify({ entry: document.querySelector('[data-part="entry"]')?.innerText ?? "", verdict: document.querySelector('[data-slot="verdict"]')?.innerText ?? "", inputs: document.querySelectorAll("#content input").length })`;

const browser = await launchBrowser({ port: PORT });
try {
  for (const size of SIZES) {
    const tab = await openTab(size.width, size.height, { mobile: size.mobile });
    await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
    await tab.goto("/", 2000);
    for (const { topic, a, b, slips } of EXAMPLES) {
      const sign = topic === "addition" ? "+" : "-";
      const name = `${a}${sign}${b}`;
      const found = JSON.parse(await tab.evaluate(FIND(topic, a, b)));
      if (!found) {
        say(false, `${name}: нет сида с этим примером`);
        continue;
      }
      // a step is opened again for each slip, so each wrong answer is the first one there
      for (const slip of [null, ...slips]) {
        await tab.evaluate(`localStorage.clear(); "ok"`);
        await tab.goto(`/topics/${topic}/lesson?seed=${found.seed}`, 3500);
        for (const answer of found.before) {
          await tab.evaluate(choose(answer));
          await pause(120);
          await tab.evaluate(press("next"));
          await pause(120);
        }
        await pause(900);
        const ask = JSON.parse(await tab.evaluate(READ));
        if (slip === null) {
          say(ask.inputs === 0, `${name} ${size.name}: пример ${found.example}, шаг ${found.step + 1} (${found.level}) «${ask.entry}», кнопки ${found.choices.join(", ")}, поля нет`);
          await tab.shoot(`${OUT}${name}-ask-${size.name}.png`);
          await tab.evaluate(choose(found.answer));
          await pause(700);
          await tab.shoot(`${OUT}${name}-right-${size.name}.png`);
          continue;
        }
        const value = found.slips[slip];
        if (value === undefined) {
          console.log(`    ${name} ${size.name}: ошибки «${slip}» нет среди кнопок (${found.choices.join(", ")}), снимка нет`);
          continue;
        }
        await tab.evaluate(choose(value));
        await pause(700);
        const told = JSON.parse(await tab.evaluate(READ));
        say(told.verdict !== "", `${name} ${size.name}: ошибка ${slip} (${value}): «${told.verdict}»`);
        await tab.shoot(`${OUT}${name}-slip-${slip}-${size.name}.png`);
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
