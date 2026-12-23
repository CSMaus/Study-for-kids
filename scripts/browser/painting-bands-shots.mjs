// the pictures on the walls of the village at each band of classes (the owner's word of 23.12.2026: the pictures follow the class the player chose):
//   node scripts/browser/painting-bands-shots.mjs
// starts the headless shell by the common rules (browser.mjs) on BANDS_PORT (9396), needs the dev server on :1273. the band is set by the mechanism itself (src/world/band.ts, setBand),
// as the choice of a class will set it. first a sheet of every picture of each band, big, laid over the page; then each picture near, from where the hero stands in its house, at
// 1280x800 for every band, and one picture at 844x390. says in lines whether the faces on the walls stayed (the band changes only the picture of all the pictures).
// out: shots/painting-bands/<band>-<house>-<spot>-w<w>x<h>.png and sheet-<band>-w<w>x<h>.png
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.BANDS_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");

limit(1500000, "painting-bands-shots");
const OUT = new URL("../../shots/painting-bands/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const BANDS = ["younger", "middle", "older"];
const browser = await launchBrowser({ port: PORT });
let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};
const turned = (door, [i, k]) => [[i, k], [k, -i], [-i, -k], [-k, i]][door];
const placeOf = (house, local) => {
  const [dx, dz] = turned(house.door, local);
  return [house.at[0] + dx, house.at[1] + dz];
};
const yawOf = (house, dir) => {
  const [dx, dz] = turned(house.door, dir);
  return Math.atan2(dx, dz);
};
const SPOTS = {
  training: [
    { name: "board", stand: [0, -0.6], dir: [0, -1], pitch: 0.12 },
    { name: "left", stand: [-1.4, -1.5], dir: [-1, 0], pitch: 0.12 },
    { name: "right", stand: [1.4, -1.5], dir: [1, 0], pitch: 0.12 },
  ],
  home: [
    { name: "back", stand: [0.2, 0.6], dir: [0, -1], pitch: 0.12 },
    { name: "left", stand: [-0.3, 0.9], dir: [-1, -0.75], pitch: 0.12 },
    { name: "right", stand: [1.4, 1.6], dir: [1, 0], pitch: 0.14 },
  ],
};

async function walkIn(w, h) {
  const tab = await openTab(w, h);
  const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
  const has = (sel) => tab.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
  await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
  await tab.goto("/", 1500);
  await tab.evaluate(`localStorage.clear(); localStorage.setItem("i18nextLng", "ru"); "ok"`);
  let band = "younger";
  const setBand = async (b) => {
    band = b;
    return tab.evaluate(`(async () => { const m = await import("/src/world/band.ts"); m.setBand(${JSON.stringify(b)}); return m.currentBand(); })()`);
  };
  // the walk, from the start screen; again when the page was loaded anew under it (the dev server reloads it when a file changes), and the band set again
  const start = async () => {
    await tab.goto("/", 6000);
    for (let n = 0; n < 60; n++) {
      if (await has('[data-game="look.done"]')) await tab.evaluate(`document.querySelector('[data-game="look.done"]').click(); "ok"`);
      else if (await has('[data-game="start.play"], [data-game="start.continue"]')) await tab.evaluate(`document.querySelector('[data-game="start.continue"], [data-game="start.play"]').click(); "ok"`);
      await pause(500);
      if (!(await has('[data-game="look.done"]')) && (await state()) === "walk" && (await tab.evaluate(`!!window.__walk`))) break;
    }
    await pause(3000);
    say((await state()) === "walk", `${w}x${h}: прогулка [${await state()}]`);
    await setBand(band);
  };
  await start();
  const houses = await tab
    .evaluate(`(async () => { const v = await import("/src/lib/villageMap.ts"); return JSON.stringify(v.VILLAGE_HOUSES.map((h) => ({ id: h.id, kind: h.kind, at: h.at, door: h.door }))); })()`)
    .then(JSON.parse);
  const put = async (x, z, yaw, pitch = 0) => {
    for (let tries = 0; tries < 3 && !(await tab.evaluate(`!!window.__walk`)); tries++) {
      console.log("    страница загрузилась заново: снова в прогулку");
      await start();
    }
    return tab.evaluate(`window.__walk?.put(${x}, ${z}, ${yaw}, ${pitch}, 0) ?? false`);
  };
  return { tab, houses, setBand, put };
}
const SHEETS_ONLY = process.argv.includes("--sheets");

try {
  /* ---------- 1280x800: the sheet of each band, then every picture near at each band ---------- */
  {
    const [w, h] = [1280, 800];
    const { tab, houses, setBand, put } = await walkIn(w, h);
    const tag = `w${w}x${h}`;
    // --band=<one> shoots one band near (the sheets of all three are shot always)
    const only = process.argv.find((a) => a.startsWith("--band="))?.slice("--band=".length);
    for (const band of BANDS) {
      say((await setBand(band)) === band, `ступень ${band} задана через setBand`);
      // the sheet: the picture of all the pictures of the band, each point four points big, laid over the page
      await tab.evaluate(`(async () => {
        const { atlas } = await import("/src/world/paintings.ts");
        const a = atlas(${JSON.stringify(band)});
        const c = document.createElement("canvas");
        c.id = "band-sheet";
        c.width = a.width; c.height = a.height;
        c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(a.pixels), a.width, a.height), 0, 0);
        Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: "99999", imageRendering: "pixelated", height: "${h}px", width: (a.width / a.height * ${h}) + "px", background: "#333" });
        document.body.appendChild(c);
        return "ok";
      })()`);
      await pause(300);
      await tab.shoot(`${OUT}sheet-${band}-${tag}.png`);
      console.log(`    кадр sheet-${band}-${tag}`);
      await tab.evaluate(`document.getElementById("band-sheet")?.remove(); "ok"`);
      if (SHEETS_ONLY || (only && only !== band)) continue;
      for (const house of houses) {
        for (const spot of SPOTS[house.kind] ?? []) {
          const [x, z] = placeOf(house, spot.stand);
          say(await put(x, z, yawOf(house, spot.dir), spot.pitch), `${band} ${house.id}: встали у картины ${spot.name}`);
          await pause(1300);
          await tab.shoot(`${OUT}${band}-${house.id}-${spot.name}-${tag}.png`);
          console.log(`    кадр ${band}-${house.id}-${spot.name}-${tag}`);
        }
      }
    }
    await setBand("younger");
    for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("code-split"))) console.log(`console ${l.slice(0, 300)}`);
    await tab.close();
  }

  /* ---------- 844x390: one picture of each band, the board of the house of addition ---------- */
  if (!SHEETS_ONLY) {
    const [w, h] = [844, 390];
    const { tab, houses, setBand, put } = await walkIn(w, h);
    const tag = `w${w}x${h}`;
    const house = houses.find((x) => x.id === "training-addition");
    const spot = SPOTS.training[0];
    for (const band of BANDS) {
      await setBand(band);
      const [x, z] = placeOf(house, spot.stand);
      say(await put(x, z, yawOf(house, spot.dir), spot.pitch), `${band} ${house.id}: встали у доски`);
      await pause(1300);
      await tab.shoot(`${OUT}${band}-${house.id}-${spot.name}-${tag}.png`);
      console.log(`    кадр ${band}-${house.id}-${spot.name}-${tag}`);
    }
    await setBand("younger");
    await tab.close();
  }
} finally {
  await browser.stop();
}
console.log(red ? `находок: ${red}` : "без находок");
process.exit(red ? 1 : 0);
