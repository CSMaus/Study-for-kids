// the signs of the world in the walk: node scripts/browser/sign-shots.mjs [width...]
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. it puts the hero at the sign of a site of the village and at the sign of the castle (the hook
// __walkTo of development), opens the task by the key of action, answers the tasks (the answers of the castle are on the page in development; a house is answered by its examples) and
// looks whether the house and the step of the castle are built. out: shots/signs/<name>-w<width>x<height>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";
import { dialogFit, dialogSize } from "./dialog-fit.mjs";

limit(420000, "sign-shots");
const OUT = new URL("../../shots/signs/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
// a size is a width (the height is 800) or "width x height", e.g. 844x390 for a phone on its side; an "m" at its end opens the tab as a phone (360x780m)
const sizes = process.argv.slice(2).filter(Boolean);
const SIZES = (sizes.length ? sizes : ["480", "1280"]).map((s) => {
  const [w, h] = s.replace(/m$/, "").split("x").map(Number);
  return [w, h || 800, s.endsWith("m")];
});
const browser = await launchBrowser();
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

for (const [w, h, mobile] of SIZES) {
  const tab = await openTab(w, h, { mobile });
  const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
  const has = (sel) => tab.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
  const click = async (sel) => {
    const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; el.scrollIntoView({ block: "center" }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    if (!at) return false;
    for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
    await pause(400);
    return true;
  };
  const key = async (code, keyName, vk) => {
    for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, code, key: keyName, windowsVirtualKeyCode: vk });
    await pause(500);
  };
  const type = async (text) => {
    await tab.evaluate(`(() => { const el = document.querySelector('[data-part="dialog"] input'); if (!el) return false; el.focus(); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, ${JSON.stringify(String(text))}); el.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
    await pause(150);
  };
  const walking = async () => {
    for (let n = 0; n < 60 && (await state()) !== "walk"; n++) await pause(500);
    await pause(1500);
  };
  const outside = () =>
    tab.evaluate(`[...document.querySelectorAll('[data-slot="game"] [data-part="dialog"], [data-slot="game"] [data-part="prompt"]')].filter((el) => { const r = el.getBoundingClientRect(); return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).length`);
  const shoot = async (name) => {
    await pause(300);
    await tab.shoot(`${OUT}${name}-w${w}x${h}.png`);
    const bad = await outside();
    say(bad === 0, `${name} w${w} [${await state()}]${bad ? ": диалог или подсказка за окном" : ""}`);
    // every word of the open dialogue is seen or reached by scrolling its body, and nothing is cut at the side
    const cut = await dialogFit(tab);
    say(cut.length === 0, `${name} ${w}x${h}: ${cut.length ? "не весь текст окна читается" : "весь текст окна читается"} (${await dialogSize(tab)})${cut.length ? "\n      " + cut.join("\n      ") : ""}`);
  };

  await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
  await tab.goto("/castle", 1500);
  await tab.evaluate(`localStorage.clear(); "ok"`);
  await tab.goto("/castle", 6000);
  await click('[data-game="start.play"]');
  await walking();
  const signs = await tab.evaluate(`JSON.stringify(window.__signs ? window.__signs() : [])`).then(JSON.parse);
  say(signs.length >= 5, `табличек в мире: ${signs.length}`);

  // ------------------------------------------------------------------ the sign of the castle: the task of its next step
  const castle = signs.find((s) => s.id === "castle.sign");
  await tab.evaluate(`window.__walkTo(${castle.x}, ${castle.z + 3}, Math.PI); "ok"`);
  await walking();
  say(await has('[data-game="sign.prompt"][data-sign="castle.sign"]'), `у таблички замка есть подсказка w${w}`);
  await shoot("castle-prompt");
  await key("KeyF", "f", 70);
  // the sign of the castle leads to the view from above, with the castle's dialogue of building: "build" first, then the camera goes to the place of the step, then the task
  for (let n = 0; n < 30 && !(await has('[data-game="sign.dialog"] [data-castle="aim"]')); n++) await pause(500);
  say((await state()) === "overview", `клавиша действия у таблички замка открывает вид сверху [${await state()}]`);
  say(await has('[data-game="sign.dialog"] [data-castle="aim"]'), "в виде сверху открыто окно постройки с кнопкой «Строить»");
  await shoot("castle-aim");
  await click('[data-castle="aim"]');
  await pause(2500);
  say(await has('[data-slot="castle-task"], [data-castle="next"]'), "после «Строить» камера у места шага и задан вопрос");
  await shoot("castle-task");
  const answer = await tab.evaluate(`document.querySelector('[data-slot="castle-task"]')?.dataset.answer ?? null`);
  if (answer !== null) {
    // the hint leads to the answer in words and shows the task drawn as squares
    await click('[data-task="hint"]');
    say(await has('[data-part="hint"] [data-slot="task-picture"]'), `в подсказке есть картинка w${w}`);
    await shoot("castle-hint");
    // the answer is chosen from the buttons (23.12.2026): a wrong one first, then the right one
    const wrong = await tab.evaluate(`[...document.querySelectorAll('[data-slot="castle-task"] [data-choice]')].map((b) => b.dataset.choice).find((n) => n !== ${JSON.stringify(answer)}) ?? null`);
    if (wrong !== null) await click(`[data-slot="castle-task"] [data-choice="${wrong}"]`);
    await shoot("castle-task-wrong");
    await click(`[data-slot="castle-task"] [data-choice="${answer}"]`);
    await shoot("castle-task-right");
  }
  const before = await tab.evaluate(`JSON.parse(localStorage.getItem("kids_state") ?? "{}").progress?.castle ? JSON.stringify(JSON.parse(localStorage.getItem("kids_state")).progress.castle).length : 0`);
  say(await click('[data-castle="next"]'), "кнопка «Строить» после верного ответа");
  // the step is shown being built from above (the view of the castle), block by block: a picture while it grows and one when it stands; "into the game" brings the walk back
  await pause(900);
  await shoot("castle-growing-1");
  await pause(900);
  await shoot("castle-growing-2");
  await pause(2400);
  const after = await tab.evaluate(`JSON.parse(localStorage.getItem("kids_state") ?? "{}").progress?.castle ? JSON.stringify(JSON.parse(localStorage.getItem("kids_state")).progress.castle).length : 0`);
  say(after > before, `шаг замка записан (запись ${before} → ${after})`);
  say(await has('[data-castle="walk"]'), "после «Строить» показан вид сверху на стройку замка");
  await shoot("castle-built-view");
  // the dialogue stays after a step with the task of the next one at once, with no "build" between
  say(await has('[data-game="sign.dialog"] [data-slot="castle-task"], [data-game="sign.dialog"] [data-castle="next"]'), "после постройки шага сразу следующий вопрос");
  say(!(await has('[data-game="sign.dialog"] [data-castle="aim"]')), "между вопросами нет кнопки «Строить»");
  await click('[data-game="sign.dialog"] [data-part="dialog-close"]');
  await click('[data-castle="walk"]');
  await walking();
  say((await state()) === "walk", `«В игру» возвращает в прогулку [${await state()}]`);

  // ------------------------------------------------------------------ a sign of the village: the tasks of its house
  const house = signs.find((s) => s.kind === "house");
  await tab.evaluate(`window.__walkTo(${house.x}, ${house.z + 1.6}, Math.PI); "ok"`);
  await walking();
  say(await has(`[data-game="sign.prompt"][data-sign="${house.id}"]`), `у таблички домика есть подсказка w${w}`);
  await shoot("house-prompt");
  await click('[data-game="sign.prompt"]');
  say((await state()) === "pause.task", `нажатие на подсказку открывает задачки домика [${await state()}]`);
  await shoot("house-task");
  // the examples of the house are on the page in development ("7+5|12-4|…"): each is answered by its value
  const examples = await tab.evaluate(`document.querySelector('[data-slot="game-lesson"]')?.dataset.examples ?? ""`);
  const values = examples.split("|").filter(Boolean).map((e) => { const m = /^(\d+)\s*([+\-x×*])\s*(\d+)$/.exec(e); if (!m) return null; const a = Number(m[1]), b = Number(m[3]); return m[2] === "+" ? a + b : m[2] === "-" ? a - b : a * b; });
  console.log(`    примеры домика: ${examples || "нет"}`);
  let steps = 0;
  for (; steps < 80; steps++) {
    const phase = await tab.evaluate(`document.querySelector('[data-slot="game-lesson"]')?.dataset.phase ?? "none"`);
    if (phase === "finished" || phase === "none") break;
    if (phase === "solved") { await click('[data-task="next"]'); continue; }
    // the number asked for is tried from the values of the examples and their parts; a wrong try costs nothing
    const tries = [...new Set([...values.filter((v) => v !== null), ...examples.split(/[|+\-x×*]/).map(Number).filter((n) => !Number.isNaN(n)), ...Array.from({ length: 21 }, (_, n) => n)])];
    let done = false;
    for (const value of tries) {
      await type(value);
      await key("Enter", "Enter", 13);
      if ((await tab.evaluate(`document.querySelector('[data-slot="game-lesson"]')?.dataset.phase`)) !== "asking") { done = true; break; }
    }
    if (steps === 0 || steps === 6 || steps === 12) await shoot(`house-task-answered-${steps}`);
    if (steps === 0) say(await has('[data-game="sign.scene"] canvas'), "за диалогом показана картинка стройки домика");
    if (!done) break;
  }
  const finished = (await tab.evaluate(`document.querySelector('[data-slot="game-lesson"]')?.dataset.phase ?? "none"`)) === "finished";
  say(finished, `домик достроен задачками (${steps} шагов)`);
  await shoot("house-finished");
  if (finished) {
    await click('[data-game="lesson.done"]');
    await walking();
    await tab.evaluate(`window.__walkTo(${house.x}, ${house.z + 7}, Math.PI); "ok"`);
    await walking();
    await shoot("house-built");
  }
  for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
  await tab.close();
}
await browser.stop();
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
