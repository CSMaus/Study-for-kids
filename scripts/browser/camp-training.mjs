// the trainings of the camp: node scripts/browser/camp-training.mjs [width x height...]
// starts the headless shell by the common rules (browser.mjs), needs the dev server on :1273. the hero is put by the board of the camp, its prompt is pressed, the window of the
// trainings is shot, then the examples of building, then the training of the sign "+" a moment after it begins (the camera flying in) and when it has arrived.
// a wrong answer and the hint are shot last. every open dialogue is checked to be readable whole (dialog-fit.mjs). out: shots/camp/training-<name>-w<width>x<height>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";
import { dialogFit, dialogSize } from "./dialog-fit.mjs";

limit(300000, "camp-training");
const OUT = new URL("../../shots/camp/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
// an "m" at the end of a size opens the tab as a phone (360x780m)
const sizes = process.argv.slice(2).filter(Boolean);
const SIZES = (sizes.length ? sizes : ["1280"]).map((s) => {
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
  // every word of the open dialogue is seen or reached by scrolling its body, and nothing is cut at the side
  const fits = async (name) => {
    const cut = await dialogFit(tab);
    say(cut.length === 0, `${name} ${w}x${h}: ${cut.length ? "не весь текст окна читается" : "весь текст окна читается"} (${await dialogSize(tab)})${cut.length ? "\n      " + cut.join("\n      ") : ""}`);
  };
  const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
  const walking = async () => {
    for (let n = 0; n < 60 && (await state()) !== "walk"; n++) await pause(500);
    await pause(1500);
  };
  const press = (selector) => tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return "none"; el.click(); return "ok"; })()`);
  await tab.goto("/castle", 1500);
  await tab.evaluate(`localStorage.clear(); localStorage.setItem("i18nextLng", "ru"); "ok"`);
  await tab.goto("/castle", 6000);
  const at = await tab.evaluate(`(() => { const el = document.querySelector('[data-game="start.play"]'); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  if (at) for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", clickCount: 1 });
  await walking();
  // a step in front of the board (CAMP_SPOTS.board, src/lib/campYard.ts), facing it as one comes from the gate: north, a yaw of a half turn (0 faces south)
  await tab.evaluate(`window.__walkTo(19.5, -33.7, Math.PI); "ok"`);
  await walking();
  say((await press('[data-game="sign.prompt"][data-sign="camp.board"]')) === "ok", "у доски есть строка «Выбрать тренировку»");
  await pause(800);
  await tab.shoot(`${OUT}training-choice-w${w}x${h}.png`);
  await fits("choice");
  say((await press('[data-training="build"]')) === "ok", "в окне есть карточка «Строительство»");
  await pause(500);
  await tab.shoot(`${OUT}training-build-w${w}x${h}.png`);
  await fits("build");
  say((await press('[data-example="addition"]')) === "ok", "есть карточка со знаком «+»");
  await pause(700);
  await tab.shoot(`${OUT}training-fly-w${w}x${h}.png`);
  await pause(2500);
  await tab.shoot(`${OUT}training-run-w${w}x${h}.png`);
  say((await tab.evaluate(`document.querySelector('[data-game="camp.dialog"]') ? "ok" : "none"`)) === "ok", "тренировка открыта в окне сбоку");
  await fits("run");
  // a wrong answer and the hint: the verdict and the words of the hint are read too
  await tab.evaluate(`(() => { const el = document.querySelector('[data-part="dialog"] input'); if (!el) return "none"; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, "999"); el.dispatchEvent(new Event("input", { bubbles: true })); return "ok"; })()`);
  await press('[data-part="dialog"] [data-task="submit"]');
  await pause(400);
  await press('[data-part="dialog"] [data-task="hint"]');
  await pause(500);
  await tab.shoot(`${OUT}training-hint-w${w}x${h}.png`);
  await fits("hint");
}
await browser.stop();
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
