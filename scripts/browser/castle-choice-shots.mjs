// the stories of the castle are answered by choosing, never by typing (the owner, 23.12.2026): node scripts/browser/castle-choice-shots.mjs
//   1. the walk: the hero is put at the sign of the castle, F is pressed, "build" is pressed, and the story of the step stands with four buttons of answers and no field;
//   2. the view from above: the castle is pressed in the picture, "build", and the same story with the same panel.
// in each a wrong answer is chosen, then the right one, and "build" is there. starts the headless shell by the common rules (browser.mjs) on CDP_PORT (9396 when not given),
// needs the dev server on :1273. out: shots/castle-choices/<way>-<what>-<width>x<height>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(600000, "castle-choice-shots");
const OUT = new URL("../../shots/castle-choices/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const SIZES = [
  { width: 1280, height: 800, mobile: false },
  { width: 844, height: 390, mobile: true },
];
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

const TASK = '[data-slot="castle-task"]';
// what the story offers: its buttons of answers (and whether each is on the screen), any field to type in, its phase, the words told
const READ = `JSON.stringify((() => {
  const t = document.querySelector('${TASK}');
  if (!t) return null;
  return {
    key: t.dataset.taskKey, phase: t.dataset.phase, answer: t.dataset.answer ?? null,
    choices: [...t.querySelectorAll('[data-choice]')].map((b) => { const r = b.getBoundingClientRect(); return { value: b.dataset.choice, w: Math.round(r.width), h: Math.round(r.height) }; }),
    inputs: document.querySelectorAll('[data-game="sign.dialog"] input, [data-game="sign.dialog"] textarea').length,
    verdict: t.querySelector('[data-slot="verdict"], [aria-live]')?.textContent?.trim() ?? "",
    build: !!t.querySelector('[data-castle="next"]'),
  };
})())`;

