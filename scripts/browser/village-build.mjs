// building by hand on the plots of sand of the village (src/lib/build/, src/components/VillageBuild.tsx, .local/tasks/village-build.md, step 1, items 4 to 7), looked at in the game itself:
//   CDP_PORT=9398 node scripts/browser/village-build.mjs
// a child with an empty save walks up to the first plot, the line of the key says "Build", it is pressed, the camera stands over the plot; blocks of the four materials are put with
// presses on the picture (a tower two by two and three high, steps up to it), one block is taken off with the spade, the big button ends the building, the hero climbs what was built,
// and the page is loaded again: it stands. then one look at 1280×800, in Russian, by night.
// frames: shots/village-build/b<n>-<name>.png; the sheet: shots/village-build/step1-build.png; after the reload: shots/village-build/reload.png.
// step 2 (the camera near and turned, the master's board, the hand, the stock): STEP=2 CDP_PORT=9398 node scripts/browser/village-build.mjs
//   frames: shots/village-build/b<n>-<name>.png; the sheet: shots/village-build/step2.png; besides it step2-wide-ru-night-*.png (1280×800, Russian, night)
// the pointer the page draws while the mouse is taken by the game (a computer, 1280×800): STEP=pointer CDP_PORT=9398 node scripts/browser/village-build.mjs
//   the walk is begun by a real press (the mouse is taken), the building by the key; the mouse moves the pointer to the brick, to the right answer, to the cross. frame: pointer.png
// starts its own headless shell by the common rules (browser.mjs) and stops it; needs the dev server on :1273
import { mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9398;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "village-build";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
limit(540000, "village-build");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

const [W, H] = [844, 390];
const SOUTH = 0;
const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 150) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(150);
  }
  return false;
};
const seed = (language) => `(async () => {
  const { storeCastle } = await import("/src/lib/castle.ts");
  const { previewState } = await import("/src/castle/state/preview.ts");
  storeCastle(previewState("built"));
  await (await import("/src/i18n.ts")).default.changeLanguage(${JSON.stringify(language)});
  return "seeded";
})()`;

/** the game is opened and the walk begun from its menu, as a child begins it; `language` gives the castle and the language first (the first visit only) */
async function walk(tab, night, language) {
  const url = `/castle${night ? "?night=1" : ""}`;
  await tab.goto(url, 3000);
  if (language) {
    await tab.evaluate(seed(language));
    await tab.goto(url, 3000);
  }
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: 2, y: 2, button: "left", clickCount: 1 });
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  const ok = await until(tab, `window.__walk && window.__walk.where().phase === "walk"`, 30000);
  await tab.evaluate(`window.__game?.set("camera", "third"); "ok"`);
  await pause(2500);
  return ok;
}

