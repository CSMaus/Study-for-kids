// every answer in the game is chosen, never typed (the owner, 23.12.2026), and a site of the village opens the page of its house, the very page the top view opens.
//   1. the hero is put at the sign of a site, F is pressed: the page of the house (/topics/<topic>/house/<which>) opens, with four buttons of answers and no field; a wrong answer is
//      chosen, then the right one; the round button of the corner leads back into the walk, to the sign.
//   2. the training "+" of the camp (a dialogue at the side of the walk, GameLesson): the same buttons, no field.
//   node scripts/browser/game-choices.mjs
// starts the headless shell by the common rules (browser.mjs) on CDP_PORT (9398 when not given), needs the dev server on :1273. out: shots/game-choices/
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9398;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(600000, "game-choices");
const OUT = new URL("../../shots/game-choices/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const SIZES = [
  { name: "wide", width: 1280, height: 800, mobile: false },
  { name: "across", width: 844, height: 390, mobile: true },
];
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

// what the task in hand offers: the buttons of answers, any field to type in, whether it is solved, the words told
const READ = `JSON.stringify({
  choices: [...document.querySelectorAll('[data-choice]')].map((b) => { const r = b.getBoundingClientRect(); return { value: b.dataset.choice, w: Math.round(r.width), h: Math.round(r.height), off: r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight }; }),
  inputs: document.querySelectorAll('#content input, #content textarea, [data-slot="game-lesson"] input').length,
  solved: !!document.querySelector('[data-task="next"]'),
  verdict: document.querySelector('[data-slot="verdict"]')?.innerText ?? "",
})`;
const choose = (value) => `(() => { const b = [...document.querySelectorAll('[data-choice]')].find((el) => el.dataset.choice === ${JSON.stringify(String(value))}); if (!b) return "none"; b.click(); return "ok"; })()`;

const browser = await launchBrowser({ port: PORT });
try {
  for (const size of SIZES) {
    const tab = await openTab(size.width, size.height, { mobile: size.mobile });
    const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
    const path = () => tab.evaluate(`location.pathname`);
    const walking = async () => {
      for (let n = 0; n < 60 && (await state()) !== "walk"; n++) await pause(500);
      await pause(1500);
    };
    const shoot = (name) => tab.shoot(`${OUT}${name}-${size.name}.png`);
    const read = async () => JSON.parse(await tab.evaluate(READ));
    const clickAt = async (selector) => {
      const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      if (!at) return false;
      for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
      return true;
    };
    // one step: the buttons are checked, a wrong one is chosen (shot), then the others until the step is solved (shot)
    const answerStep = async (name) => {
      for (let n = 0; n < 20 && (await read()).choices.length === 0; n++) await pause(300);
      const before = await read();
      say(before.inputs === 0, `${name} ${size.name}: поля для ввода нет (${before.inputs})`);
      say(before.choices.length === 4, `${name} ${size.name}: кнопок ответа ${before.choices.length}`);
      say(before.choices.every((c) => c.h >= 32 && c.w >= 32 && !c.off), `${name} ${size.name}: кнопки крупные и на экране ${JSON.stringify(before.choices.map((c) => `${c.value}:${c.w}x${c.h}${c.off ? " за экраном" : ""}`))}`);
      await shoot(`${name}-ask`);
      // in a house a wrong answer brings another example in place of this one, with numbers of its own: the numbers are read again after every try
      const tried = new Set();
      let shotWrong = false;
      for (let n = 0; n < 12; n++) {
        const offered = (await read()).choices.map((c) => c.value);
        const value = offered.find((v) => !tried.has(v)) ?? offered[0];
        tried.add(value);
        await tab.evaluate(choose(value));
        await pause(500);
        const now = await read();
        if (now.solved) break;
        if (offered.join() !== now.choices.map((c) => c.value).join()) tried.clear();
        if (!shotWrong) {
          await shoot(`${name}-wrong`);
          console.log(`    ${name} ${size.name}: выбран ${value}, сказано: ${now.verdict}`);
          shotWrong = true;
        }
      }
      const after = await read();
      say(after.solved, `${name} ${size.name}: шаг решён выбором`);
      if (after.solved) await shoot(`${name}-solved`);
    };

    await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
    await tab.goto("/castle", 1500);
    await tab.evaluate(`localStorage.clear(); "ok"`);
    await tab.goto("/castle", 6000);
    for (let n = 0; n < 30 && !(await tab.evaluate(`!!document.querySelector('[data-game="start.play"]')`)); n++) await pause(500);
    await clickAt('[data-game="start.play"]');
    await walking();
    // a new game may open the hero's screen first (pause.hero): the walk is then reached by __walkTo below
    console.log(`    ${size.name}: после «Играть» [${await state()}]`);
    const signs = await tab.evaluate(`JSON.stringify(window.__signs ? window.__signs() : [])`).then(JSON.parse);

    // ---------------------------------------------------------------- 1. a site of the village: F at its sign opens the page of its house
    const house = signs.find((s) => s.kind === "house");
    if (!house) say(false, `${size.name}: табличка домика не найдена`);
    else {
      await tab.evaluate(`window.__walkTo(${house.x}, ${house.z + 1.6}, Math.PI); "ok"`);
      await walking();
      say(await tab.evaluate(`!!document.querySelector('[data-game="sign.prompt"][data-sign="${house.id}"]')`), `домик ${size.name}: у таблички есть строка «Строить»`);
      await shoot("house-sign");
      for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, code: "KeyF", key: "f", windowsVirtualKeyCode: 70 });
      for (let n = 0; n < 30 && !(await path()).includes("/house/"); n++) await pause(300);
      await pause(2500);
      const at = await path();
      say(/^\/topics\/[^/]+\/house\/[ab]$/.test(at), `домик ${size.name}: F открыл страницу домика ${at}`);
      await answerStep("house");
      await clickAt('[data-task="next"]');
      await pause(800);
      await answerStep("house-2");
      // the round button of the corner: back into the walk, at the sign
      say(await clickAt('[data-game="home"]'), `домик ${size.name}: есть круглая кнопка возврата`);
      for (let n = 0; n < 40 && (await path()) !== "/"; n++) await pause(300);
      await walking();
      const back = await tab.evaluate(`!!document.querySelector('[data-game="sign.prompt"][data-sign="${house.id}"]')`);
      say((await state()) === "walk" && back, `домик ${size.name}: возврат в прогулку к той же табличке [${await state()}, ${await path()}]`);
      await shoot("house-back");
    }

    // ---------------------------------------------------------------- 2. a training of the camp, in the dialogue of the walk
    await tab.evaluate(`window.__walkTo(19.5, -33.7, Math.PI); "ok"`);
    await walking();
    say(await clickAt('[data-game="sign.prompt"][data-sign="camp.board"]'), `лагерь ${size.name}: строка у доски`);
    await pause(900);
    await tab.evaluate(`(() => { document.querySelector('[data-training="build"]')?.click(); return "ok"; })()`);
    await pause(600);
    await tab.evaluate(`(() => { document.querySelector('[data-example="addition"]')?.click(); return "ok"; })()`);
    await pause(3200);
    await answerStep("camp");

    const lines = [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools"));
    for (const l of lines) say(false, `console ${size.name}: ${l.slice(0, 300)}`);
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
