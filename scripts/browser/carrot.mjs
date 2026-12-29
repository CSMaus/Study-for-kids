// the carrot of the walk (src/castle/walk/carrot.ts, carrotView.ts; src/world/pets.ts), looked at in the game's own walk on the page of development /castle-walk:
//   CDP_PORT=9397 node scripts/browser/carrot.mjs
// the kitchen: the bunch on the table, the line "Take a carrot", the carrot in the hand. the nest: the dragon is stroked, then fed (the flame, the flight, the hearts). the village: a
// rabbit is fed (the hand held out, the three bites, the hop with the hearts, it follows), a cat sniffs and turns away. frames: shots/carrot/c<n>-<name>.png; the sheet:
// shots/carrot/check.png. starts its own headless shell by the common rules (browser.mjs) and stops it; needs the dev server on :1273
import { mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9397;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "carrot";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
limit(420000, "carrot");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

const [W, H] = [844, 390];
const LINE = (id) => `document.querySelector('[data-walk="go"][data-go="${id}"]')`;
const ANY_LINE = `document.querySelector('[data-walk="go"]')`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 100) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(100);
  }
  return false;
};
const json = async (tab, expression) => JSON.parse(await tab.evaluate(`JSON.stringify(${expression})`));

let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
const shot = [];
async function frame(tab, id, words) {
  const file = `${DIR}c${String(shot.length + 1).padStart(2, "0")}-${id}.png`;
  await tab.shoot(file);
  shot.push({ file, words: `${shot.length + 1}. ${words}` });
}

async function walk(tab, search) {
  await tab.goto(`/castle-walk?${search}`, 3000);
  const ok = await until(tab, `window.__walk && window.__walk.where().phase === "walk" && window.__carrot`, 60000);
  await tab.evaluate(`window.__carrot?.behind(); "ok"`);
  await pause(2500);
  return ok;
}
const carrot = (tab) => json(tab, "window.__carrot.now()");
const pets = (tab) => json(tab, `window.__pets().map((p) => ({ id: p.id, kind: p.kind, coat: p.coat, placed: p.placed, floor: p.floor, x: p.x, z: p.z, mood: p.mood, stage: p.stage, t: p.t, stay: p.stay }))`);
const petNow = async (tab, id) => (await pets(tab)).find((p) => p.id === id);
const heroAt = (tab) => json(tab, `(({ x, z }) => ({ x, z }))(window.__walk.where())`);
const press = (tab) => tab.evaluate(`${ANY_LINE}?.click(); "ok"`);
const lineNow = (tab) => tab.evaluate(`${ANY_LINE}?.getAttribute("data-go") + " = " + ${ANY_LINE}?.textContent`);

/** the hero is put a little more than a block from an animal, looking at it, with no other animal nearer; true when the line asked for is there */
async function comeTo(tab, id, line) {
  for (let n = 0; n < 16; n++) {
    const p = await petNow(tab, id);
    const a = (n % 8) * (Math.PI / 4);
    const [x, z] = [p.x - Math.sin(a) * 1.25, p.z - Math.cos(a) * 1.25];
    const others = (await pets(tab)).filter((o) => o.placed && o.id !== id);
    if (others.some((o) => Math.hypot(o.x - x, o.z - z) < 2.4)) continue;
    if (!(await tab.evaluate(`window.__walk.put(${x}, ${z}, ${a}, 0.3, 0)`))) continue;
    if (!(await until(tab, LINE(line), 700))) continue;
    const [q, me] = [await petNow(tab, id), await heroAt(tab)];
    if (Math.hypot(q.x - me.x, q.z - me.z) <= 1.6) return true;
  }
  return false;
}
async function pick(tab, kind, line) {
  const list = (await pets(tab)).filter((p) => p.placed && p.kind === kind && p.floor === 0 && p.z > -10 && p.mood === "roam");
  for (const p of list) if (await comeTo(tab, p.id, line)) return p;
  return null;
}
/** frames at moments after a press */
async function after(tab, name, words, moments) {
  const from = Date.now();
  await press(tab);
  for (const [ms, text] of moments) {
    while (Date.now() - from < ms) await pause(5);
    await frame(tab, `${name}-${ms}`, `${words}: ${text} (${Date.now() - from} мс после нажатия).`);
  }
}