let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
const shot = [];
const where = (tab) => tab.evaluate(`JSON.stringify((({ x, z, floor, perched }) => ({ x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, floor: Math.round(floor * 100) / 100, perched }))(window.__walk.where()))`);
const record = (tab) => tab.evaluate(`JSON.stringify(JSON.parse(localStorage.getItem("kids_state") ?? "{}").progress?.sandbox ?? null)`);
async function frame(tab, id, words) {
  const file = `${DIR}${process.env.STEP === "2" ? "s" : "b"}${String(shot.length + 1).padStart(2, "0")}-${id}.png`;
  await tab.shoot(file);
  shot.push({ file, words: `${shot.length + 1}. ${words}` });
  console.log(`frame ${id}`);
}
const key = (tab, type, k, code, vk) => tab.send("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
/** the hero walks on with the key held and jumps `jumps` times: up the steps */
async function climb(tab, jumps) {
  await key(tab, "keyDown", "w", "KeyW", 87);
  for (let n = 0; n < jumps; n++) {
    await key(tab, "keyDown", " ", "Space", 32);
    await pause(120);
    await key(tab, "keyUp", " ", "Space", 32);
    await pause(520);
    console.log(`jump ${n + 1}: ${await where(tab)}`);
  }
  await key(tab, "keyUp", "w", "KeyW", 87);
  await pause(1500);
}

/** a thing of the belt is taken, as a finger takes it */
const take = (tab, tool) => tab.evaluate(`document.querySelector('[data-slot="build"][data-tool="${tool}"]').click(); "ok"`);
/** the pointer over a column of the plot, or a press on it: a pointer event on the surface, where the column is on the screen */
const point = (tab, what, x, z) =>
  tab.evaluate(`(() => {
    const at = window.__build.at(${x}, ${z});
    const el = document.querySelector('[data-build="surface"]');
    if (!at || !el) return "none";
    el.dispatchEvent(new PointerEvent(${JSON.stringify(what)}, { clientX: at.x, clientY: at.y, bubbles: true, pointerType: "mouse", button: 0, pointerId: 1 }));
    return Math.round(at.x) + "," + Math.round(at.y);
  })()`);
const times = [];
async function put(tab, x, z, wait = 520) {
  await tab.evaluate(`window.__buildMs = null; "ok"`);
  const at = await point(tab, "pointerdown", x, z);
  await pause(wait);
  const ms = await tab.evaluate(`window.__buildMs`);
  if (typeof ms === "number") times.push(ms);
  return at;
}
/** the walk is at the first plot and the building is begun by a press on the line of the key */
async function begin(tab) {
  await tab.evaluate(`window.__walk.put(-7.5, 35.9, ${SOUTH}, 0.2, 0)`);
  const shown = await until(tab, `document.querySelector('[data-game="build.prompt"]')`, 6000);
  return shown;
}
const enter = async (tab) => {
  await tab.evaluate(`document.querySelector('[data-game="build.prompt"]').click(); "ok"`);
  const ok = await until(tab, `document.querySelector('[data-build="surface"]')`, 6000);
  await pause(1600);
  return ok;
};

/* ------------------------------------------------------------------ step 2 (STEP=2): the camera near and turned, the master's board, the hand, the stock */

const stockNow = (tab) => tab.evaluate(`JSON.stringify(window.__build.stock())`);
const boardOpen = (tab) => until(tab, `document.querySelector('[data-build="board"]')`, 3000);
const sumNow = (tab) => tab.evaluate(`document.querySelector('[data-build="sum"]')?.textContent + " | crate " + document.querySelector('[data-build="crate"]')?.textContent + " | answers " + [...document.querySelectorAll('[data-build="board"] [data-choice]')].map((b) => b.textContent).join(" ")`);
/** an answer of the board is pressed: the right one, or the first wrong one */
const answer = (tab, right) =>
  tab.evaluate(`(() => {
    const board = document.querySelector('[data-build="board"]');
    const all = [...board.querySelectorAll('[data-choice]')];
    const b = all.find((x) => (x.dataset.choice === board.dataset.answer) === ${right});
    b.click();
    return b.dataset.choice;
  })()`);
const cellSize = (tab) =>
  tab.evaluate(`JSON.stringify([[5, 0], [5, 5], [5, 9]].map(([x, z]) => {
    const [a, e, s] = [window.__build.corner(x, z), window.__build.corner(x + 1, z), window.__build.corner(x, z + 1)];
    return { row: z, wide: Math.round((e.x - a.x) * 10) / 10, deep: Math.round((s.y - a.y) * 10) / 10 };
  }))`);

async function stepTwo() {
  // 1: a child with an empty save at the first plot
  let tab = await openTab(W, H, { mobile: true });
  await tab.goto("/", 1500);
  await tab.evaluate(`localStorage.clear(); "ok"`);
  say(await walk(tab, false, "en"), "the walk began (empty save)");
  say((await record(tab)) === "null", `the record before is empty: ${await record(tab)}`);
  say(await begin(tab), "the line of the key at the plot is shown");
  await pause(2200);
  await frame(tab, "prompt", "Ребёнок с пустым сохранением подошёл к участку: подпись действия «Build».");
  const walkCost = await tab.measure(1200);

  // 2: the building is begun: the camera is near, the belt at the left, the hand shows what to touch
  say(await enter(tab), "the building began");
  await pause(900);
  console.log(`cells at ${W}x${H} (row from the far side; wide and deep, px): ${await cellSize(tab)}`);
  const beltBox = await tab.evaluate(`JSON.stringify((({ left, top, width, height }) => ({ left, top, width, height }))(document.querySelector('[data-build="belt"]').getBoundingClientRect()))`);
  console.log(`belt ${beltBox}`);
  say(await until(tab, `document.querySelector('[data-slot="build"][data-part="hand"]')`, 3000), "the hand is shown to a child who has never built");
  console.log(`grey materials that sway: ${await tab.evaluate(`[...document.querySelectorAll('[data-slot="build"][data-call="wave"]')].map((b) => b.dataset.tool).join(" ")`)}`);
  await pause(1500);
  await frame(tab, "hand", "Нажал: камера встала близко над участком, пояс слева. Рука показывает: взять доски (они в руке, светятся), поставить на клетку, где уже стоит призрак блока. Семь серых материалов с нулём покачиваются.");
  const idle = await tab.measure(1000);
  console.log(`build mode, empty plot: draws ${idle.draws}; the plot's own calls ${await tab.evaluate(`window.__build.draws()`)}; the walk before: draws ${walkCost.draws}`);

  // 3: the first block of the child's own: the hand goes
  await put(tab, 5, 5, 700);
  say(!(await tab.evaluate(`!!document.querySelector('[data-slot="build"][data-part="hand"]')`)), "the hand is gone after the child's first block");
  await frame(tab, "first", "Ткнул в клетку: блок досок встал, рука исчезла и больше не появится (записано в сохранение).");
  console.log(`record after the first block ${await record(tab)}`);

  // 4: a grey material is touched: the master's board
  await take(tab, "brick");
  say(await boardOpen(tab), "the master's board opened at a touch of the grey brick");
  await pause(500);
  console.log(`board: ${await sumNow(tab)}`);
  say(!(await tab.evaluate(`!!document.querySelector('[data-slot="build"][data-call="wave"]')`)), "the grey materials sway no more once one was touched");
  await frame(tab, "board", "Ткнул в серый кирпич: раскрылась дощечка мастера. Ящик с кирпичом и числом блоков, крупный пример, четыре кнопки ответа, крестик.");

  // 5: a wrong answer takes nothing away
  const before = await sumNow(tab);
  console.log(`wrong pressed: ${await answer(tab, false)}`);
  await pause(350);
  await frame(tab, "wrong", "Неверный ответ: кнопка отмечена, пример стоит на месте, пока длится такт (кадр через 0,35 с).");
  await pause(700);
  say((await stockNow(tab)) === "{}", `a wrong answer took nothing and gave nothing: stock ${await stockNow(tab)}`);
  say((await sumNow(tab)) !== before, `the example changed after the wrong answer: ${await sumNow(tab)}`);

  // 6 and 7: a right answer: the beat, then the crate and the arc of its blocks
  const held = await tab.evaluate(`document.querySelector('[data-build="sum"]').textContent`);
  console.log(`right pressed: ${await answer(tab, true)}`);
  await pause(450);
  say((await stockNow(tab)) === "{}", "while the answer is marked nothing has flown yet (the beat)");
  console.log(`sum during the beat: ${await tab.evaluate(`document.querySelector('[data-build="sum"]').textContent`)} (was ${held})`);
  await frame(tab, "beat", "Верный ответ: кнопка зелёная, пример с ответом стоит на месте весь такт (кадр через 0,45 с). Блоки ещё не летят.");
  await pause(450 + 420);
  await frame(tab, "flight", "После такта: ящик раскрылся, кирпичи летят дугой в пояс к кирпичу, число на нём растёт на глазах.");
  await pause(1600);
  console.log(`stock after one crate ${await stockNow(tab)}; on the belt ${await tab.evaluate(`document.querySelector('[data-tool="brick"] [data-part="count"]').textContent`)}`);

  // 8: two more examples
  for (let n = 0; n < 2; n++) {
    console.log(`example ${n + 2}: ${await sumNow(tab)}; pressed ${await answer(tab, true)}`);
    await pause(900 + 1700);
  }
  const three = JSON.parse(await stockNow(tab)).brick;
  say(three >= 9, `three examples gave bricks: ${three}`);
  await frame(tab, "three", `Три верных ответа подряд: в запасе ${three} кирпичей, число стоит на кирпиче в поясе. Дощечка ждёт следующий пример.`);

  // 9: a touch of the plot shuts the board, the next puts a brick
  await point(tab, "pointerdown", 3, 3);
  say(await until(tab, `!document.querySelector('[data-build="board"]')`, 2000), "a touch of the plot shut the board");
  await put(tab, 3, 3, 700);
  say(JSON.parse(await stockNow(tab)).brick === three - 1, `a brick put is one less in the stock: ${await stockNow(tab)}`);
  await put(tab, 3, 3, 500);
  await put(tab, 4, 3, 600);
  await frame(tab, "brick", "Закрыл дощечку касанием участка и поставил три кирпича: число на поясе уменьшилось на три.");
  console.log(`record with bricks ${await record(tab)}`);

  // 10: the camera is turned a quarter, and a press finds its cell from there
  await tab.evaluate(`document.querySelector('[data-build="turn.right"]').click(); "ok"`);
  await pause(900);
  console.log(`turn ${await tab.evaluate(`window.__build.turn()`)}`);
  await put(tab, 1, 8, 700);
  say(String(await record(tab)).includes("108b"), "from the turned side the press put the brick in the cell asked for (1, 8)");
  await frame(tab, "turned", "Стрелка поворота: камера обошла участок на четверть оборота (теперь смотрит с востока). Кирпич поставлен с этой стороны в нужную клетку.");

  // 11: the stock runs out in the middle of the building
  let left = JSON.parse(await stockNow(tab)).brick ?? 0;
  for (let n = 0; left > 0 && n < 40; n++) {
    await put(tab, n % 10, 9 - Math.floor(n / 10), 230);
    left = JSON.parse(await stockNow(tab)).brick ?? 0;
  }
  say(left === 0, "the bricks ran out");
  say(await until(tab, `document.querySelector('[data-tool="brick"][data-call="blink"]')`, 2000), "the brick of the belt blinks");
  say(await until(tab, `document.querySelector('[data-slot="build"][data-part="hand"][data-way="tap"]')`, 3000), "the hand points at it");
  await pause(700);
  await frame(tab, "out", "Кирпичи кончились на середине стены: кирпич в поясе снова серый с нулём и мигает, рука показывает на него.");
  await take(tab, "brick");
  say(await boardOpen(tab), "a touch of it opened the board again");
  await answer(tab, true);
  await pause(900 + 1700);
  const kept = await record(tab);
  const stockKept = await stockNow(tab);
  console.log(`record at the end ${kept}`);
  await tab.evaluate(`document.querySelector('[data-build="done"]').click(); "ok"`);
  say(await until(tab, `!document.querySelector('[data-build="surface"]')`, 4000), "the building ended");
  await pause(3600);
  const after = await tab.measure(1200);
  console.log(`the walk at the plot: draws before the building ${walkCost.draws}, with planks and bricks built ${after.draws}`);
  say((await record(tab)) === kept, "the record is the same after the building ended");
  for (const l of [...new Set(tab.lines)].slice(0, 8)) console.log(`console day: ${l}`);
  await tab.close();

  // 12: the page is loaded again: what was built and what is in stock are there
  tab = await openTab(W, H, { mobile: true });
  say(await walk(tab, false, null), "the walk began (page loaded again)");
  say((await record(tab)) === kept, "the record loaded is the one kept");
  say(await begin(tab), "the line of the key is shown again");
  say(await enter(tab), "the building began again");
  await pause(900);
  say((await stockNow(tab)) === stockKept, `the stock after the reload is the one kept: ${await stockNow(tab)}`);
  say(!(await tab.evaluate(`!!document.querySelector('[data-slot="build"][data-part="hand"]')`)), "no hand after the reload: the child has done it");
  await frame(tab, "reload", "После перезагрузки страницы: стена из кирпича и блок досок на месте, запас кирпича на поясе тот же, рука не появляется.");
  writeFileSync(`${DIR}step2-reload.png`, await tab.shoot());
  await tab.evaluate(`document.querySelector('[data-build="done"]').click(); "ok"`);
  await pause(600);
  await tab.close();

  // besides the sheet: 1280×800, in Russian, by night, the board open
  tab = await openTab(1280, 800);
  say(await walk(tab, true, "ru"), "the walk began (1280×800, ru, night)");
  say(await begin(tab), "the line of the key is shown (1280×800)");
  say(await enter(tab), "the building began (1280×800)");
  await pause(1200);
  console.log(`cells at 1280x800: ${await cellSize(tab)}`);
  await tab.shoot(`${DIR}step2-wide-ru-night-build.png`);
  await take(tab, "lantern");
  say(await boardOpen(tab), "the board opened (1280×800)");
  await pause(500);
  console.log(`board ru: ${await sumNow(tab)}; labels: ${await tab.evaluate(`[...document.querySelectorAll('[data-slot="build"][aria-label]')].map((b) => b.getAttribute("aria-label")).join(" | ")`)}`);
  await tab.shoot(`${DIR}step2-wide-ru-night-board.png`);
  await answer(tab, true);
  await pause(900 + 1800);
  await point(tab, "pointerdown", 2, 2);
  await pause(300);
  for (const [x, z] of [[4, 6], [6, 6]]) await put(tab, x, z, 500);
  await tab.evaluate(`document.querySelector('[data-build="surface"]').dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse" })); "ok"`);
  await pause(500);
  await tab.shoot(`${DIR}step2-wide-ru-night-lanterns.png`);
  await tab.evaluate(`document.querySelector('[data-build="done"]').click(); "ok"`);
  await pause(4200);
  await tab.shoot(`${DIR}step2-wide-ru-night-village.png`);
  for (const l of [...new Set(tab.lines)].slice(0, 8)) console.log(`console wide: ${l}`);
  await tab.close();

  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const COLS = 3;
  const width = W * COLS + 16 * (COLS - 1) + 32;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { margin: 16px; background: #1d1b2e; color: #eee; font: 17px/1.3 system-ui, sans-serif; width: ${width - 32}px; }
h1 { font-size: 24px; margin: 0 0 12px; } main { display: grid; grid-template-columns: repeat(${COLS}, ${W}px); gap: 16px; }
figure { margin: 0; } img { display: block; border: 1px solid #3b3760; } figcaption { margin-top: 4px; color: #d8d3f5; }
</style></head><body><h1>Стройка, шаг 2: дощечка мастера, запас, рука (кадры из игры, 844×390, en, день, пустое сохранение)</h1><main>${shot.map((s) => `<figure><img src="file://${s.file}" width="${W}" height="${H}"><figcaption>${esc(s.words)}</figcaption></figure>`).join("")}</main></body></html>`;
  const page = `${DIR}step2.html`;
  writeFileSync(page, html);
  tab = await openTab(width, 800);
  await tab.goto(`file://${page}`, 2500);
  const high = (await tab.evaluate("document.documentElement.scrollHeight")) ?? 800;
  await tab.send("Emulation.setDeviceMetricsOverride", { width, height: high, deviceScaleFactor: 1, mobile: false });
  await pause(600);
  const s = await tab.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  writeFileSync(`${DIR}step2.png`, Buffer.from(s.result.data, "base64"));
  console.log(`sheet ${DIR}step2.png ${width}x${high}`);
  await tab.close();
}

/* ------------------------------------------------------------------ STEP=pointer: the mouse is taken by the game (a computer), the page draws its own pointer over the building */

const POINTER = `document.querySelector('[data-slot="build"][data-part="pointer"]')`;
const lockedNow = (tab) => tab.evaluate(`!!document.pointerLockElement`);
/** where the drawn pointer points (the tip of its arrow: the place it is moved to), in pixels of the page, or null */
const pointerAt = async (tab) => JSON.parse(await tab.evaluate(`(() => { const el = ${POINTER}; if (!el) return "null"; const [x, y] = (el.style.transform.match(/-?[\\d.]+/g) ?? []).map(Number); return JSON.stringify({ x, y }); })()`));
const middle = async (tab, selector) =>
  JSON.parse(await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return "null"; const r = el.getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, top: r.top, right: r.right, bottom: r.bottom }); })()`));
let mouse = { x: 640, y: 400 };
let movedBy = "the browser's mouse";
/** the taken mouse is moved until the drawn pointer stands on the thing: by the browser's own mouse; if that tells no movement, by a mousemove event with movementX/Y on the page */
async function pointTo(tab, selector, wide, high) {
  for (let n = 0; n < 14; n++) {
    const [p, to] = [await pointerAt(tab), await middle(tab, selector)];
    if (!p || !to) return false;
    const [dx, dy] = [to.x - p.x, to.y - p.y];
    if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return true;
    if (movedBy === "the browser's mouse") {
      // the browser's mouse stays inside the window: near an edge it is brought back to the middle first (that moves the pointer too, and the next round corrects it)
      if (mouse.x + dx < 4 || mouse.x + dx > wide - 4 || mouse.y + dy < 4 || mouse.y + dy > high - 4) mouse = { x: wide / 2, y: high / 2 };
      else mouse = { x: mouse.x + dx, y: mouse.y + dy };
      await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: mouse.x, y: mouse.y });
      await pause(120);
      const after = await pointerAt(tab);
      if (n >= 3 && after && Math.abs(after.x - p.x) < 0.5 && Math.abs(after.y - p.y) < 0.5) movedBy = "a mousemove event of the page";
    } else {
      await tab.evaluate(`document.dispatchEvent(new MouseEvent("mousemove", { movementX: ${Math.round(dx)}, movementY: ${Math.round(dy)}, bubbles: true })); "ok"`);
      await pause(120);
    }
  }
  return false;
}
/** whether the browser really gave the mouse; if it did not, the taking is played (see `stepPointer`) and the presses are pointer events of the page, as a taken mouse gives them */
let reallyTaken = true;
const pressMouse = async (tab) => {
  if (!reallyTaken) return void (await tab.evaluate(`window.dispatchEvent(new PointerEvent("pointerdown", { button: 0, pointerType: "mouse", bubbles: true })); "ok"`));
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: mouse.x, y: mouse.y, button: "left", clickCount: 1 });
};
/** the layer of a thing of the building (its z-index), or null when it is not on the page */
const layerOf = (tab, part) => tab.evaluate(`(() => { const el = document.querySelector('[data-slot="build"][data-part="${part}"]'); return el ? Number(getComputedStyle(el).zIndex) : null; })()`);

async function stepPointer() {
  const [wide, high] = [1280, 800];
  const tab = await openTab(wide, high);
  await tab.goto("/", 1500);
  await tab.evaluate(`localStorage.clear(); "ok"`);
  await tab.goto("/castle", 3000);
  await tab.evaluate(seed("en"));
  await tab.goto("/castle", 3000);
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  // the page is told it has the focus (a browser gives the mouse only to a page that has it), and what the browser answers to each asking is written down
  await tab.send("Emulation.setFocusEmulationEnabled", { enabled: true }).catch(() => {});
  await tab.evaluate(`(() => {
    window.__lockLog = [];
    const was = Element.prototype.requestPointerLock;
    Element.prototype.requestPointerLock = function (...a) {
      const r = was.apply(this, a);
      window.__lockLog.push("asked, focus=" + document.hasFocus() + " active=" + navigator.userActivation?.isActive);
      if (r && r.then) r.then(() => window.__lockLog.push("granted"), (e) => window.__lockLog.push("refused " + e.name + ": " + e.message));
      return r;
    };
    return "ok";
  })()`);
  // the walk is begun by a real press of the mouse on the menu: the browser gives the mouse to the game only in answer to a press
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    const at = await middle(tab, '[data-slot="game-menu"][data-part="item"][data-main], [data-slot="game-menu"][data-part="item"]');
    if (at) {
      mouse = { x: at.x, y: at.y };
      await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at.x, y: at.y });
      await pressMouse(tab);
    }
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  say(await until(tab, `window.__walk && window.__walk.where().phase === "walk"`, 30000), "the walk began (a computer, 1280x800)");
  await pause(2500);
  if (!(await lockedNow(tab))) {
    // refused at the menu: a press on the picture asks again
    mouse = { x: wide / 2, y: high / 2 };
    await pressMouse(tab);
    await pause(800);
  }
  reallyTaken = await lockedNow(tab);
  console.log(`the browser gave the mouse to the game on the walk (document.pointerLockElement): ${reallyTaken}; asked: ${await tab.evaluate(`JSON.stringify(window.__lockLog ?? [])`)}`);
  if (!reallyTaken) {
    // the headless shell does not give the mouse: the taking is played, as scripts/browser/pause-camera.mjs plays it (the page reads document.pointerLockElement and hears
    // pointerlockchange), and the mouse is then a mousemove with movementX/Y and a pointerdown of the page. the game's own code from there on is the real one
    console.log("NOT CHECKED with a mouse really taken by the browser: the taking is played from here on");
    movedBy = "a mousemove event of the page";
    await tab.evaluate(`(() => { Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => document.body }); document.dispatchEvent(new Event("pointerlockchange")); return "ok"; })()`);
  }
  say(await lockedNow(tab), "the mouse is taken on the walk (really, or played)");

  // the building is begun by the key of action: the mouse stays taken
  say(await begin(tab), "the line of the key at the plot is shown");
  await key(tab, "keyDown", "f", "KeyF", 70);
  await key(tab, "keyUp", "f", "KeyF", 70);
  say(await until(tab, `document.querySelector('[data-build="surface"]')`, 6000), "the building began by the key of action");
  await pause(1800);
  say(await lockedNow(tab), "the mouse is still taken in the building");
  say(await until(tab, POINTER, 2000), "the page draws its own pointer in the building");

  // the pointer goes to the grey brick of the belt, and a press of the mouse opens the master's board
  say(await pointTo(tab, '[data-slot="build"][data-tool="brick"]', wide, high), `the pointer came to the brick of the belt (moved by ${movedBy})`);
  say(await tab.evaluate(`document.querySelector('[data-slot="build"][data-tool="brick"]').hasAttribute("data-hover")`), "the brick under the pointer is lit (data-hover)");
  await pressMouse(tab);
  say(await boardOpen(tab), "a press of the taken mouse on the brick opened the master's board");
  await pause(600);
  console.log(`board: ${await sumNow(tab)}`);

  // the pointer goes to the right answer: it is on the page, above the board, inside the button, and the button is lit
  const right = `[data-build="board"] [data-choice="${await tab.evaluate(`document.querySelector('[data-build="board"]').dataset.answer`)}"]`;
  say(await pointTo(tab, right, wide, high), `the pointer came to the right answer (moved by ${movedBy})`);
  const [p, box] = [await pointerAt(tab), await middle(tab, right)];
  say(!!p && !!box && p.x > box.left && p.x < box.right && p.y > box.top && p.y < box.bottom, `the pointer is inside the button of the answer: pointer ${JSON.stringify(p)}, button ${JSON.stringify(box)}`);
  const layers = { pointer: await layerOf(tab, "pointer"), board: await layerOf(tab, "board"), belt: await layerOf(tab, "belt"), surface: await layerOf(tab, "surface") };
  say(layers.pointer > layers.board && layers.pointer > layers.belt && layers.pointer > layers.surface, `the pointer's layer is above the board, the belt and the surface: ${JSON.stringify(layers)}`);
  say(await tab.evaluate(`document.querySelector(${JSON.stringify(right)}).hasAttribute("data-hover")`), "the answer under the pointer is lit (data-hover)");
  say(await tab.evaluate(`document.querySelectorAll("[data-hover]").length === 1`), "one button only is lit");
  await tab.shoot(`${DIR}pointer.png`);
  console.log(`frame ${DIR}pointer.png`);

  // the press chooses the answer the pointer stands on; then the crate flies, and the pointer is above the flying blocks too
  await pressMouse(tab);
  say(await until(tab, `document.querySelector(${JSON.stringify(right)})?.dataset.state === "right"`, 1500), "a press of the taken mouse chose the answer under the pointer: it is marked right");
  if (await until(tab, `document.querySelector('[data-slot="build"][data-part="flight"]')`, 4000)) {
    const [flight, pointer] = [await layerOf(tab, "flight"), await layerOf(tab, "pointer")];
    say(pointer > flight, `the pointer's layer is above the flying blocks: ${pointer} over ${flight}`);
  } else console.log("no flight was seen (less motion?)");
  await pause(1500);
  say((await stockNow(tab)) !== "{}", `the crate came into the stock: ${await stockNow(tab)}`);
  say(await lockedNow(tab), "the mouse is still taken after the answer");

  // the cross of the board, by the pointer
  say(await pointTo(tab, '[data-slot="build"][data-part="board-close"]', wide, high), "the pointer came to the cross of the board");
  await pressMouse(tab);
  say(await until(tab, `!document.querySelector('[data-build="board"]')`, 2000), "a press on the cross shut the board");
  console.log(`the pointer was moved by ${movedBy}`);
  await tab.close();
}

