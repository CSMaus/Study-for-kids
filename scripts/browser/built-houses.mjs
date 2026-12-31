// a house the child builds, as its page shows it: before the first task, after some answers (growing and grown), and whole.
//   node scripts/browser/built-houses.mjs      (HOUSE=addition/a, SIZE=1280x800, STEPS=2 answers, LANG=en, SHOTS="400,3000" after each answer)
// out: shots/built-houses/<topic>-<which>-<size>-<what>.png. its own headless shell by the common rules; needs the dev server on :1273
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { limit, openTab, pause } from "./castle-cdp.mjs";
import { READ_STEP, answerWith, answersOf, press, startScript } from "./walk.mjs";

limit(110000, "built-houses");
const OUT = new URL("../../shots/built-houses/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const { HOUSE = "addition/a", SIZE = "1280x800", STEPS = "2", TONGUE = "en", SHOTS = "400,3000" } = process.env;
const [topic, which] = HOUSE.split("/");
const [W, H] = SIZE.split("x").map(Number);
const name = (what) => `${OUT}${topic}-${which}-${SIZE}-${what}.png`;
/** every house of every topic built, as a record of a device */
const BUILD_ALL = `(async () => {
  const [{ buildLesson, PROGRESS_VERSION, }, { HOUSES }, { builtSpots }, { parseProgress }] = await Promise.all([import("/src/lessons/engine/index.ts"), import("/src/lessons/topics/index.ts"), import("/src/lessons/topics/plots.ts"), import("/src/lessons/engine/progress.ts")]);
  const done = {};
  let seed = 21;
  for (const topic of Object.keys(HOUSES)) for (const which of ["a", "b"]) {
    const lesson = buildLesson(HOUSES[topic][which], seed);
    done[topic + "/house/" + which + "?" + seed] = { form: "house", seed, day: "2026-12-23", examples: lesson.ids.map((key) => ({ key, hinted: false })) };
    seed++;
  }
  const record = JSON.parse(localStorage.getItem("kids_state") || "{}");
  record.version = 1;
  record.settings = record.settings ?? { lang: "en", reducedMotion: null };
  record.progress = { ...(record.progress ?? {}), lessons: { version: PROGRESS_VERSION, open: {}, done } };
  localStorage.setItem("kids_state", JSON.stringify(record));
  return JSON.stringify(builtSpots(parseProgress({ version: PROGRESS_VERSION, open: {}, done })));
})()`;
/** VILLAGE=1: the houses where they stand in the village, each from its front and from its side, on the walk */
async function village() {
  const tab = await openTab(W, H, { mobile: H < 500 });
  const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
  const click = (sel) => tab.evaluate(`(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return "none"; b.click(); return "ok"; })()`);
  await tab.goto("/", 1500);
  await tab.evaluate(`localStorage.clear(); "ok"`);
  const spots = JSON.parse(await tab.evaluate(BUILD_ALL));
  console.log(`houses: ${JSON.stringify(spots)}`);
  await tab.goto(`/${process.env.NIGHT ? "?night=1" : ""}`, 5000);
  for (let t = 0; t < 60 && (await state()) !== "walk"; t++) {
    await click('[data-game="start.play"], [data-game="start.continue"]');
    await click('[data-game="look.done"]');
    await pause(500);
  }
  await pause(2500);
  for (const [n, spot] of spots.entries()) {
    const door = ((spot.door ?? 0) * Math.PI) / 2;
    for (const [side, turn] of [["front", 0.35], ["side", 1.2]]) {
      const [dx, dz] = [Math.sin(door + turn) * 10.5, Math.cos(door + turn) * 10.5];
      const stood = await tab.evaluate(`window.__walk.put(${spot.at[0] + dx}, ${spot.at[1] + dz}, ${Math.atan2(-dx, -dz)}, 0.12, 0)`);
      await pause(1100);
      await tab.shoot(`${OUT}village-${SIZE}-${process.env.NIGHT ? "night-" : ""}${n + 1}-${side}.png`);
      console.log(`${stood ? "ok " : "RED"} ${spot.id} ${side}`);
    }
    // the room, from its middle toward the door and toward the back wall
    for (const [side, yaw] of [["door", 0], ["room", Math.PI]]) {
      const stood = await tab.evaluate(`window.__walk.put(${spot.at[0] - 1.5}, ${spot.at[1] + (yaw ? 1.5 : 0)}, ${yaw + 0.4}, 0.2, 0)`);
      await pause(900);
      await tab.shoot(`${OUT}village-${SIZE}-${process.env.NIGHT ? "night-" : ""}${n + 1}-${side}.png`);
      console.log(`${stood ? "ok " : "RED"} ${spot.id} ${side}`);
    }
  }
  await tab.close();
}
const browser = await launchBrowser();
let red = 0;
try {
  if (process.env.VILLAGE) {
    await village();
    await browser.stop();
    process.exit(0);
  }
  const tab = await openTab(W, H, { mobile: H < 500 });
  await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript(TONGUE) });
  const page = `/topics/${topic}/house/${which}?seed=31`;
  if (process.env.FROM_VILLAGE) {
    // the way a child comes: the village first, then the page of the house with no new loading of the game
    // (the page keeps the names of 250 files only, and the list of the houses is asked of the very file the game took)
    await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: "performance.setResourceTimingBufferSize(9000)" });
    await tab.goto("/", 3000);
    for (let t = 0; t < 60 && (await tab.evaluate(`window.__game?.state() ?? "none"`)) !== "walk"; t++) {
      await tab.evaluate(`document.querySelector('[data-game="look.done"], [data-game="start.play"], [data-game="start.continue"]')?.click(); "ok"`);
      await pause(500);
    }
    await pause(1500);
    console.log(`the village: ${await tab.evaluate(`window.__game?.state() ?? "none"`)}`);
    await tab.evaluate(`history.pushState({}, "", ${JSON.stringify(page)}); dispatchEvent(new PopStateEvent("popstate")); "ok"`);
    await pause(6000);
    const known = await tab.evaluate(`Promise.all([...new Set(performance.getEntriesByType("resource").map((e) => e.name).filter((n) => /\\/src\\/look\\/houses\\.ts(\\?|$)/.test(n)))].map((n) => import(n))).then((all) => Math.max(0, ...all.map((m) => m.houseStands?.().length ?? 0)))`);
    console.log(`${known > 0 ? "ok " : "RED"} came from the village: its list has ${known} houses`);
  } else await tab.goto(page, 5000);
  const step = async () => JSON.parse(await tab.evaluate(READ_STEP));
  const answers = await answersOf(tab.evaluate, `${topic}/house-${which}`);
  await tab.shoot(name("0"));
  for (let n = 0; n < Number(STEPS); n++) {
    const at = await step();
    if (!at || at.done) {
      // the house is whole: its room and its yard grow in, and the night falls
      await pause(5000);
      await tab.shoot(name("end"));
      break;
    }
    const said = await tab.evaluate(answerWith(answers?.[at.at - 1]));
    if (said !== "ok") {
      red++;
      console.log(`RED ${at.at}: ${said}`);
      break;
    }
    const t0 = Date.now();
    const last = n === Number(STEPS) - 1;
    for (const ms of last ? SHOTS.split(",").map(Number) : [900]) {
      await pause(Math.max(0, t0 + ms - Date.now()));
      if (last) await tab.shoot(name(`${n + 1}-${ms}`));
    }
    if (!last) {
      for (let t = 0; t < 40 && (await step())?.at === at.at; t++) {
        await tab.evaluate(press("next"));
        await pause(250);
      }
    }
    console.log(`ok  ${at.at} of ${at.of}`);
  }
  for (const line of [...new Set(tab.lines)].filter((l) => !l.includes("React DevTools"))) console.log(`    ${line.slice(0, 200)}`);
  await tab.close();
} catch (err) {
  red++;
  console.error(`RED ${String(err?.stack ?? err)}`);
} finally {
  await browser.stop();
}
process.exit(red ? 1 : 0);
