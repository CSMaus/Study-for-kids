// variants of the ground of the night atlas, for the owner to choose (23.12.2026): the atlas is opened by night in the game, as atlas-shots.mjs does, and the green of its ground is put
// in the page for another colour, variant by variant, then shot. nothing of the code changes: the colours are changed in the page only.
//   CDP_PORT=9398 node scripts/browser/atlas-night-bg.mjs        shots/atlas-night-bg/<variant>-<size>.png
import { mkdirSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9398;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "atlas-night-bg";
const { openTab, pause, DIR } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

/** the green of the night ground and its lines, as the palette has them (ui-kit/src/components/castle-atlas/palette.ts) */
const GREEN = ["#24463f", "#2f584e"];
const VARIANTS = [
  { name: "0-now", ground: GREEN[0], line: GREEN[1] },
  { name: "1-deep-blue", ground: "#1b2a52", line: "#25386a" },
  { name: "2-blue-violet", ground: "#2b2660", line: "#373078" },
  { name: "3-sea-teal", ground: "#173a4a", line: "#21505f" },
  { name: "4-candle-parchment", ground: "#4a3b2a", line: "#5c4a35" },
];

const STATE = `document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none"`;
const ATLAS = `document.querySelector('[data-slot="castle-atlas"] [data-part="atlas"]')`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 250) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(250);
  }
  return false;
};
const SEED = `(async () => {
  const { storeCastle } = await import("/src/lib/castle.ts");
  const { previewState } = await import("/src/castle/state/preview.ts");
  const r = await import("/src/castle/state/rules.ts");
  let s = previewState("built");
  s = r.openChest(s, "throne"); s = r.findIn(s, "throne"); s = r.openChest(s, "bedroom");
  storeCastle(s);
  await (await import("/src/i18n.ts")).default.changeLanguage("ru");
  return "seeded";
})()`;

/** every fill and stroke of the atlas that is one colour put for another; the colours of the page are read as the browser computes them, so a hex and an rgb are both found */
const swap = (from, to) => `(() => {
  const hex = (c) => { const m = String(c).match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/); return m ? "#" + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("") : String(c).toLowerCase(); };
  const pairs = ${JSON.stringify(from)}.map((f, i) => [f.toLowerCase(), ${JSON.stringify(to)}[i]]);
  let n = 0;
  for (const el of document.querySelectorAll('[data-slot="castle-atlas"] *')) {
    const cs = getComputedStyle(el);
    for (const prop of ["fill", "stroke", "stop-color", "background-color"]) {
      const now = hex(cs.getPropertyValue(prop));
      for (const [f, t] of pairs) if (now === f) { el.style.setProperty(prop, t); n++; }
    }
  }
  return n;
})()`;

try {
  for (const [w, h, mobile] of [
    [1280, 800, false],
    [844, 390, true],
  ]) {
    const tab = await openTab(w, h, { mobile });
    await tab.goto("/castle?night=1", 3000);
    await tab.evaluate(SEED);
    await tab.goto("/castle?night=1", 3000);
    await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
    for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
      await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
      await until(tab, `(${STATE}).startsWith("walk")`, 30000);
    }
    await pause(2500);
    await tab.evaluate(`document.querySelector('[data-game="hud.map"]')?.click(); "ok"`);
    const shown = await until(tab, ATLAS, 10000);
    await pause(2000);
    let current = GREEN;
    for (const v of VARIANTS) {
      const next = [v.ground, v.line];
      const changed = await tab.evaluate(swap(current, next));
      current = next;
      await pause(400);
      await tab.shoot(`${DIR}${v.name}-${w}x${h}.png`);
      console.log(`${shown ? "ok " : "RED"} ${v.name} ${w}x${h}: ${changed} colours changed`);
    }
    await tab.close();
  }
} finally {
  if (own) await own.stop();
}
process.exit(0);