try {
  if (process.env.STEP === "pointer") {
    await stepPointer();
    throw new Error("__step2_done__");
  }
  if (process.env.STEP === "2") {
    await stepTwo();
    throw new Error("__step2_done__");
  }
  // 1: a child who built nothing walks up to the first plot
  let tab = await openTab(W, H, { mobile: true });
  await tab.goto("/", 1500);
  await tab.evaluate(`localStorage.clear(); "ok"`);
  say(await walk(tab, false, "en"), "the walk began (empty save)");
  console.log(`record before ${await record(tab)}`);
  say(await begin(tab), "the line of the key at the plot is shown");
  console.log(`prompt: ${await tab.evaluate(`document.querySelector('[data-game="build.prompt"]')?.textContent`)}`);
  await pause(2200);
  await frame(tab, "prompt", "Герой подошёл к своему участку песка: над низом экрана подпись действия «Build» (Строить).");
  const walkCost = await tab.measure(1200);

  // 2: the building is begun
  say(await enter(tab), "the building began: the surface and the belt are there");
  await frame(tab, "entered", "Нажал: камера поднялась над участком, на песке сетка, внизу пояс (песок, доски, булыжник, дёрн, лопатка) и большая кнопка с галочкой. В руке доски: они крупнее и светятся.");
  const idle = await tab.measure(1200);
  console.log(`build mode, empty plot: draws ${idle.draws} tris ${idle.tris} worst ${idle.worst} ms; the plot's own calls ${await tab.evaluate(`window.__build.draws()`)}; the walk before: draws ${walkCost.draws}`);

  // 3: the ghost under the pointer
  await take(tab, "sand");
  console.log(`pointer at ${await point(tab, "pointermove", 4, 2)}`);
  await pause(500);
  await frame(tab, "ghost", "Взял песок. Клетка под указателем подсвечена призраком блока: полупрозрачный блок там, куда он встанет.");

  // 4 and 5: three blocks of three materials (from the far side to the near one: a block hides the sand just behind it from the camera)
  await put(tab, 4, 2, 130);
  await frame(tab, "falling", "Нажал на клетку: блок песка падает сверху (кадр через 0,13 с после нажатия).");
  await pause(600);
  await take(tab, "turf");
  await put(tab, 4, 3);
  await take(tab, "cobble");
  await put(tab, 4, 4);
  await frame(tab, "three", "Три блока трёх материалов: песок, дёрн, булыжник. Призрак уже стоит над последним: следующий блок ляжет сверху.");

  // 6: the tower two by two and three high, of cobble and planks, with the steps of sand and turf up to it
  await take(tab, "turf");
  await put(tab, 4, 3, 260);
  for (const [x, z] of [[4, 4], [5, 4], [4, 5], [5, 5]]) {
    await take(tab, "cobble");
    for (let n = x === 4 && z === 4 ? 1 : 0; n < 2; n++) await put(tab, x, z, 260);
    await take(tab, "planks");
    await put(tab, x, z, 260);
  }
  await take(tab, "sand");
  await put(tab, 7, 7, 700);
  await tab.evaluate(`document.querySelector('[data-build="surface"]').dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse" })); "ok"`);
  await pause(400);
  await frame(tab, "tower", "Башенка 2 × 2 × 3: два ряда булыжника, сверху доски. К ней ступеньки из песка и дёрна, в стороне лишний блок песка.");
  const full = await tab.measure(1200);
  console.log(`build mode, the tower: draws ${full.draws} tris ${full.tris} worst ${full.worst} ms; the plot's own calls ${await tab.evaluate(`window.__build.draws()`)}`);

  // 8 and 9: the spade
  await take(tab, "spade");
  await point(tab, "pointermove", 7, 7);
  await pause(500);
  await frame(tab, "spade", "Взял лопатку: призрак на лишнем блоке красный, этот блок снимется.");
  await put(tab, 7, 7, 700);
  await tab.evaluate(`document.querySelector('[data-build="surface"]').dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse" })); "ok"`);
  await pause(300);
  await frame(tab, "taken", "Нажал: лишний блок подпрыгнул и улетел к поясу, песок под ним свободен.");
  const kept = await record(tab);
  console.log(`record while building ${kept}`);

  // 10: the building is ended
  await tab.evaluate(`document.querySelector('[data-build="done"]').click(); "ok"`);
  say(await until(tab, `!document.querySelector('[data-build="surface"]')`, 4000), "the building ended: the surface is gone");
  await pause(700);
  await frame(tab, "leaving", "Нажал «Done» (Готово): пояс ушёл, камера возвращается к герою (кадр через 0,7 с).");
  await pause(3000);
  await frame(tab, "back", "Камера снова у героя: башенка стоит в деревне, подпись «Build» снова на месте.");
  say((await record(tab)) === kept, "the record is the same after the building ended");

  // 11: the hero climbs what was built
  await tab.evaluate(`window.__walk.put(-8, 37.7, ${SOUTH}, 0.1, 0)`);
  await pause(2600);
  await climb(tab, 2);
  const top = JSON.parse(await where(tab));
  say(top.floor > 1, `the hero stands on what was built: floor ${top.floor}, perched ${top.perched}`);
  await frame(tab, "climbed", "Герой запрыгнул по ступенькам (клавиши W и пробел) на башенку, построенную руками.");
  for (const l of [...new Set(tab.lines)].slice(0, 8)) console.log(`console day: ${l}`);
  await tab.close();

  // 12: the page is loaded again
  tab = await openTab(W, H, { mobile: true });
  say(await walk(tab, false, null), "the walk began (page loaded again)");
  say((await record(tab)) === kept, `the record loaded is the one kept: ${await record(tab)}`);
  console.log(`the hero after the reload ${await where(tab)}`);
  await tab.evaluate(`window.__walk.put(-7.5, 36.4, ${SOUTH}, 0.12, 0)`);
  await pause(2600);
  await frame(tab, "reload", "После перезагрузки страницы: башенка на месте.");
  writeFileSync(`${DIR}reload.png`, await tab.shoot());
  await tab.close();

  // besides the sheet: 1280×800, in Russian, by night, the building open on the plot that is built on
  tab = await openTab(1280, 800);
  say(await walk(tab, true, "ru"), "the walk began (1280×800, ru, night)");
  say(await begin(tab), "the line of the key is shown (1280×800)");
  console.log(`prompt ru: ${await tab.evaluate(`document.querySelector('[data-game="build.prompt"]')?.textContent`)}`);
  await pause(1500);
  await tab.shoot(`${DIR}wide-ru-night-prompt.png`);
  say(await enter(tab), "the building began (1280×800)");
  await take(tab, "planks");
  await point(tab, "pointermove", 6, 6);
  await pause(500);
  await tab.shoot(`${DIR}wide-ru-night-build.png`);
  console.log(`done ru: ${await tab.evaluate(`document.querySelector('[data-build="done"]')?.textContent`)}`);
  for (const l of [...new Set(tab.lines)].slice(0, 8)) console.log(`console wide: ${l}`);
  await tab.close();

  const sorted = [...times].sort((a, b) => a - b);
  console.log(`moves ${times.length}: from the press to the frame with the block, ms: median ${sorted[Math.floor(sorted.length / 2)]?.toFixed(1)}, worst ${sorted[sorted.length - 1]?.toFixed(1)}`);

  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const COLS = 3;
  const width = W * COLS + 16 * (COLS - 1) + 32;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { margin: 16px; background: #1d1b2e; color: #eee; font: 17px/1.3 system-ui, sans-serif; width: ${width - 32}px; }
h1 { font-size: 24px; margin: 0 0 12px; } main { display: grid; grid-template-columns: repeat(${COLS}, ${W}px); gap: 16px; }
figure { margin: 0; } img { display: block; border: 1px solid #3b3760; } figcaption { margin-top: 4px; color: #d8d3f5; }
</style></head><body><h1>Стройка руками на участке деревни, шаг 1 (кадры из игры, 844×390, en, день)</h1><main>${shot.map((s) => `<figure><img src="file://${s.file}" width="${W}" height="${H}"><figcaption>${esc(s.words)}</figcaption></figure>`).join("")}</main></body></html>`;
  const page = `${DIR}step1-build.html`;
  writeFileSync(page, html);
  tab = await openTab(width, 800);
  await tab.goto(`file://${page}`, 2500);
  const high = (await tab.evaluate("document.documentElement.scrollHeight")) ?? 800;
  await tab.send("Emulation.setDeviceMetricsOverride", { width, height: high, deviceScaleFactor: 1, mobile: false });
  await pause(600);
  const s = await tab.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  writeFileSync(`${DIR}step1-build.png`, Buffer.from(s.result.data, "base64"));
  console.log(`sheet ${DIR}step1-build.png ${width}x${high}`);
  await tab.close();
} catch (err) {
  if (err?.message !== "__step2_done__") {
    red++;
    console.error(`RED ${String(err?.stack ?? err)}`);
  }
} finally {
  await own?.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
