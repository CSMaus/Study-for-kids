// the pages the village opens (the sandbox, the trainings of the four topics, the houses of the two plots) at three screens: 1280x800, 844x390 (a phone held across) and 390x844 (a phone
// held upright, where only the hint to turn the phone is checked: it covers the whole screen). each page across is shot at its start, in the middle (two answers given, or a few
// blocks put in the sandbox) and at its end, and each shot is checked:
//   - the line over the picture (the example, data-slot="stage-say") is wholly on the screen and nothing of the page lies over it (the panel, the camera's buttons, the round button);
//   - the picture of the world is seen: at least a third of the place of the world is the world itself, not a panel over it;
//   - nothing runs past the right edge of the screen, and the line over the picture does not run past its own box;
//   - no key is written in [brackets], and no button is smaller than 32 px;
//   - nothing was thrown in the console.
// starts the headless shell by the common rules (browser.mjs) on CDP_PORT (9396 when not given), needs the dev server on :1273.
//   node scripts/browser/training-pages.mjs [out-folder] [only]     out: shots/<out-folder>/ (default training-pages); `only` keeps the pages whose name holds it
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { READ_STEP, answersOf, press, solve, startScript } from "./walk.mjs";

const PORT = Number(process.env.CDP_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(900000, "training-pages");
const OUT = new URL(`../../shots/${process.argv[2] ?? "training-pages"}/`, import.meta.url).pathname;
const ONLY = process.argv[3] ?? "";
mkdirSync(OUT, { recursive: true });

// the game is played only across (the owner, 23.12.2026): a phone held upright gets no page of its own, only the hint to turn it over the whole screen (`turn`), and that is checked
const SIZES = [
  { name: "wide", width: 1280, height: 800, mobile: false },
  { name: "across", width: 844, height: 390, mobile: true },
  { name: "upright", width: 390, height: 844, mobile: true, turn: true },
];
const PAGES = [
  { name: "sandbox", address: "/sandbox" },
  // the tab "Пример" of the sandbox: an example typed and shown step by step; on a screen that is touched, also with the pad of figures open
  { name: "sandbox-example", address: "/sandbox", example: true },
  ...["addition", "subtraction", "multiplication", "division"].map((topic) => ({ name: `${topic}-lesson`, address: `/topics/${topic}/lesson`, route: `${topic}/lesson` })),
  ...["addition", "multiplication"].flatMap((topic) => ["a", "b"].map((which) => ({ name: `${topic}-house-${which}`, address: `/topics/${topic}/house/${which}`, route: `${topic}/house-${which}` }))),
].filter((page) => page.name.includes(ONLY));

// what is measured on the page: the boxes, and what lies on top at points of the line and of the world
const MEASURE = `(() => {
  const W = innerWidth, H = innerHeight;
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width && r.height ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; };
  const world = document.querySelector('[data-slot="stage-world"]');
  const say = document.querySelector('[data-slot="stage-say"]');
  const bad = [];
  const sayBox = box(say);
  // the line lets a pointer through to the camera, so it is never what a point finds: it is made to take the pointer while it is measured
  if (say) say.style.pointerEvents = "auto";
  if (say && sayBox) {
    if (sayBox.x < -1 || sayBox.y < -1 || sayBox.x + sayBox.w > W + 1 || sayBox.y + sayBox.h > H + 1) bad.push("строка примера выходит за экран");
    // every line of text of the line over the picture is tried at points: what lies on top there must be the line itself
    let covered = [];
    for (const el of say.querySelectorAll("p, span, div")) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || el.children.length) continue;
      for (const fx of [0.05, 0.5, 0.95]) for (const fy of [0.2, 0.8]) {
        const x = r.left + r.width * fx, y = r.top + r.height * fy;
        if (x < 0 || y < 0 || x >= W || y >= H) { covered.push("за экраном"); continue; }
        const top = document.elementFromPoint(x, y);
        if (top && !say.contains(top)) covered.push((top.closest("[data-slot]")?.getAttribute("data-slot") ?? top.tagName) + "@" + Math.round(x) + "," + Math.round(y));
      }
      if (el.scrollWidth > el.clientWidth + 2) bad.push("строка примера не помещается в свою рамку");
    }
    if (covered.length) bad.push("строку примера закрывает: " + [...new Set(covered)].slice(0, 4).join(" "));
  }
  if (say) say.style.pointerEvents = "";
  // the panel must not lie over the place of the world: the part of the world's box that a panel covers
  const panel = document.querySelector('[data-slot="stage"] > [data-slot="task"], [data-slot="stage"] > [data-slot="side"]');
  const pb = box(panel), wb0 = box(world);
  if (pb && wb0) {
    const ix = Math.max(0, Math.min(pb.x + pb.w, wb0.x + wb0.w) - Math.max(pb.x, wb0.x)), iy = Math.max(0, Math.min(pb.y + pb.h, wb0.y + wb0.h) - Math.max(pb.y, wb0.y));
    if (ix * iy > wb0.w * wb0.h * 0.02) bad.push("панель лежит на картинке мира: " + Math.round(ix * iy / (wb0.w * wb0.h) * 100) + "% её площади");
    if (pb.x < -1 || pb.y < -1 || pb.x + pb.w > W + 1 || pb.y + pb.h > H + 1) bad.push("панель выходит за экран");
  }
  // the field of the answer and every button of a task (answer, hint, and at the end "again", to the house, to the village, to the topic) are seen in the panel as it stands, not
  // scrolled out of it (the sandbox's panel of tools may scroll: it is a box of tools, not a task)
  for (const el of document.querySelectorAll('[data-slot="task"] input, [data-slot="task"] button, [data-slot="task"] a[href]')) {
    const r = box(el);
    if (r && pb && (r.y < pb.y - 1 || r.y + r.h > pb.y + pb.h + 1)) bad.push("не видно без прокрутки: " + (el.tagName === "INPUT" ? "поле ответа" : "«" + el.innerText.trim() + "»"));
  }
  // the camera's buttons are not under a panel
  for (const t of document.querySelectorAll('[data-slot="camera-tools"] [data-slot="tool"]')) {
    const r = t.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (!top || !t.contains(top)) bad.push("кнопку камеры закрывает " + (top?.closest("[data-slot]")?.getAttribute("data-slot") ?? "что-то"));
  }
  // the world: a grid of points over its place that is on the screen, and how many of them are the world (its picture or the line over it), not a panel or a button
  let seen = 0, all = 0;
  const wb = box(world);
  if (world && wb) {
    for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
      const x = wb.x + wb.w * i / 12, y = wb.y + wb.h * j / 12;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      all++;
      const top = document.elementFromPoint(x, y);
      if (top && world.contains(top) && !top.closest('[data-slot="camera-tools"]')) seen++;
    }
    const onScreen = Math.max(0, Math.min(wb.y + wb.h, H) - Math.max(wb.y, 0)) * Math.max(0, Math.min(wb.x + wb.w, W) - Math.max(wb.x, 0));
    if (onScreen < W * H * 0.25) bad.push("картинка мира занимает меньше четверти экрана (" + Math.round(onScreen / (W * H) * 100) + "%)");
    if (all && seen / all < 0.34) bad.push("картинку мира закрывают панели: видно " + Math.round(seen / all * 100) + "%");
  } else bad.push("нет места мира");
  if (document.documentElement.scrollWidth > W + 1) bad.push("страница шире экрана: " + document.documentElement.scrollWidth);
  const text = document.body.innerText;
  const keys = text.match(/\\[[^\\]\\s]{1,12}\\]/g);
  if (keys) bad.push("клавиши в скобках: " + [...new Set(keys)].join(" "));
  const tiny = [...document.querySelectorAll("button, a[href], input")].filter((el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width && r.height && s.visibility !== "hidden" && (r.height < 32 || r.width < 32) && el.getAttribute("href") !== "#content"; });
  if (tiny.length) bad.push("мелкие кнопки: " + tiny.slice(0, 4).map((el) => (el.innerText || el.getAttribute("aria-label") || el.tagName).trim().slice(0, 20) + " " + Math.round(el.getBoundingClientRect().width) + "x" + Math.round(el.getBoundingClientRect().height)).join("; "));
  return JSON.stringify({ bad, seen: all ? Math.round(seen / all * 100) : 0, say: sayBox, panel: box(document.querySelector('[data-slot="task"], [data-slot="side"]')) });
})()`;

// a phone held upright: the hint to turn it stands over the whole screen, and nothing of the page is on top anywhere (points over the screen find the hint)
const TURN = `(() => {
  const W = innerWidth, H = innerHeight;
  const hint = document.querySelector('[data-slot="game-menu"][data-part="turn"][data-cover="page"]');
  if (!hint) return JSON.stringify({ bad: ["нет подсказки повернуть телефон"] });
  const bad = [];
  const r = hint.getBoundingClientRect();
  if (r.left > 1 || r.top > 1 || r.right < W - 1 || r.bottom < H - 1) bad.push("подсказка не закрывает экран: " + [r.left, r.top, r.right, r.bottom].map(Math.round).join(","));
  let open = 0;
  for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) {
    const top = document.elementFromPoint(W * i / 8, H * j / 8);
    if (!top || !hint.contains(top)) open++;
  }
  if (open) bad.push("подсказку закрывает страница в " + open + " точках из 49");
  if (!hint.innerText.trim()) bad.push("у подсказки нет текста");
  return JSON.stringify({ bad });
})()`;

// the tab "Пример": the tab is chosen, keys are typed into the field as a keyboard types them, and the button of a name is pressed
const exampleTab = `(() => { const t = [...document.querySelectorAll('[role="tab"]')].find((b) => b.innerText.trim() === "Пример"); t?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); t?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); t?.click(); return t ? "ok" : "no tab"; })()`;
const typeInto = (text) =>
  `(() => { const f = document.querySelector('[data-slot="example-pad"][data-part="field"]'); if (!f) return "no field"; f.focus(); for (const key of ${JSON.stringify(text)}) f.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); return "ok"; })()`;
// which step of how many is shown, from the line of the panel
const stepAt = `(() => { const m = document.querySelector('[data-part="step-count"]')?.innerText.match(/(\\d+)\\D+(\\d+)/); return m ? JSON.stringify([+m[1], +m[2]]) : "[0,0]"; })()`;
const pressNamed = (name) => `(() => { const b = [...document.querySelectorAll("button")].find((el) => el.innerText.trim() === ${JSON.stringify(name)}); b?.click(); return b ? "ok" : "no " + ${JSON.stringify(name)}; })()`;
const spaceKey = (repeat) => `(() => { document.activeElement?.blur?.(); window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", repeat: ${repeat}, bubbles: true, cancelable: true })); return "ok"; })()`;
const openPad = `(() => { const f = document.querySelector('[data-slot="example-pad"][data-part="field"]'); f?.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true })); return f ? "ok" : "no field"; })()`;
const padShown = `(() => { const keys = document.querySelector('[data-slot="example-pad"][data-part="keys"]'); keys?.scrollIntoView({ block: "end" }); return keys ? getComputedStyle(keys).display : "none"; })()`;

let red = 0;
const browser = await launchBrowser({ port: PORT });
try {
  for (const size of SIZES) {
    for (const page of PAGES) {
      const tab = await openTab(size.width, size.height, { mobile: size.mobile });
      // a phone is touched: the page then shows its own pad of figures and never the keyboard of the system
      if ((page.example && size.mobile) || size.turn) {
        await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
        await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "pointer", value: "coarse" }, { name: "any-pointer", value: "coarse" }, { name: "hover", value: "none" }] });
      }
      await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("ru") });
      await tab.goto(page.address, 5000);
      if (size.turn) {
        await pause(700);
        await tab.shoot(`${OUT}${page.name}-${size.name}-turn.png`);
        const m = JSON.parse(await tab.evaluate(TURN));
        const lines = [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools"));
        for (const l of lines) m.bad.push("консоль: " + l.slice(0, 300));
        if (m.bad.length) {
          red++;
          console.log(`RED ${page.name} ${size.name}: ${m.bad.join("; ")}`);
        } else console.log(`ok  ${page.name} ${size.name}: подсказка повернуть телефон закрывает страницу`);
        await tab.close();
        continue;
      }
      const look = async (moment) => {
        await pause(700);
        const file = `${OUT}${page.name}-${size.name}-${moment}.png`;
        await tab.shoot(file);
        const m = JSON.parse(await tab.evaluate(MEASURE));
        const name = `${page.name} ${size.name} ${moment}`;
        if (m.bad.length) {
          red++;
          console.log(`RED ${name}: ${m.bad.join("; ")}`);
        } else console.log(`ok  ${name}: мира видно ${m.seen}%`);
      };
      if (page.example) {
        const steps = [await tab.evaluate(exampleTab)];
        await pause(300);
        await look("start");
        steps.push(await tab.evaluate(typeInto("12:3")));
        await pause(200);
        steps.push(await tab.evaluate(pressNamed("Показать")));
        await pause(400);
        const [, count] = JSON.parse(await tab.evaluate(stepAt));
        if (!count) steps.push("пример 12 : 3 не показан");
        for (let n = 0; n < 2; n++) {
          await tab.evaluate(spaceKey(false));
          await pause(1200);
        }
        await look("middle");
        await tab.evaluate(spaceKey(true));
        await look("end");
        if (size.mobile) {
          await tab.evaluate(openPad);
          await pause(300);
          const shown = await tab.evaluate(padShown);
          if (shown !== "grid") {
            red++;
            console.log(`RED ${page.name} ${size.name}: панель цифр не открылась (${shown})`);
          }
          await look("pad");
        }
        const missing = steps.filter((s) => s !== "ok");
        if (missing.length) {
          red++;
          console.log(`RED ${page.name} ${size.name}: ${missing.join("; ")}`);
        }
      } else await look("start");
      if (page.example) {
        // shown above
      } else if (page.route) {
        const answers = await answersOf(tab.evaluate, page.route);
        // the middle: two steps answered and gone on from, the third in hand
        for (let n = 0; n < 2; n++) {
          const at = JSON.parse(await tab.evaluate(READ_STEP));
          if (!at || at.done) break;
          await solve({ evaluate: tab.evaluate, pause }, answers, at.at);
          await tab.evaluate(press("next"));
          await pause(400);
        }
        await look("middle");
        for (let n = 0; n < 40; n++) {
          const at = JSON.parse(await tab.evaluate(READ_STEP));
          if (!at || at.done) break;
          if (!at.solved) await solve({ evaluate: tab.evaluate, pause }, answers, at.at);
          await tab.evaluate(press("next"));
          await pause(250);
        }
        const last = JSON.parse(await tab.evaluate(READ_STEP));
        if (!last?.done) {
          red++;
          console.log(`RED ${page.name} ${size.name}: конец не достигнут (шаг ${last?.at} из ${last?.of})`);
        }
        await look("end");
      } else {
        // the sandbox: a ready wall is put by its button, then a few touches on the ground
        await tab.evaluate(`(() => { const b = document.querySelector('[data-part="walls"] button'); b?.click(); return "ok"; })()`);
        await pause(800);
        await look("middle");
      }
      const lines = [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools"));
      if (lines.length) {
        red++;
        for (const l of lines) console.log(`RED console ${page.name} ${size.name}: ${l.slice(0, 300)}`);
      }
      await tab.close();
    }
  }
} catch (err) {
  red++;
  console.error(String(err?.stack ?? err));
} finally {
  await browser.stop();
}
console.log(`shots ${OUT}`);
process.exit(red ? 1 : 0);
