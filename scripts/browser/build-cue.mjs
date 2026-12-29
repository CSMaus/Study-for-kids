// the call before the building (src/world/cue.ts): a right answer is given and frames are shot while the place lights up, the part grows and "next" comes. a house first, then two steps of
// the castle in the view from above.
//   node scripts/browser/build-cue.mjs
// SIZE=844x390, LANG_UI=ru, ONLY=house|castle, HOUSE=multiplication/a, NIGHT=1. needs the dev server on :1273; out: shots/build-cue/<name>-<size>-<ms>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";
import { READ_STEP, answersOf } from "./walk.mjs";

limit(150000, "build-cue");
const OUT = new URL("../../shots/build-cue/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SIZE = process.env.SIZE ?? "1280x800";
const [W, H] = SIZE.split("x").map(Number);
const LANG = process.env.LANG_UI ?? "ru";
const ONLY = process.env.ONLY ?? "";
const [TOPIC, WHICH] = (process.env.HOUSE ?? "multiplication/a").split("/");
/** when the frames are shot, in milliseconds from the answer */
const AT = [150, 700, 1200, 1650, 2300, 3600];
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

const browser = await launchBrowser();
try {
  const tab = await openTab(W, H, { mobile: H < 500 });
  await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: LANG });
  const has = (sel) => tab.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
  const until = async (sel, ms) => {
    for (let n = 0; n < ms / 200 && !(await has(sel)); n++) await pause(200);
    return has(sel);
  };
  const press = (sel) => tab.evaluate(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return false; b.click(); return true; })()`);
  const series = async (name, answer, next) => {
    const t0 = Date.now();
    say(await press(`[data-choice="${answer}"]`), `${name}: нажат ответ ${answer}`);
    let early = false;
    for (const at of AT) {
      await pause(Math.max(0, t0 + at - Date.now()));
      if (at < 1600) early ||= await has(next);
      await tab.shoot(`${OUT}${name}-${SIZE}-${String(at).padStart(4, "0")}.png`);
    }
    say(!early, `${name}: пока место светится, кнопки «Далее» нет`);
    say(await until(next, 3000), `${name}: после постройки есть кнопка «Далее»`);
  };

  /** the player turns the camera by a drag: the button that brings the view back comes with its words, and goes when it is pressed */
  const turned = async (name, x, y) => {
    const BACK = '[data-slot="camera-tools"][data-moved] [data-tool="reset"]';
    say(!(await has(BACK)), `${name}: камеру не трогали, кнопки «Исходный вид» нет`);
    const mouse = (type, dx) => tab.send("Input.dispatchMouseEvent", { type, x: W * x + dx, y: H * y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
    await mouse("mousePressed", 0);
    for (let n = 1; n <= 8; n++) await mouse("mouseMoved", n * 15);
    await mouse("mouseReleased", 120);
    await pause(500);
    const at = JSON.parse(await tab.evaluate(`JSON.stringify((() => { const b = document.querySelector(${JSON.stringify(BACK)}); if (!b) return null; const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), text: b.textContent, free: b.contains(top) }; })())`));
    say(at?.free && at.w >= 44 && at.h >= 44, `${name}: камера повёрнута, кнопка ${JSON.stringify(at)}`);
    await tab.shoot(`${OUT}${name}-turned-${SIZE}.png`);
    await press(BACK);
    await pause(1600);
    say(!(await has(BACK)), `${name}: вид вернулся, кнопка ушла`);
    await tab.shoot(`${OUT}${name}-home-${SIZE}.png`);
  };

  if (ONLY !== "castle") {
    await tab.goto(`/topics/${TOPIC}/house/${WHICH}?seed=31`, 6000);
    for (let n = 1; n <= 2; n++) {
      const step = JSON.parse(await tab.evaluate(READ_STEP));
      const answers = await answersOf(tab.evaluate, `${TOPIC}/house-${WHICH}`);
      await series(`house-${n}`, answers?.[step.at - 1], '[data-task="next"]');
      await press('[data-task="next"]');
      await pause(1800);
    }
    await turned("house", 0.2, 0.7);
  }
  if (ONLY !== "house") {
    await tab.goto("/castle", 5000);
    say(await until('[data-game="start.play"]', 20000), "начальный экран");
    const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
    // a new game opens the editor of the hero over the walk, and its "done" goes into the walk
    for (let n = 0; n < 40 && (await state()) !== "walk"; n++) {
      if (!(await press('[data-game="look.done"]'))) await press('[data-game="start.play"]');
      await pause(700);
    }
    await pause(1500);
    const sign = JSON.parse(await tab.evaluate(`JSON.stringify((window.__signs?.() ?? []).find((s) => s.id === "castle.sign") ?? null)`));
    say(!!sign, `прогулка началась (${await state()}), табличка замка есть`);
    await tab.evaluate(`window.__walkTo(${sign.x}, ${sign.z + 3}, Math.PI); "ok"`);
    await until('[data-game="sign.prompt"][data-sign="castle.sign"]', 8000);
    await press('[data-game="sign.prompt"]');
    say(await until('[data-castle="aim"]', 20000), "окно стройки замка открыто");
    await pause(1500);
    await press('[data-castle="aim"]');
    await until('[data-slot="castle-task"]', 4000);
    await pause(1500);
    for (let n = 1; n <= 2; n++) {
      const answer = await tab.evaluate(`document.querySelector('[data-slot="castle-task"]')?.dataset.answer ?? null`);
      await series(`castle-${n}`, answer, '[data-castle="on"]');
      await press('[data-castle="on"]');
      await pause(900);
      say(await has('[data-slot="castle-task"][data-phase="asking"]'), `castle-${n}: «Далее» открывает следующий вопрос`);
    }
    // how fast the pictures come here, and how long the last wall still grows: a slow browser grows it slowly
    const fps = await tab.evaluate(`new Promise((done) => { let n = 0; const t0 = performance.now(); const tick = () => { n++; performance.now() - t0 < 1000 ? requestAnimationFrame(tick) : done(n); }; requestAnimationFrame(tick); })`);
    console.log(`    кадров в секунду ${fps}, частей стоит ${await tab.evaluate(`JSON.stringify(window.__castle?.built?.() ?? null)`)}`);
    const eye = () => tab.evaluate(`JSON.stringify(window.__castle?.view?.()?.camera?.pose?.position?.map(Math.round) ?? null)`);
    const from = await eye();
    await turned("castle", 0.2, 0.6);
    await pause(1500);
    say(from === (await eye()), `castle: камера вернулась туда, где была: ${from} и ${await eye()}`);
    await tab.shoot(`${OUT}castle-after-${SIZE}.png`);
  }
  for (const line of [...new Set(tab.lines)].filter((l) => !l.includes("code-split"))) say(false, `консоль: ${line}`);
  await tab.close();
} catch (err) {
  red++;
  console.error(String(err?.stack ?? err));
} finally {
  await browser.stop();
}
process.exit(red ? 1 : 0);
