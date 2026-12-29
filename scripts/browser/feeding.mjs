// the feeding of the animals, played with the key of action in the game itself: a carrot out of a basket and a rabbit, a fish and a cat, the wrong food to each; and each basket is shot.
//   node scripts/browser/feeding.mjs        (SIZE=1280x800, NIGHT=1, LANG_IS=ru, PILES=1 for every basket and the table of the kitchen instead of the animals)
// frames: shots/feeding/<size>-<day|night>-<name>.png. its own headless shell by the common rules; needs the dev server on :1273
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(170000, "feeding");
const OUT = new URL("../../shots/feeding/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SIZE = process.env.SIZE ?? "1280x800";
const [W, H] = SIZE.split("x").map(Number);
const url = `/castle${process.env.NIGHT ? "?night=1" : ""}`;
const name = (what) => `${OUT}${SIZE}-${process.env.NIGHT ? "night" : "day"}-${what}.png`;
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
const browser = await launchBrowser();
try {
  const tab = await openTab(W, H, { mobile: H < 500 });
  const until = async (expression, most = 15000) => {
    for (let t = 0; t < most; t += 100) {
      if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
      await pause(100);
    }
    return false;
  };
  const json = async (expression) => JSON.parse(await tab.evaluate(`JSON.stringify(${expression})`));
  const act = async () => {
    await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "f", code: "KeyF", windowsVirtualKeyCode: 70 });
    await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "f", code: "KeyF", windowsVirtualKeyCode: 70 });
  };
  const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
  const line = () => tab.evaluate(`document.querySelector('[data-walk="go"]')?.getAttribute("data-go") ?? "none"`);
  const lineIs = (id, most = 1200) => until(`document.querySelector('[data-walk="go"][data-go="${id}"]')`, most);
  await tab.goto(url, 1200);
  await tab.evaluate(`(async () => { const { storeCastle } = await import("/src/lib/castle.ts"); const { previewState } = await import("/src/castle/state/preview.ts"); storeCastle(previewState("built")); await (await import("/src/i18n.ts")).default.changeLanguage("${process.env.LANG_IS ?? "ru"}"); return "ok"; })()`);
  await tab.goto(url, 1200);
  await until(`${STATE} !== "none" && ${STATE} !== "loading"`);
  for (let n = 0; n < 6 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(`${STATE}.startsWith("walk")`, 8000);
  }
  say(await until(`window.__walk?.where().phase === "walk" && window.__carrot && ${STATE}.startsWith("walk")`, 30000), "игра идёт");
  await tab.evaluate(`window.__carrot.behind(); "ok"`);
  await tab.evaluate(`(async () => { window.__piles = (await import("/src/castle/walk/food.ts")).FOOD_PILES; return "ok"; })()`);
  const piles = await json(`window.__piles`);
  /** the hero stands before a basket and looks at it */
  const toPile = async (p) => {
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      if (!(await tab.evaluate(`window.__walk.put(${p.x - Math.sin(a) * 1.15}, ${p.z - Math.cos(a) * 1.15}, ${a}, 0.25, ${p.floor})`))) continue;
      if (await lineIs(`walk.${p.food}.take`, 700)) return true;
    }
    return false;
  };
  const pets = () => json(`window.__pets().map((p) => ({ id: p.id, kind: p.kind, placed: p.placed, floor: p.floor, x: p.x, z: p.z, mood: p.mood }))`);
  const toPet = async (kind, want) => {
    for (const { id } of (await pets()).filter((p) => p.placed && p.kind === kind && p.mood === "roam" && p.floor === 0 && p.z > -10))
      for (let k = 0; k < 4; k++) {
        const p = (await pets()).find((q) => q.id === id);
        const a = (k * Math.PI) / 2;
        if ((await pets()).some((q) => q.id !== id && q.placed && Math.hypot(q.x - p.x, q.z - p.z) < 2.6)) break;
        if (!(await tab.evaluate(`window.__walk.put(${p.x - Math.sin(a) * 1.25}, ${p.z - Math.cos(a) * 1.25}, ${a}, 0.2, 0)`))) continue;
        if (await lineIs(want, 500)) return id;
      }
    return null;
  };
  if (process.env.PILES) {
    for (const p of piles) {
      say(await toPile(p), `${p.id}: ${await line()}`);
      await pause(700);
      await tab.shoot(name(p.id));
    }
  } else {
    for (const [food, likes, other] of [["carrot", "bunny", "cat"], ["fish", "cat", "bunny"]]) {
      const pile = piles.find((p) => p.id === `${food}.square`);
      say(await toPile(pile), `у корзины подпись: ${await line()}`);
      await act();
      say(await until(`window.__carrot.now().hand.food === "${food}"`, 1500), `в руке: ${food}`);
      await pause(500);
      await tab.shoot(name(`${food}-hand`));
      const refuses = await toPet(other, "walk.pet");
      say(refuses !== null, `${other} рядом, в руке ${food}: ${await line()}`);
      await act();
      say(await until(`window.__pets().find((p) => p.id === ${refuses}).mood === "refuse"`, 1500), `${other} нюхает и отворачивается`);
      await pause(1700);
      await tab.shoot(name(`${food}-${other}-no`));
      say((await json(`window.__carrot.now().hand`)).food === food, "еда осталась в руке");
      const eats = await toPet(likes, "walk.feed");
      say(eats !== null, `${likes} рядом: ${await line()}`);
      await act();
      say(await until(`window.__pets().find((p) => p.id === ${eats}).mood === "eat"`, 1500), `${likes} ест`);
      await pause(900);
      await tab.shoot(name(`${food}-${likes}-takes`));
      await pause(700);
      await tab.shoot(name(`${food}-${likes}-bites`));
      say(await until(`window.__pets().find((p) => p.id === ${eats}).mood === "follow"`, 6000), `${likes} идёт за героем, рука пуста: ${JSON.stringify((await json(`window.__carrot.now().hand`)).food)}`);
    }
  }
  for (const l of [...new Set(tab.lines)].filter((x) => /error/i.test(x)).slice(0, 5)) console.log(`    ${l.slice(0, 300)}`);
  await tab.close();
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await browser.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(red ? 1 : 0);
