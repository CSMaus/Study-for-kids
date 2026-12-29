// the atlas opens on the page of the place the hero is in: M in the village, at the mine of the dragons, by the sea and in a room of the castle; which tab is marked is read, and each is shot.
//   node scripts/browser/atlas-first.mjs        (SIZE=1280x800, NIGHT=1)
// frames: shots/atlas-first/<size>-<place>.png. its own headless shell by the common rules; needs the dev server on :1273
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(150000, "atlas-first");
const OUT = new URL("../../shots/atlas-first/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SIZE = process.env.SIZE ?? "1280x800";
const [W, H] = SIZE.split("x").map(Number);
const url = `/castle${process.env.NIGHT ? "?night=1" : ""}`;
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
const browser = await launchBrowser();
try {
  const tab = await openTab(W, H, { mobile: H < 500 });
  const until = async (expression, most = 15000) => {
    for (let t = 0; t < most; t += 200) {
      if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
      await pause(200);
    }
    return false;
  };
  const key = async (code, name, vk) => {
    await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: name, code, windowsVirtualKeyCode: vk });
    await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: name, code, windowsVirtualKeyCode: vk });
  };
  const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
  const settled = (place) => until(`window.__walk?.where().place === "${place}" && window.__walk.where().phase === "walk" && !window.__walk.busy()?.travelling && !window.__walk.busy()?.loading && ${STATE}.startsWith("walk")`);
  await tab.goto(url, 1200);
  await tab.evaluate(`(async () => { const { storeCastle } = await import("/src/lib/castle.ts"); const { previewState } = await import("/src/castle/state/preview.ts"); storeCastle(previewState("built")); await (await import("/src/i18n.ts")).default.changeLanguage("ru"); return "ok"; })()`);
  await tab.goto(url, 1200);
  await until(`${STATE} !== "none" && ${STATE} !== "loading"`);
  for (let n = 0; n < 6 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(`${STATE}.startsWith("walk")`, 8000);
  }
  await settled("world");
  for (const [place, inside, want] of [
    ["village", "world", "village"],
    ["mine", "world", "mountain"],
    ["sea", "world", "world"],
    ["throne", "throne", "castle"],
  ]) {
    if (inside === "world") await tab.evaluate(`window.__goPlace("${place}"); "ok"`);
    else {
      // into the room by its beacon on the page of the castle, as a child goes
      await key("KeyM", "m", 77);
      await until(`document.querySelector('[data-tab="castle"]')`);
      await pause(1800);
      await tab.evaluate(`document.querySelector('[data-tab="castle"]').click(); "ok"`);
      await until(`document.querySelector('[data-slot="castle-atlas"] [data-room="${place}"]')`);
      await pause(900);
      await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-room="${place}"]').dispatchEvent(new MouseEvent("click", { bubbles: true })); "ok"`);
    }
    await pause(1200);
    say(await settled(inside), `герой: ${place}`);
    await key("KeyM", "m", 77);
    await until(`document.querySelector('[data-slot="castle-atlas"] [data-part="sheet"]')`);
    await pause(1900);
    const tabs = await tab.evaluate(`[...document.querySelectorAll('[data-slot="castle-atlas"] [data-tab][data-here]')].map((t) => t.dataset.tab).join()`);
    say(String(tabs).split(",").includes(want), `атлас открыт на: ${tabs} (нужно ${want})`);
    await tab.shoot(`${OUT}${SIZE}-${place}.png`);
    await key("KeyM", "m", 77);
    const back = await until(`${STATE}.startsWith("walk")`, 5000);
    say(back, `M закрывает атлас в игру: ${await tab.evaluate(STATE)}`);
    if (!back) {
      await tab.shoot(`${OUT}${SIZE}-${place}-stuck.png`);
      for (const l of [...new Set(tab.lines)].slice(-5)) console.log(`    ${l.slice(0, 300)}`);
      break;
    }
  }
  await tab.close();
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await browser.stop();
}
process.exit(red ? 1 : 0);
