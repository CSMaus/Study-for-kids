// the tab "Пример" of the sandbox, shot for a look by eye: every way of showing in the middle and at its end (1280x800), and a few of them at 844x390 and 390x844; the meeting of the
// tens, an exchange (ten cubes click into a bar), a burst mid-flight, the pad of figures on a touched screen, the blocks of the random example, rabbits with carrots, the pieces of a
// block broken in the free building. starts the headless shell by the common rules (browser.mjs) on CDP_PORT (9396 when not given), needs the dev server on :1273.
//   node scripts/browser/example-shots.mjs [out-folder] [only]     out: shots/<out-folder>/ (default example-shots); `only` keeps the shots whose name holds it
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { startScript } from "./walk.mjs";

const PORT = Number(process.env.CDP_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(2700000, "example-shots");
const OUT = new URL(`../../shots/${process.argv[2] ?? "example-shots"}/`, import.meta.url).pathname;
const ONLY = process.argv[3] ?? "";
mkdirSync(OUT, { recursive: true });

const SIZES = [
  { name: "wide", width: 1280, height: 800, mobile: false },
  { name: "across", width: 844, height: 390, mobile: true },
  { name: "upright", width: 390, height: 844, mobile: true },
].filter((s) => !process.env.SIZE || s.name === process.env.SIZE); // SIZE=wide: one size alone
// [the name of the shot, the example, the name of the way on its button, the things, shown at every size]
const WAYS = [
  ["addTowers", "5+3", "Башенки"],
  ["addTowers-bunnies", "5+3", "Башенки", "Зайцы", true],
  ["addLine", "8+5", "Числовая дорожка"],
  ["addFrame", "7+7", "Через десяток"],
  ["addMirror", "7+7", "Зеркало", null, true],
  ["addStairs", "1+2+3+4", "Лесенка"],
  ["addTens", "38+27", "Десятки и единицы", null, true],
  ["addContour", "7+7+7+7", "Забор вокруг грядки"],
  ["subTake", "15-7", "Убрать", null, true],
  ["subTake-cats", "15-7", "Убрать", "Котики"],
  ["subCompare", "15-7", "Сравнить"],
  ["subCountUp", "15-7", "Досчитать"],
  ["subJumpBack", "15-7", "Прыжки назад"],
  ["subScales", "15-7", "Весы"],
  ["subWindow", "15-7", "Окно в стенке"],
  ["subBorrow", "52-27", "Занять десяток", null, true],
  ["mulWall", "3*4", "Стенка"],
  ["mulFloor", "3*4", "Пол из плиток"],
  ["mulPiles", "3*4", "Кучки"],
  ["mulPiles-apples", "3*4", "Кучки", "Яблоки"],
  ["mulStar", "5*4", "Звёздочка", null, true],
  ["mulRotate", "3*4", "Повернуть"],
  ["mulSquare", "7*7", "Квадрат"],
  ["mulBox", "2*3*4", "Коробка"],
  ["mulCut", "23*4", "Разрезать", null, true],
  ["divShare", "12:3", "Раздать поровну"],
  ["divShare-bunnies", "12:3", "Раздать поровну", "Зайцы", true],
  ["divCrates", "12:3", "Разложить по ящикам"],
  ["divWall", "12:3", "Сложить в стенку"],
  ["divJumps", "12:3", "Прыжки до нуля"],
  ["divFloor", "12:3", "Плитка на полу"],
  ["divRemainder", "14:3", "Остаток", "Котики"],
  ["divTens", "72:3", "Десятки делятся", null, true],
];

const exampleTab = `(() => { const t = [...document.querySelectorAll('[role="tab"]')].find((b) => b.innerText.trim() === "Пример"); t?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); t?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); t?.click(); return t ? "ok" : "no tab"; })()`;
const typeInto = (text) =>
  `(() => { const f = document.querySelector('[data-slot="example-pad"][data-part="field"]'); if (!f) return "no field"; f.focus(); f.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); for (const key of ${JSON.stringify(text)}) f.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); f.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); return f.innerText; })()`;
const pressNamed = (name) => `(() => { const b = [...document.querySelectorAll("button")].find((el) => el.innerText.trim() === ${JSON.stringify(name)}); b?.click(); return b ? "ok" : "no " + ${JSON.stringify(name)}; })()`;
const spaceKey = (repeat) => `(() => { document.activeElement?.blur?.(); window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", code: "Space", repeat: ${repeat}, bubbles: true, cancelable: true })); return "ok"; })()`;
const stepAt = `(() => { const m = document.querySelector('[data-part="step-count"]')?.innerText.match(/(\\d+)\\D+(\\d+)/); return m ? JSON.stringify([+m[1], +m[2]]) : "[0,0]"; })()`;
const scrollTo = (part) => `(() => { const el = document.querySelector(${JSON.stringify(part)}); el?.scrollIntoView({ block: "start" }); return el ? "ok" : "none"; })()`;

const browser = await launchBrowser({ port: PORT });
let red = 0;
const note = (line) => {
  red++;
  console.log(`RED ${line}`);
};
try {
  for (const size of SIZES) {
    const tab = await openTab(size.width, size.height, { mobile: size.mobile });
    if (size.mobile) {
      await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      await tab.send("Emulation.setEmulatedMedia", { features: [{ name: "pointer", value: "coarse" }, { name: "any-pointer", value: "coarse" }, { name: "hover", value: "none" }] });
    }
    await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("ru") });
    await tab.goto("/sandbox", 5000);
    const shot = async (name) => {
      const file = `${OUT}${name}-${size.name}.png`;
      await tab.shoot(file);
      console.log(`shot ${file}`);
    };
    // the free building: a ready wall, then the button that takes it all away, shot while the pieces fly
    if ("debris".includes(ONLY) || ONLY === "") {
      await tab.evaluate(`(() => { document.querySelector('[data-part="walls"] button')?.click(); return "ok"; })()`);
      await pause(1500);
      await tab.evaluate(pressNamed("Убрать всё"));
      await pause(180);
      await shot("debris-build");
    }
    if ((await tab.evaluate(exampleTab)) !== "ok") note(`${size.name}: нет вкладки «Пример»`);
    await pause(400);
    for (const [name, text, wayName, things, everywhere] of WAYS) {
      if (!name.includes(ONLY) || (!everywhere && size.name !== "wide")) continue;
      // typed by real keys, one after another, as on a keyboard: many keys told to the page in one moment were lost
      await tab.evaluate(typeInto(""));
      for (const key of text) {
        await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key, text: key });
        await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key });
        await pause(60);
      }
      await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
      await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
      const typed = await tab.evaluate(`document.querySelector('[data-slot="example-pad"][data-part="field"]')?.innerText ?? "no field"`);
      // (the ways come when the example has been read)
      await pause(1200);
      const picked = await tab.evaluate(pressNamed(wayName));
      if (picked !== "ok") note(`${name} ${size.name}: ${picked}`);
      if (things && (await tab.evaluate(pressNamed(things))) !== "ok") note(`${name} ${size.name}: нет «${things}»`);
      await pause(300);
      let [n, m] = JSON.parse(await tab.evaluate(stepAt));
      if (!m) note(`${name} ${size.name}: пример не показан (${typed})`);
      // the meeting of the tens and an exchange are shot on their own, the first time they come
      const middle = Math.max(1, Math.floor(m / 2));
      for (let k = 0; n < middle && k < 40; k++) {
        await tab.evaluate(spaceKey(false));
        await pause(1000);
        [n, m] = JSON.parse(await tab.evaluate(stepAt));
        const line = await tab.evaluate(`document.querySelector('[data-part="step-line"]')?.innerText ?? ""`);
        if (line.startsWith("Щёлк! Это брусок")) await shot(`intro-${name}`);
        if (line.startsWith("Десять единиц собираются")) {
          await pause(500);
          await shot(`exchange-${name}`);
        }
      }
      if (name === "subTake") {
        // a burst mid-flight: the step of the burst, shot soon after it begins
        await tab.evaluate(spaceKey(false));
        await pause(300);
        await shot(`burst-${name}`);
        await pause(1500);
      }
      await pause(600);
      await shot(`${name}-mid`);
      await tab.evaluate(spaceKey(true));
      await pause(900);
      await shot(`${name}-end`);
    }
    // the blocks of the random example, and the pad of figures on a touched screen
    if ("ranges".includes(ONLY) || ONLY === "") {
      await tab.evaluate(scrollTo('[role="group"][aria-label="Случайные примеры"]'));
      await pause(300);
      await shot("ranges");
    }
    if (size.mobile && ("pad".includes(ONLY) || ONLY === "")) {
      await tab.evaluate(`(() => { const f = document.querySelector('[data-slot="example-pad"][data-part="field"]'); f?.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true })); f?.scrollIntoView({ block: "start" }); return "ok"; })()`);
      await pause(400);
      await shot("pad");
      // a wrong record is lit where it goes wrong
      await tab.evaluate(typeInto("7+:2"));
      await pause(300);
      await shot("fault");
    }
    const lines = [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools"));
    for (const l of lines) note(`console ${size.name}: ${l.slice(0, 300)}`);
    await tab.close();
  }
} catch (err) {
  note(String(err?.stack ?? err));
} finally {
  await browser.stop();
}
console.log(`shots ${OUT}`);
process.exit(red ? 1 : 0);
