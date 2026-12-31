// a press on the picture beside the window of building shuts it; a drag of the picture does not, nor a press while the right answer is building its step.
//   node scripts/browser/press-away.mjs      (SIZE=1280x800, NIGHT=1). needs the dev server on :1273; out: shots/press-away/<size>-<name>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(110000, "press-away");
const OUT = new URL("../../shots/press-away/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SIZE = process.env.SIZE ?? "1280x800";
const [W, H] = SIZE.split("x").map(Number);
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
const browser = await launchBrowser();
try {
  const tab = await openTab(W, H);
  const has = (sel) => tab.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
  const until = async (sel, ms, wanted = true) => {
    for (let t = 0; t < ms; t += 200) {
      if ((await has(sel)) === wanted) return true;
      await pause(200);
    }
    return (await has(sel)) === wanted;
  };
  const press = (sel) => tab.evaluate(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return false; b.click(); return true; })()`);
  const mouse = (type, x, y) => tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  /** a place of the picture with nothing over it to press: looked for from the left, away from the window */
  const free = (share) => tab.evaluate(`JSON.stringify((() => { for (let x = 0.12; x < 0.6; x += 0.04) { const at = [innerWidth * x, innerHeight * ${share}]; const el = document.elementFromPoint(...at); if (el && !el.closest('[data-ui], button, a, input, [role="dialog"]')) return at; } return null; })())`).then(JSON.parse);
  const touch = async (share, drag = 0) => {
    const at = await free(share);
    if (!at) return say(false, `на высоте ${share} нет пустого места`);
    await mouse("mousePressed", ...at);
    for (let k = 1; drag && k <= 6; k++) await mouse("mouseMoved", at[0] + (drag * k) / 6, at[1]);
    await mouse("mouseReleased", at[0] + drag, at[1]);
    await pause(500);
  };
  const WINDOW = '[data-game="sign.dialog"]';

  await tab.goto(`/castle${process.env.NIGHT ? "?night=1" : ""}`, 1500);
  await tab.evaluate(`localStorage.clear(); localStorage.setItem("i18nextLng", "ru"); "ok"`);
  await tab.goto(`/castle${process.env.NIGHT ? "?night=1" : ""}`, 1500);
  await until('[data-game="start.play"]', 20000);
  const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
  for (let n = 0; n < 40 && (await state()) !== "walk"; n++) {
    if (!(await press('[data-game="look.done"]'))) await press('[data-game="start.play"]');
    await pause(500);
  }
  await pause(1200);
  const sign = JSON.parse(await tab.evaluate(`JSON.stringify((window.__signs?.() ?? []).find((s) => s.id === "castle.sign") ?? null)`));
  const open = async () => {
    // (a shut window leaves the view from above: there the castle itself is pressed, which stands about the middle of the picture)
    if ((await state()) === "overview") {
      for (const [x, y] of H < 500 ? [[0.492, 0.3], [0.5, 0.29], [0.49, 0.32]] : [[0.582, 0.32], [0.56, 0.32], [0.6, 0.31], [0.58, 0.35]]) {
        for (const type of ["mousePressed", "mouseReleased"]) await mouse(type, W * x, H * y);
        if (await until(WINDOW, 1500)) break;
      }
      await pause(1000);
      return has(WINDOW);
    }
    if (!(await has('[data-game="sign.prompt"][data-sign="castle.sign"]'))) await tab.evaluate(`window.__walkTo(${sign.x}, ${sign.z + 3}, Math.PI); "ok"`);
    await until('[data-game="sign.prompt"][data-sign="castle.sign"]', 8000);
    await press('[data-game="sign.prompt"]');
    const ok = await until(WINDOW, 15000);
    await pause(1200);
    return ok;
  };

  say(await open(), "окно стройки замка открыто");
  await tab.shoot(`${OUT}${SIZE}-open.png`);
  await touch(0.6, 90);
  say(await has(WINDOW), "повернул картинку: окно осталось");
  await touch(0.6);
  say(!(await has(WINDOW)), `щелчок по земле: окно закрыто (${await state()})`);
  await pause(1200);
  await tab.shoot(`${OUT}${SIZE}-shut.png`);

  say(await open(), "окно открывается снова");
  await touch(0.12);
  say(!(await has(WINDOW)), `щелчок по небу или дали: окно закрыто (${await state()})`);
  await pause(1200);

  say(await open(), "окно открыто в третий раз");
  await press('[data-castle="aim"]');
  await until('[data-slot="castle-task"]', 5000);
  await pause(1200);
  const answer = await tab.evaluate(`document.querySelector('[data-slot="castle-task"]')?.dataset.answer ?? null`);
  await press(`[data-choice="${answer}"]`);
  await pause(300);
  await touch(0.6);
  say(await has(WINDOW), "щелчок сразу после верного ответа ничего не обрывает");
  say(await until('[data-castle="on"]', 9000), "часть построена, есть «Далее»");
  await touch(0.6);
  say(!(await has(WINDOW)), "после постройки щелчок закрывает окно");
  for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("[tanstack-router]") && !l.includes("code-split")).slice(0, 5)) say(false, `консоль ${l.slice(0, 300)}`);
  await tab.close();
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await browser.stop();
}
process.exit(red ? 1 : 0);
