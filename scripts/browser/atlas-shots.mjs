// the atlas of the castle in the game (src/components/CastleAtlas.tsx): the game is opened on the live server, a castle is put into the store (built, the throne room's chest and finds and the
// bedroom's chest opened), the walk is entered and the atlas is opened by each of its ways in: the button of the map in the corner, the key of the map, a press on the small map. it is shot by day
// and by night on a wide screen (1280x800) and on a phone held sideways (844x390, both pages). the pictures go to shots/atlas-game/.
//   CDP_PORT=9400 node scripts/browser/atlas-shots.mjs            all the pictures
//   CDP_PORT=9400 node scripts/browser/atlas-shots.mjs ways       only the ways in: each must show the same atlas
// a headless shell is started on the port when none is there (scripts/browser/browser.mjs), and stopped at the end.
import { mkdirSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9400;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "atlas-game";
const { openTab, pause, DIR } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const limit = setTimeout(() => {
  console.error("RED atlas-shots gave up after 600 s");
  process.exit(1);
}, 600000);

const STATE = `document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none"`;
const ATLAS = `document.querySelector('[data-slot="castle-atlas"] [data-part="atlas"]')`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 250) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(250);
  }
  return false;
};

/** the castle of the pictures: built, with a few things opened, as in the sketches */
const SEED = `(async () => {
  const { storeCastle } = await import("/src/lib/castle.ts");
  const { previewState } = await import("/src/castle/state/preview.ts");
  const r = await import("/src/castle/state/rules.ts");
  let s = previewState("built");
  s = r.openChest(s, "throne"); s = r.findIn(s, "throne"); s = r.openChest(s, "bedroom");
  storeCastle(s);
  // the language of the pictures (ATLAS_LANG, Russian when not given): kept in the store by the change itself
  await (await import("/src/i18n.ts")).default.changeLanguage(${JSON.stringify(process.env.ATLAS_LANG ?? "ru")});
  return "seeded";
})()`;

async function walk(tab, night) {
  await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
  await tab.evaluate(SEED);
  await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
  await tab.evaluate(`import("/src/i18n.ts").then((m) => m.default.changeLanguage(${JSON.stringify(process.env.ATLAS_LANG ?? "ru")})).then(() => "ok")`);
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  await until(tab, `document.querySelector('[data-slot="mini-map"][data-part="lens"]:not([data-empty])')`, 30000);
  await pause(2500);
}

/** what the atlas on the screen is: its look, its pages, the rooms on it */
const SEEN = `JSON.stringify((() => { const a = document.querySelector('[data-slot="castle-atlas"][data-part="layer"]'); if (!a || !a.querySelector('[data-part="atlas"]')) return null;
  return { look: a.dataset.look, pages: [...a.querySelectorAll('[data-part="page"]')].map((p) => p.dataset.page), rooms: a.querySelectorAll('[data-room]').length, labels: a.querySelectorAll('[data-k="label"]').length, notes: a.querySelectorAll('[data-k="note"]').length, maps: document.querySelectorAll('[data-slot="castle-map"], [data-game="map.world"]').length }; })())`;

async function shots() {
  for (const night of [false, true]) {
    const time = night ? "night" : "day";
    for (const [w, h, mobile] of [
      [1280, 800, false],
      [844, 390, true],
    ]) {
      const tab = await openTab(w, h, { mobile });
      await walk(tab, night);
      await tab.evaluate(`document.querySelector('[data-game="hud.map"]')?.click(); "ok"`);
      const shown = await until(tab, ATLAS, 10000);
      await pause(2000);
      await tab.shoot(`${DIR}${time}-${w}x${h}.png`);
      console.log(`${shown ? "ok " : "RED"} ${time} ${w}x${h}: ${await tab.evaluate(SEEN)}`);
      if (mobile) {
        // the other page of the book: the tab that is not the shown page
        await tab.evaluate(`(() => { const shown = document.querySelector('[data-slot="castle-atlas"] [data-part="page"]')?.dataset.page; document.querySelector('[data-hot="tab-' + (shown === "village" ? "castle" : "village") + '"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })); return "ok"; })()`);
        await pause(1500);
        await tab.shoot(`${DIR}${time}-${w}x${h}-p2.png`);
        console.log(`    page 2: ${await tab.evaluate(SEEN)}`);
      }
      for (const l of [...new Set(tab.lines)]) console.log(`    console: ${l}`);
      await tab.close();
    }
  }
}

/** every way in opens the same atlas */
async function ways() {
  const tab = await openTab(1280, 800);
  await walk(tab, false);
  const back = async () => {
    await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-part="close"]')?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 10000);
    await pause(800);
  };
  const way = async (name, act) => {
    await act();
    const ok = await until(tab, ATLAS, 10000);
    await pause(1200);
    await tab.shoot(`${DIR}way-${name}.png`);
    console.log(`${ok ? "ok " : "RED"} way ${name}: state ${await tab.evaluate(STATE)}, ${await tab.evaluate(SEEN)}`);
    await back();
  };
  await way("hud-button", () => tab.evaluate(`document.querySelector('[data-game="hud.map"]')?.click(); "ok"`));
  await way("key-m", async () => {
    await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "m", code: "KeyM", windowsVirtualKeyCode: 77, text: "m" });
    await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "m", code: "KeyM", windowsVirtualKeyCode: 77 });
  });
  await way("mini-map", async () => {
    const box = JSON.parse(await tab.evaluate(`(() => { const m = document.querySelector('[data-slot="mini-map"][data-part="map"]'); if (!m) return "null"; const r = m.getBoundingClientRect(); return JSON.stringify({ x: r.left + r.width / 2, y: r.top + r.height * 0.8 }); })()`));
    if (!box) return;
    await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x: box.x, y: box.y, button: "left", clickCount: 1 });
    await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x, y: box.y, button: "left", clickCount: 1 });
  });
  await way("pause-menu", async () => {
    await tab.evaluate(`document.querySelector('[data-game="pause.button"]')?.click(); "ok"`);
    await pause(800);
    await tab.evaluate(`document.querySelector('[data-game="pause.map"]')?.click(); "ok"`);
  });
  for (const l of [...new Set(tab.lines)]) console.log(`    console: ${l}`);
  await tab.close();
  // the view of a grown-up: the plan of the rooms in its panel is the same atlas
  const view = await openTab(1280, 800);
  await view.goto("/castle?view=1&at=40", 9000);
  await view.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-part="toggle"]')?.click(); "ok"`);
  const ok = await until(view, ATLAS, 10000);
  await pause(1500);
  await view.shoot(`${DIR}way-overview-plan.png`);
  console.log(`${ok ? "ok " : "RED"} way overview-plan: ${await view.evaluate(SEEN)}`);
  await view.close();
  const dev = await openTab(1280, 800);
  await dev.goto("/castle-unlock?state=built&open=true&press=true", 4000);
  const ok2 = await until(dev, ATLAS, 10000);
  await pause(1500);
  await dev.shoot(`${DIR}way-castle-unlock.png`);
  console.log(`${ok2 ? "ok " : "RED"} way castle-unlock: ${await dev.evaluate(SEEN)}`);
  await dev.close();
}

try {
  if (process.argv[2] === "ways") await ways();
  else await shots();
} finally {
  clearTimeout(limit);
  await own?.stop();
}
process.exit(0);