const browser = await launchBrowser({ port: PORT });
try {
  for (const { width: w, height: h, mobile } of SIZES) {
    const size = `${w}x${h}`;
    // `--walk` or `--above` takes one way alone
    const only = process.argv.find((a) => a === "--walk" || a === "--above")?.slice(2);
    for (const way of only ? [only] : ["walk", "above"]) {
      const tab = await openTab(w, h, { mobile });
      const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
      const has = (sel) => tab.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
      const at = (sel) => tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; el.scrollIntoView({ block: "nearest" }); const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      const tap = async (x, y) => {
        await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
        for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
        await pause(500);
      };
      const click = async (sel) => {
        const p = await at(sel);
        if (!p) return false;
        await tap(p[0], p[1]);
        return true;
      };
      const key = async (code, k, vk) => {
        for (const type of ["keyDown", "keyUp"]) await tab.send("Input.dispatchKeyEvent", { type, code, key: k, windowsVirtualKeyCode: vk });
        await pause(500);
      };
      const until = async (test, tries = 40) => {
        for (let n = 0; n < tries; n++) {
          if (await test()) return true;
          await pause(500);
        }
        return false;
      };
      const shoot = async (what) => {
        await pause(400);
        const file = `${OUT}${way}-${what}-${size}.png`;
        await tab.shoot(file);
        console.log(`    снимок ${file}`);
      };
      const read = async () => JSON.parse((await tab.evaluate(READ)) ?? "null");

      await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
      await tab.goto("/castle", 1500);
      await tab.evaluate(`localStorage.clear(); localStorage.setItem("i18nextLng", "ru"); "ok"`);
      await tab.goto("/castle", 6000);

      if (way === "walk") {
        await click('[data-game="start.play"]');
        for (let n = 0; n < 40 && (await state()) !== "walk"; n++) {
          if (await has('[data-game="look.done"]')) await tab.evaluate(`document.querySelector('[data-game="look.done"]').click(); "ok"`);
          await pause(500);
        }
        await pause(1500);
        say((await state()) === "walk", `${size} прогулка [${await state()}]`);
        const signs = JSON.parse(await tab.evaluate(`JSON.stringify(window.__signs ? window.__signs() : [])`));
        const castle = signs.find((s) => s.id === "castle.sign");
        if (!castle) {
          say(false, `${size} табличка замка не найдена`);
          await tab.close();
          continue;
        }
        await tab.evaluate(`window.__walkTo(${castle.x}, ${castle.z + 3}, Math.PI); "ok"`);
        await pause(2000);
        await key("KeyF", "f", 70);
      } else {
        await click('[data-game="start.overview"]');
        await until(async () => (await state()) === "overview");
        await pause(3500);
        // the castle stands behind the village, at the top of the picture: the picture is dragged down by a finger's way, as a child does, so it comes into the middle
        const drag = async (x, y0, y1) => {
          await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y: y0, button: "left", buttons: 1, clickCount: 1 });
          for (let s = 1; s <= 10; s++) await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y: y0 + ((y1 - y0) * s) / 10, button: "left", buttons: 1 });
          await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y: y1, button: "left", buttons: 0, clickCount: 1 });
          await pause(1500);
        };
        // a screen as low as a phone on its side needs the way twice
        for (let n = 0; n < (h < 500 ? 2 : 1); n++) await drag(Math.round(w / 2), Math.round(h * 0.3), Math.round(h * 0.9));
        // and taken farther, by the wheel, so the whole castle is in the picture
        await tab.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: Math.round(w / 2), y: Math.round(h / 2), deltaX: 0, deltaY: Number(process.env.WHEEL ?? 600) });
        await pause(2000);
        await shoot("overview");
        if (process.argv.includes("--look")) {
          await tab.close();
          continue;
        }
        // the castle is pressed in the picture: the points of its ground (POINTS, fractions of the screen, "x,y;x,y") are tried until its dialogue opens
        let opened = false;
        const points = (process.env[`POINTS_${w}`] ?? (h < 500 ? "0.56,0.27;0.5,0.28;0.6,0.27" : "0.51,0.11;0.55,0.08")).split(";").map((p) => p.split(",").map(Number));
        for (const [fx, fy] of points) {
          await tap(Math.round(w * fx), Math.round(h * fy));
          await pause(700);
          if (await has('[data-game="sign.dialog"]')) {
            opened = true;
            break;
          }
        }
        say(opened, `${size} в виде сверху нажатие на замок открывает окно постройки`);
      }

      await until(() => has('[data-game="sign.dialog"] [data-castle="aim"]'), 30);
      await click('[data-game="sign.dialog"] [data-castle="aim"]');
      await until(() => has(TASK), 20);
      await pause(2000);
      const first = await read();
      if (!first) {
        say(false, `${way} ${size}: вопрос замка не открылся`);
        await shoot("missing");
        await tab.close();
        continue;
      }
      const values = first.choices.map((c) => Number(c.value));
      say(first.inputs === 0, `${way} ${size}: в окне нет поля ввода (${first.inputs})`);
      say(values.length === 4 && new Set(values).size === 4, `${way} ${size}: четыре разных ответа ${JSON.stringify(values)} (${first.key})`);
      say(values.includes(Number(first.answer)), `${way} ${size}: верный ответ ${first.answer} среди кнопок`);
      say(first.choices.every((c) => c.w >= 44 && c.h >= 44), `${way} ${size}: кнопки не меньше 44 px ${JSON.stringify(first.choices.map((c) => `${c.w}x${c.h}`))}`);
      await shoot("task");

      const wrong = first.choices.map((c) => c.value).find((v) => v !== first.answer);
      await click(`${TASK} [data-choice="${wrong}"]`);
      const afterWrong = await read();
      say(afterWrong?.phase === "asking" && !afterWrong.build, `${way} ${size}: неверный ${wrong}: «${afterWrong?.verdict}», строить нельзя`);
      await shoot("wrong");

      await click(`${TASK} [data-choice="${first.answer}"]`);
      const afterRight = await read();
      say(afterRight?.phase === "solved" && afterRight.build, `${way} ${size}: верный ${first.answer}: «${afterRight?.verdict}», есть «Строить»`);
      await shoot("right");

      for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
      await tab.close();
    }
  }
} finally {
  await browser.stop();
}
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
