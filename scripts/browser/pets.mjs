// the cats and rabbits that are stroked on the walk (src/world/pets.ts, src/world/petsView.ts, src/castle/walk/pets.ts), looked at in the game itself:
//   CDP_PORT=9399 node scripts/browser/pets.mjs
// a child walks the village: the animals are seen, the line of the key at a cat says "Pet", the cat is stroked (6 frames 100 ms apart), then a rabbit, then the cat a second time, then
// it follows the hero; one frame by night. frames: shots/pets/p<n>-<name>.png; the sheet: shots/pets/own-check.png
// starts its own headless shell by the common rules (browser.mjs) and stops it; needs the dev server on :1273
import { mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9399;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "pets";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
limit(300000, "pets");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

const [W, H] = [844, 390];
const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
const PROMPT = `document.querySelector('[data-walk="go"][data-go="walk.pet"]')`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 100) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(100);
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
async function frame(tab, id, words) {
  const file = `${DIR}p${String(shot.length + 1).padStart(2, "0")}-${id}.png`;
  await tab.shoot(file);
  shot.push({ file, words: `${shot.length + 1}. ${words}` });
}
const key = (tab, type, k, code, vk) => tab.send("Input.dispatchKeyEvent", { type, key: k, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
const pets = async (tab) => JSON.parse(await tab.evaluate(`JSON.stringify(window.__pets().map((p) => ({ id: p.id, kind: p.kind, coat: p.coat, placed: p.placed, floor: p.floor, x: p.x, z: p.z, mood: p.mood, stage: p.stage, t: p.t, moving: p.moving })))`));
const petNow = async (tab, id) => (await pets(tab)).find((p) => p.id === id);

/** the hero is put a little more than a block from an animal, looking past it so that it is seen beside the hero; true when the line of the key is there */
const heroAt = async (tab) => JSON.parse(await tab.evaluate(`JSON.stringify((({ x, z }) => ({ x, z }))(window.__walk.where()))`));
/**
 * the hero is put a little more than a block from an animal, looking at it. true only when it is proven that the key would stroke this very animal: the hero stands where it was put,
 * the line of the key is there, the animal is within the reach, and no other animal is nearer the hero
 */
async function comeTo(tab, id) {
  for (let n = 0; n < 16; n++) {
    const p = await petNow(tab, id);
    const a = (n % 8) * (Math.PI / 4);
    const [x, z] = [p.x - Math.sin(a) * 1.25, p.z - Math.cos(a) * 1.25];
    const others = (await pets(tab)).filter((o) => o.placed && o.id !== id);
    if (others.some((o) => Math.hypot(o.x - x, o.z - z) < 2.4)) continue;
    const put = await tab.evaluate(`window.__walk.put(${x}, ${z}, ${a}, 0.3, 0)`);
    if (!put) continue;
    if (!(await until(tab, PROMPT, 700))) continue;
    const [q, me, rest] = [await petNow(tab, id), await heroAt(tab), (await pets(tab)).filter((o) => o.placed && o.id !== id)];
    const far = Math.hypot(q.x - me.x, q.z - me.z);
    if (far <= 1.6 && !rest.some((o) => Math.hypot(o.x - me.x, o.z - me.z) <= far)) return true;
  }
  return false;
}
/** the first animal of a kind, in the order of the coats asked for, that the hero has come to (`comeTo`); null when it came to none */
async function pick(tab, kind, coats) {
  const list = (await pets(tab)).filter((p) => p.placed && p.kind === kind && p.floor === 0 && p.z > -10);
  list.sort((a, b) => (coats.indexOf(a.coat) + 99) % 99 - (coats.indexOf(b.coat) + 99) % 99);
  for (const p of list) if (await comeTo(tab, p.id)) return p;
  return null;
}
const press = (tab) => tab.evaluate(`${PROMPT}?.click(); "ok"`);

/** the frames of a stroke: six 100 ms apart from the press, then one at each later moment asked for */
async function strokeFrames(tab, id, name, words, later = []) {
  const from = Date.now();
  await press(tab);
  for (let n = 1; n <= 6; n++) {
    while (Date.now() - from < n * 100) await pause(5);
    const p = await petNow(tab, id);
    await frame(tab, `${name}-${n}`, `${words}: ${Date.now() - from} мс после нажатия (ступень ${p.stage}, время отклика ${p.t.toFixed(2)} с).`);
  }
  for (const [ms, text] of later) {
    while (Date.now() - from < ms) await pause(5);
    const p = await petNow(tab, id);
    await frame(tab, `${name}-${ms}`, `${words}: ${text} (время отклика ${p.t.toFixed(2)} с).`);
  }
}

try {
  let tab = await openTab(W, H, { mobile: true });
  await tab.goto("/", 1500);
  await tab.evaluate(`localStorage.clear(); "ok"`);
  say(await walk(tab, false, "en"), "the walk began");
  const all = await pets(tab);
  const placed = all.filter((p) => p.placed);
  console.log(`animals: ${all.length}, placed ${placed.length}: cats ${placed.filter((p) => p.kind === "cat").length}, rabbits ${placed.filter((p) => p.kind === "bunny").length}; court ${placed.filter((p) => p.floor > 0).length}`);
  console.log(placed.map((p) => `${p.kind} ${p.coat} ${p.x.toFixed(1)},${p.z.toFixed(1)}`).join(" | "));
  say(placed.length === all.length, "every animal has a home");

  // the village from its north edge, looking south over the lane to the square
  await tab.evaluate(`window.__walk.put(0, 2.2, 0, 0.1, 0)`);
  await pause(2500);
  await frame(tab, "village", "Общий вид: герой в проулке перед площадью, смотрит на юг. Звери деревни в кадре, сколько попало.");
  // the calls to the screen at the square: with the animals that are stroked, and with them taken out of the picture
  const cost = await tab.measure(1500);
  await tab.evaluate(`window.__petsShow(false); "ok"`);
  await pause(300);
  const bare = await tab.measure(1500);
  await tab.evaluate(`window.__petsShow(true); "ok"`);
  console.log(`at the square: with the animals draws ${cost.draws} tris ${cost.tris} worst ${cost.worst} ms; without them draws ${bare.draws} tris ${bare.tris}`);

  // a cat the hero has surely come to: the line of the key, the first stroke in the near look
  const cat = await pick(tab, "cat", ["ginger", "patched", "tabby", "grey", "black"]);
  say(cat !== null, `the hero came to a cat: ${cat?.coat}`);
  console.log(`prompt: ${await tab.evaluate(`${PROMPT}?.textContent`)}`);
  await pause(500);
  await frame(tab, "prompt", `Герой у кота (${cat.coat}): подпись действия «Pet». Камера ещё за спиной героя.`);
  await strokeFrames(tab, cat.id, "cat", "Кот, первое поглаживание", [[1000, "камера сбоку, спина выгнута, хвост вверх, сердечки"], [1500, "сердечки поднимаются и тают"]]);
  await pause(1300);
  say((await petNow(tab, cat.id)).stage === 1, "the cat remembers the first stroke");
  await frame(tab, "cat-back", "После отклика камера вернулась за спину героя.");

  // the second stroke: it rolls onto its back, then follows
  say((await until(tab, PROMPT, 1500)) || (await comeTo(tab, cat.id)), "the line of the key again");
  const second = Date.now();
  await press(tab);
  for (const [ms, text] of [[500, "переворачивается"], [900, "на спине, лапы вверх"], [1400, "на спине, сердечки"]]) {
    while (Date.now() - second < ms) await pause(5);
    const p = await petNow(tab, cat.id);
    await frame(tab, `cat2-${ms}`, `Кот, второе поглаживание: ${text} (ступень ${p.stage}, время отклика ${p.t.toFixed(2)} с).`);
  }
  await until(tab, `window.__pets().find((p) => p.id === ${cat.id}).mood === "follow"`, 4000);
  say((await petNow(tab, cat.id)).mood === "follow", "after the second stroke the cat follows the hero");
  await key(tab, "keyDown", "w", "KeyW", 87);
  await pause(1300);
  await key(tab, "keyUp", "w", "KeyW", 87);
  await pause(2600);
  const after = await petNow(tab, cat.id);
  const me = await heroAt(tab);
  const behind = Math.hypot(after.x - me.x, after.z - me.z);
  console.log(`the cat ${behind.toFixed(2)} blocks behind the hero, mood ${after.mood}`);
  say(after.mood === "follow" && behind < 2.2, "the cat came after the hero and stands a block and a half behind");
  // the camera looks from the cat's side past it to the hero: the cat is seen behind the hero
  await tab.evaluate(`window.__walk.turn(${Math.atan2(me.x - after.x, me.z - after.z) + 0.45}, 0.35); "ok"`);
  await pause(900);
  await frame(tab, "follow", `Герой прошёл вперёд и остановился: кот пришёл следом и стоит в ${behind.toFixed(1)} блока за героем.`);

  // a rabbit: the first stroke (ears, thump, squat, hop), then the second (it stands tall)
  const bunny = await pick(tab, "bunny", ["white", "spotted", "grey", "sandy"]);
  say(bunny !== null, `the hero came to a rabbit: ${bunny?.coat}`);
  await pause(500);
  const hop = Date.now();
  await press(tab);
  for (const [ms, text] of [[700, "уши прижаты, топает задней лапой"], [1330, "присел перед прыжком"], [1660, "прыжок на месте"]]) {
    while (Date.now() - hop < ms) await pause(5);
    const p = await petNow(tab, bunny.id);
    await frame(tab, `bunny-${ms}`, `Кролик (${bunny.coat}), первое поглаживание: ${text} (время отклика ${p.t.toFixed(2)} с).`);
  }
  await pause(1100);
  say((await until(tab, PROMPT, 1500)) || (await comeTo(tab, bunny.id)), "the line of the key at the rabbit again");
  await press(tab);
  await pause(850);
  await frame(tab, "bunny-tall", "Кролик, второе поглаживание: встал столбиком.");
  for (const l of [...new Set(tab.lines)].slice(0, 8)) console.log(`console day: ${l}`);
  await tab.close();

  // by night: the black cat, one frame of a stroke
  tab = await openTab(W, H, { mobile: true });
  say(await walk(tab, true, null), "the walk began (night)");
  const dark = await pick(tab, "cat", ["black"]);
  say(dark?.coat === "black", `the hero came to the black cat by night: ${dark?.coat}`);
  await pause(500);
  await press(tab);
  await pause(900);
  await frame(tab, "night", `Ночь: кот (${dark.coat}), 0,9 с после нажатия.`);
  for (const l of [...new Set(tab.lines)].slice(0, 8)) console.log(`console night: ${l}`);
  await tab.close();

  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const COLS = 3;
  const width = W * COLS + 16 * (COLS - 1) + 32;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { margin: 16px; background: #1d1b2e; color: #eee; font: 17px/1.3 system-ui, sans-serif; width: ${width - 32}px; }
h1 { font-size: 24px; margin: 0 0 12px; } main { display: grid; grid-template-columns: repeat(${COLS}, ${W}px); gap: 16px; }
figure { margin: 0; } img { display: block; border: 1px solid #3b3760; } figcaption { margin-top: 4px; color: #d8d3f5; }
</style></head><body><h1>Погладить кота и кролика (кадры из игры, 844×390, en, день; последний кадр ночью)</h1><main>${shot.map((s) => `<figure><img src="file://${s.file}" width="${W}" height="${H}"><figcaption>${esc(s.words)}</figcaption></figure>`).join("")}</main></body></html>`;
  const page = `${DIR}own-check.html`;
  writeFileSync(page, html);
  tab = await openTab(width, 800);
  await tab.goto(`file://${page}`, 2500);
  const high = (await tab.evaluate("document.documentElement.scrollHeight")) ?? 800;
  await tab.send("Emulation.setDeviceMetricsOverride", { width, height: high, deviceScaleFactor: 1, mobile: false });
  await pause(600);
  const s = await tab.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  writeFileSync(`${DIR}own-check.png`, Buffer.from(s.result.data, "base64"));
  console.log(`sheet ${DIR}own-check.png ${width}x${high}`);
  await tab.close();
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await own?.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
