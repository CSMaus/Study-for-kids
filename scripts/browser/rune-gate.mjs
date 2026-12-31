// the rune gate at the end of the cave behind the mine, played as a child plays it: F at the gate, stones pressed, one wrong filling, right ones with the lamp, after which the next riddle comes by itself, the gate opened.
//   node scripts/browser/rune-gate.mjs        (SIZE=1280x800, LANG_IS=ru, NIGHT=1, SOLVED=0: how many lamps burn when it begins, MANY=2: how many riddles are solved)
// frames: shots/rune-gate/<size>-<lang>-<name>.png. its own headless shell by the common rules; needs the dev server on :1273
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(170000, "rune-gate");
const OUT = new URL("../../shots/rune-gate/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SIZE = process.env.SIZE ?? "1280x800";
const [W, H] = SIZE.split("x").map(Number);
const LANG = process.env.LANG_IS ?? "ru";
const SOLVED = Number(process.env.SOLVED ?? 0);
const MANY = Number(process.env.MANY ?? 2);
const url = `/castle${process.env.NIGHT ? "?night=1" : ""}`;
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
const browser = await launchBrowser();
try {
  const tab = await openTab(W, H, { mobile: H < 500 });
  const until = async (expression, most = 12000) => {
    for (let t = 0; t < most; t += 200) {
      if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
      await pause(200);
    }
    return false;
  };
  const shoot = (name) => tab.shoot(`${OUT}${SIZE}-${LANG}-${SOLVED}-${name}.png`);
  const settled = (place) => until(`window.__walk?.where().place === "${place}" && window.__walk.where().phase === "walk" && !window.__walk.busy()?.travelling && !window.__walk.busy()?.loading`);
  const key = async (code, name, vk, ms = 60) => {
    await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: name, code, windowsVirtualKeyCode: vk });
    await pause(ms);
    await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code, windowsVirtualKeyCode: vk });
  };
  const DIALOG = `document.querySelector('[data-game="rune.dialog"]')`;
  const press = (sel) => tab.evaluate(`(() => { const b = ${DIALOG}?.querySelector(${JSON.stringify(sel)}); if (!b || b.disabled) return false; b.click(); return true; })()`);

  await tab.goto(url, 1200);
  await tab.evaluate(`(async () => { const { storeCastle } = await import("/src/lib/castle.ts"); const { previewState } = await import("/src/castle/state/preview.ts"); storeCastle({ ...previewState("built"), ...(${SOLVED} ? { runes: { version: 1, solved: ${SOLVED} } } : {}) }); await (await import("/src/i18n.ts")).default.changeLanguage("${LANG}"); return "ok"; })()`);
  await tab.goto(url, 1200);
  const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
  await until(`${STATE} !== "none" && ${STATE} !== "loading"`);
  for (let n = 0; n < 6 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(`${STATE}.startsWith("walk")`, 8000);
  }
  await settled("world");
  await tab.evaluate(`window.__goPlace("mine"); "ok"`);
  await pause(1500);
  await settled("world");
  const GO = `document.querySelector('[data-walk="go"]')`;
  for (let n = 0; n < 14 && !(await tab.evaluate(`${GO} !== null`)); n++) {
    await tab.evaluate(`window.__walk.turn(Math.atan2(-197 - window.__walk.where().x, -34.5 - window.__walk.where().z), -0.05); "ok"`);
    await key("KeyW", "w", 87, 350);
  }
  await key("KeyF", "f", 70);
  if (!(await settled("cave"))) {
    await shoot("0-stuck");
    throw new Error(`в пещеру не вошёл: ${[...new Set(tab.lines)].slice(0, 8).map((l) => l.slice(0, 500)).join("\n")}`);
  }
  say(true, "в пещере");
  const x = Number(await tab.evaluate(`(async () => (await import("/src/castle/burrow/cave/data.ts")).middleAt(-19).x)()`));
  await tab.evaluate(`window.__walk.put(${x}, -13.5, Math.PI, 0.02, 0); "ok"`);
  await pause(1500);
  await shoot("1-afar");
  await key("KeyW", "w", 87, 700);
  say(await until(`document.querySelector('[data-game="sign.prompt"][data-sign="runes"]')`, 4000), `у ворот подсказка: ${await tab.evaluate(`document.querySelector('[data-game="sign.prompt"]')?.textContent ?? ""`)}, стоит ${JSON.stringify(await tab.evaluate(`(() => { const w = window.__walk.where(); return [w.x, w.z].map((v) => +v.toFixed(2)); })()`))}`);
  await key("KeyF", "f", 70);
  say(await until(DIALOG, 4000), "окно загадки открыто");
  await pause(900);
  await shoot("2-asked");
  // a wrong filling first: the first stone that is not the answer's, in every place
  const answer = async () => JSON.parse(await tab.evaluate(`${DIALOG}.dataset.answer`));
  const fill = async (signs, brackets) => {
    for (const s of signs) await press(`[data-stone="${s}"]`);
    if (brackets) await press(`[data-brackets="${brackets.join()}"]`);
  };
  for (let n = 0; n < MANY; n++) {
    const right = await answer();
    const level = await tab.evaluate(`${DIALOG}.dataset.level`);
    const given = !(await tab.evaluate(`!!${DIALOG}.querySelector("[data-stone]")`));
    if (n === 0) {
      const wrong = right.signs.map((s) => (s === "+" ? "−" : "+"));
      const other = right.brackets ? (right.brackets[0] === 0 ? [1, 2] : [0, 1]) : null;
      await fill(given ? [] : wrong, other);
      await pause(250);
      const mood = await tab.evaluate(`${DIALOG}.dataset.mood`);
      await shoot("3-wrong");
      if (mood === "wrong") {
        say(true, `неверно: «${await tab.evaluate(`${DIALOG}.querySelector('[data-slot="verdict"]')?.textContent ?? ""`)}»`);
        say(await until(`${DIALOG}.dataset.mood === "ask"`, 4000), "камни упали обратно");
      }
    }
    if ((await tab.evaluate(`${DIALOG}.dataset.mood`)) === "ask") await fill(given ? [] : right.signs, right.brackets);
    await pause(150);
    await shoot(`4-right${n}`);
    say((await tab.evaluate(`${DIALOG}.dataset.mood`)) === "right", `ступень ${level}: верный ответ ${JSON.stringify(right)} принят`);
    await pause(500);
    await shoot(`5-lamp${n}`);
    // the next riddle comes by itself; only the one that opens the gate waits for the button
    if (SOLVED + n + 1 === 10) {
      say(await until(`${DIALOG}.querySelector('[data-task="next"]')`, 3000), "ворота открылись, есть «Дальше»");
      await pause(1200);
      await shoot("6-opening");
      await pause(2600);
      await shoot("7-open");
      await press('[data-task="next"]');
    }
    const came = await until(`${DIALOG}.dataset.mood === "ask" && !${DIALOG}.querySelector('[data-task="next"]')`, 3000);
    say(came && [...(await tab.evaluate(`[...${DIALOG}.querySelectorAll("[data-hollow]")].map((h) => h.textContent).join("")`))].length === 0, "следующий пример открылся сам");
    await pause(400);
    await shoot(`8-next${n}`);
  }
  await key("Escape", "Escape", 27);
  await pause(700);
  await shoot("9-shut");
  say((await tab.evaluate(STATE)).startsWith("walk"), "окно закрыто, снова прогулка");
  const kept = await tab.evaluate(`(async () => { const s = await import("/src/lib/castle.ts"); return JSON.stringify((s.storedCastle?.() ?? {}).runes ?? localStorage.length); })()`);
  console.log(`    сохранено: ${kept}`);
  for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("[tanstack-router]")).slice(0, 6)) say(false, `консоль ${l.slice(0, 300)}`);
  await tab.close();
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await browser.stop();
}
process.exit(red ? 1 : 0);