try {
  /* ---------- the kitchen: the bunch on the table, the line, the carrot in the hand ---------- */
  let tab = await openTab(W, H, { mobile: true });
  say(await walk(tab, "place=kitchen&by=niche-west"), "the walk began in the kitchen");
  // between the middle chair and the east one of the south row, facing the table (north)
  say(await tab.evaluate(`window.__walk.put(0.95, 2.75, Math.PI, -0.3)`), "the hero stands at the table by the bunch");
  say(await until(tab, LINE("walk.carrot.take"), 3000), `the line of the key by the bunch: ${await lineNow(tab)}`);
  await pause(800);
  await frame(tab, "table", "Кухня: герой у стола, на столе дощечка с пучком морковок, подпись действия «Take a carrot».");
  await press(tab);
  await pause(700);
  const held = await carrot(tab);
  say(held.hand.carrot === true, "a carrot is in the hand");
  say(!(await tab.evaluate(`!!${LINE("walk.carrot.take")}`)), "with a carrot in the hand the bunch gives no second one");
  await tab.evaluate(`window.__walk.put(4.5, 4.6, Math.PI, -0.1); "ok"`);
  await pause(1200);
  await frame(tab, "hand-room", "Кухня: морковка в правой руке героя (вид сзади сбоку).");
  for (const l of [...new Set(tab.lines)].slice(0, 6)) console.log(`console kitchen: ${l}`);
  await tab.close();

  /* ---------- the nest: the dragon is stroked, then fed ---------- */
  tab = await openTab(W, H, { mobile: true });
  say(await walk(tab, "place=nest&by=gallery-nest"), "the walk began in the nest");
  // a point by a body of the dragon where the line of the key is: round its head first, then round every body
  const bodies = await json(tab, "window.__walk.dragon()");
  console.log(`dragon bodies: ${bodies.map((b) => `${b.part} r${b.radius.toFixed(2)}`).join(", ")}`);
  const order = [...bodies.filter((b) => /head|snout|jaw/.test(b.part)), ...bodies];
  let near = false;
  for (const b of order) {
    for (let n = 0; n < 8 && !near; n++) {
      const a = n * (Math.PI / 4);
      const far = b.radius + 0.3 + 0.75;
      const [x, z] = [b.a[0] + Math.sin(a) * far, b.a[2] + Math.cos(a) * far];
      if (!(await tab.evaluate(`window.__walk.put(${x}, ${z}, ${a + Math.PI}, 0.1)`))) continue;
      near = await until(tab, LINE("walk.pet"), 500);
    }
    if (near) break;
  }
  say(near, `the hero stands by the dragon, the line: ${await lineNow(tab)}`);
  await pause(600);
  await frame(tab, "dragon-line", "Гнездо: герой у дракона, подпись действия «Pet».");
  await after(tab, "dragon-pet", "Дракона гладят", [[450, "рука поднята к дракону, тёплый выдох"], [1100, "сердечки над головой дракона"]]);
  await until(tab, `window.__carrot.now().treat === null`, 5000);
  await tab.evaluate(`window.__carrot.give(); "ok"`);
  say(await until(tab, LINE("walk.feed"), 2000), `with a carrot the line at the dragon: ${await lineNow(tab)}`);
  await pause(500);
  await frame(tab, "dragon-feed-line", "Гнездо: морковка в руке, подпись действия «Feed».");
  await after(tab, "dragon-feed", "Дракона кормят", [[350, "рука с морковкой протянута вверх"], [1100, "огонёк на морковке, она темнеет"], [1900, "поджаренная морковка летит в пасть"], [2900, "съел, сердечки"]]);
  await until(tab, `window.__carrot.now().treat === null`, 6000);
  say((await carrot(tab)).hand.carrot === false, "the dragon ate the carrot: the hand is empty");
  for (const l of [...new Set(tab.lines)].slice(0, 6)) console.log(`console nest: ${l}`);
  await tab.close();

  /* ---------- the village: a rabbit is fed, a cat sniffs and turns away ---------- */
  tab = await openTab(W, H, { mobile: true });
  say(await walk(tab, "place=world"), "the walk began in the village");
  await tab.evaluate(`window.__carrot.give(); "ok"`);
  const bunny = await pick(tab, "bunny", "walk.feed");
  say(bunny !== null, `the hero came to a rabbit with a carrot (${bunny?.coat}), the line: ${await lineNow(tab)}`);
  await pause(500);
  await frame(tab, "bunny-line", `Деревня: герой с морковкой у кролика (${bunny?.coat}), подпись действия «Feed».`);
  await after(tab, "bunny", "Кролик ест", [[300, "рука с морковкой протянута, кролик встаёт"], [700, "взял морковку, она целая у рта"], [1200, "первый укус: морковка короче"], [1800, "второй укус"], [2350, "третий укус: остались листья"], [2800, "прыжок от радости, сердечки"]]);
  say((await carrot(tab)).hand.carrot === false, "the rabbit took the carrot: the hand is empty");
  await until(tab, `window.__pets().find((p) => p.id === ${bunny.id}).mood === "follow"`, 4000);
  const fed = await petNow(tab, bunny.id);
  say(fed.mood === "follow" && fed.stay === 30, `after the carrot the rabbit follows for ${fed.stay} s`);

  await tab.evaluate(`window.__carrot.give(); "ok"`);
  const cat = await pick(tab, "cat", "walk.pet");
  say(cat !== null, `the hero came to a cat with a carrot (${cat?.coat}), the line: ${await lineNow(tab)}`);
  await pause(500);
  await after(tab, "cat", "Кот и морковка", [[500, "нюхает морковку, нос вверх"], [1500, "отвернулся, глаза закрыты, хвост вверх"]]);
  const still = await carrot(tab);
  say(still.hand.carrot === true && still.hand.to === null, "the cat refused: the carrot is still in the hand");
  for (const l of [...new Set(tab.lines)].slice(0, 8)) console.log(`console village: ${l}`);
  await tab.close();

  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const COLS = 3;
  const width = W * COLS + 16 * (COLS - 1) + 32;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { margin: 16px; background: #1d1b2e; color: #eee; font: 17px/1.3 system-ui, sans-serif; width: ${width - 32}px; }
h1 { font-size: 24px; margin: 0 0 12px; } main { display: grid; grid-template-columns: repeat(${COLS}, ${W}px); gap: 16px; }
figure { margin: 0; } img { display: block; border: 1px solid #3b3760; } figcaption { margin-top: 4px; color: #d8d3f5; }
</style></head><body><h1>Морковка с кухни: взять, покормить кролика, кот, дракон (кадры из игры, 844×390, день)</h1><main>${shot.map((s) => `<figure><img src="file://${s.file}" width="${W}" height="${H}"><figcaption>${esc(s.words)}</figcaption></figure>`).join("")}</main></body></html>`;
  const page = `${DIR}check.html`;
  writeFileSync(page, html);
  tab = await openTab(width, 800);
  await tab.goto(`file://${page}`, 2500);
  const high = (await tab.evaluate("document.documentElement.scrollHeight")) ?? 800;
  await tab.send("Emulation.setDeviceMetricsOverride", { width, height: high, deviceScaleFactor: 1, mobile: false });
  await pause(600);
  const s = await tab.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  writeFileSync(`${DIR}check.png`, Buffer.from(s.result.data, "base64"));
  console.log(`sheet ${DIR}check.png ${width}x${high}`);
  await tab.close();
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await own?.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
