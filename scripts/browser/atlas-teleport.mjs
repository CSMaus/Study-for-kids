// the beacons of the atlas take the hero where they say (src/lib/atlasPlaces.ts): in the walk the atlas is opened by M, a beacon of the village's page is pressed, and where the hero then
// stands (or the page it went to) is read. also shoots the opened atlas to shots/<ATLAS_OUT or atlas-v2>/ (day 1280x800, night 1280x800 and 844x390) for the look of the marks.
//   CDP_PORT=9400 node scripts/browser/atlas-teleport.mjs
import { mkdirSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9400;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = process.env.ATLAS_OUT || "atlas-v2";
const { openTab, pause, DIR } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const limit = setTimeout(() => {
  console.error("RED atlas-teleport gave up after 600 s");
  process.exit(1);
}, 600000);

const STATE = `document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none"`;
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
  storeCastle(previewState("built"));
  await (await import("/src/i18n.ts")).default.changeLanguage("ru");
  return "seeded";
})()`;

async function walk(tab, night) {
  await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
  await tab.evaluate(SEED);
  await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  await until(tab, `window.__walk`, 30000);
  await pause(2500);
}
const openAtlas = async (tab) => {
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "m", code: "KeyM", windowsVirtualKeyCode: 77, text: "m" });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "m", code: "KeyM", windowsVirtualKeyCode: 77 });
  return until(tab, `document.querySelector('[data-slot="castle-atlas"] [data-beacon]')`, 30000);
};
const where = (tab) => tab.evaluate(`JSON.stringify({ path: location.pathname, at: window.__walk?.where?.() ?? null })`).then(JSON.parse);

try {
  // TREES=1: only the sketch of the trees (.local/atlas/trees.html), shot whole
  if (process.env.TREES) {
    const tab = await openTab(1000, 800);
    await tab.send("Page.navigate", { url: new URL("../../.local/atlas/trees.html", import.meta.url).href });
    await pause(1500);
    const high = await tab.evaluate(`document.documentElement.scrollHeight`);
    await tab.send("Emulation.setDeviceMetricsOverride", { width: 1000, height: high, deviceScaleFactor: 1, mobile: false });
    await pause(500);
    await tab.shoot(`${DIR}trees.png`);
    console.log(`ok  trees sketch, ${high} px high`);
    await tab.close();
    process.exit(0);
  }
  // the look: the atlas open, with the hero and the beacons
  // BEACONS_ONLY=1: no shots, only the beacons pressed
  for (const [night, w, h, mobile] of process.env.BEACONS_ONLY ? [] : [
    [false, 1280, 800, false],
    [true, 1280, 800, false],
    [true, 844, 390, true],
    [false, 844, 390, true],
  ]) {
    const tab = await openTab(w, h, { mobile });
    await walk(tab, night);
    const ok = await openAtlas(tab);
    await pause(1500);
    const n = await tab.evaluate(`document.querySelectorAll('[data-slot="castle-atlas"] [data-beacon]').length + " beacons, hero " + document.querySelectorAll('[data-slot="castle-atlas"] [data-mark="here"]').length`);
    await tab.shoot(`${DIR}${night ? "night" : "day"}-${w}x${h}.png`);
    console.log(`${ok ? "ok " : "RED"} shot ${night ? "night" : "day"} ${w}x${h}: ${n}`);
    // the page of the whole map, by its tab (over the book on a wide screen, on the page of a phone)
    await tab.evaluate(`(document.querySelector('[data-slot="castle-atlas"] [data-tab="world"]') ?? document.querySelector('[data-slot="castle-atlas"] [data-hot="tab-world"]'))?.dispatchEvent(new MouseEvent("click", { bubbles: true })); "ok"`);
    const world = await until(tab, `document.querySelector('[data-slot="castle-atlas"] [data-page="world"] [data-part="labels"]')`, 10000);
    await pause(800);
    const wn = await tab.evaluate(`document.querySelectorAll('[data-page="world"] [data-beacon]').length + " beacons, hero " + document.querySelectorAll('[data-page="world"] [data-mark="here"]').length + ", labels " + document.querySelectorAll('[data-page="world"] [data-part="labels"] text').length`);
    await tab.shoot(`${DIR}world-${night ? "night" : "day"}-${w}x${h}.png`);
    console.log(`${world ? "ok " : "RED"} shot world ${night ? "night" : "day"} ${w}x${h}: ${wn}`);
    await tab.close();
  }
  // the beacons: each pressed from a fresh walk (SHOTS_ONLY=1: none)
  if (!process.env.SHOTS_ONLY) for (const [id, check] of [
    ["to-square", (r) => r.at && r.at.place === "world" && Math.abs(r.at.x) < 3 && Math.abs(r.at.z - 17.5) < 3],
    ["to-camp", (r) => r.at && r.at.place === "world" && r.at.z < -20],
    ["to-sandbox", (r) => r.path === "/sandbox"],
  ]) {
    const tab = await openTab(1280, 800);
    await walk(tab, false);
    const before = await where(tab);
    await openAtlas(tab);
    // the book opens on the whole map: the village is turned to by its tab, as a child does, and its beacon pressed there
    await until(tab, `document.querySelector('[data-slot="castle-atlas"] [data-part="layer"]')?.getAttribute("data-phase") === "open"`, 10000);
    await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-tab="village"]')?.click(); "ok"`);
    await until(tab, `!document.querySelector('[data-slot="castle-atlas"] [data-part="pages"][data-turning]') && document.querySelector('[data-slot="castle-atlas"] [data-spread]:not([inert]) [data-page="village"] [data-beacon="${id}"]')`, 10000);
    await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-spread]:not([inert]) [data-page="village"] [data-beacon="${id}"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true })); "ok"`);
    await pause(4000);
    const r = await where(tab);
    console.log(`${check(r) ? "ok " : "RED"} ${id}: before ${JSON.stringify(before.at && { x: +before.at.x.toFixed(1), z: +before.at.z.toFixed(1) })}, after path ${r.path}, at ${JSON.stringify(r.at && { place: r.at.place, x: +r.at.x.toFixed(1), z: +r.at.z.toFixed(1), yaw: +r.at.yaw.toFixed(2) })}`);
    if (id === "to-camp") await tab.shoot(`${DIR}teleport-camp.png`);
    await tab.close();
  }
} finally {
  clearTimeout(limit);
  await own?.stop();
}
process.exit(0);
