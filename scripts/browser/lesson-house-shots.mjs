// the houses of the size of the village (23.12.2026, .local/lesson-houses.md): a slip on a house and the example that comes in its place, at two screens, and the line of
// the total of a house of multiplication; the four houses built in the village from above and from the walk; at the sign of a built house, at its gate and at its door, in the first
// person and in the third, with the line of the key of action; the door opened by F, the walk in through it, and the room inside. `--village` leaves the slips out.
//   node scripts/browser/lesson-house-shots.mjs
// starts the headless shell by the common rules (browser.mjs) on CDP_PORT (9398 when not given), needs the dev server on :1273. out: shots/lesson-houses/
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { READ_STEP, answersOf, startScript } from "./walk.mjs";

const PORT = Number(process.env.CDP_PORT) || 9398;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(900000, "lesson-house-shots");
const OUT = new URL("../../shots/lesson-houses/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

// the game is played across the screen only (the owner's word of 23.12.2026): no upright screen
const SIZES = [
  { name: "wide", width: 1280, height: 800, mobile: false },
  { name: "across", width: 844, height: 390, mobile: true },
];
const HOUSES = [
  { topic: "addition", which: "a" },
  { topic: "multiplication", which: "b" },
];

let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

/** the numbers offered, and the condition, as the page shows them */
const OFFER = `JSON.stringify({ choices: [...document.querySelectorAll("[data-choice]")].map((b) => b.dataset.choice), condition: document.querySelector('[data-part="condition"]')?.innerText ?? "", feedback: document.querySelector('[data-slot="verdict"]')?.innerText ?? "" })`;
const clickChoice = (value) => `(() => { const b = [...document.querySelectorAll("[data-choice]")].find((el) => el.dataset.choice === ${JSON.stringify(String(value))}); if (!b) return "none"; b.click(); return "ok"; })()`;

/** the record of a device with the four houses built, made in the page by the engine of the dev server */
const BUILD_ALL = `(async () => {
  const [{ buildLesson, PROGRESS_VERSION }, { HOUSES }] = await Promise.all([import("/src/lessons/engine/index.ts"), import("/src/lessons/topics/index.ts")]);
  const done = {};
  let seed = 21;
  for (const topic of ["addition", "multiplication"]) for (const which of ["a", "b"]) {
    const lesson = buildLesson(HOUSES[topic][which], seed);
    done[topic + "/house/" + which + "?" + seed] = { form: "house", seed, day: "2026-12-23", examples: lesson.ids.map((key) => ({ key, hinted: false })) };
    seed++;
  }
  const record = JSON.parse(localStorage.getItem("kids_state") || "{}");
  record.version = 1;
  record.settings = record.settings ?? { lang: "ru", reducedMotion: null };
  record.progress = { ...(record.progress ?? {}), lessons: { version: PROGRESS_VERSION, open: {}, done } };
  localStorage.setItem("kids_state", JSON.stringify(record));
  const { builtSpots } = await import("/src/lessons/topics/plots.ts");
  const { parseProgress } = await import("/src/lessons/engine/progress.ts");
  return JSON.stringify(builtSpots(parseProgress({ version: PROGRESS_VERSION, open: {}, done })));
})()`;

const browser = await launchBrowser({ port: PORT });
try {
  /* ---------- a slip, and the example in its place ---------- */
  for (const size of process.argv.includes("--village") ? [] : SIZES) {
    for (const house of HOUSES) {
      const tab = await openTab(size.width, size.height, { mobile: size.mobile });
      await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("ru") });
      await tab.goto(`/topics/${house.topic}/house/${house.which}?seed=31`, 5000);
      await pause(900);
      const name = `${house.topic}-${house.which}-${size.name}`;
      const answers = await answersOf(tab.evaluate, `${house.topic}/house-${house.which}`);
      const before = JSON.parse(await tab.evaluate(OFFER));
      say(before.choices.length === 4, `${name}: четыре кнопки ответа (${before.choices.join(", ")})`);
      await tab.shoot(`${OUT}slip-${name}-before.png`);
      const wrong = before.choices.find((value) => Number(value) !== answers?.[0]);
      await tab.evaluate(clickChoice(wrong));
      await pause(900);
      const after = JSON.parse(await tab.evaluate(OFFER));
      const step = JSON.parse(await tab.evaluate(READ_STEP));
      say(after.condition !== before.condition && !step.solved && step.at === 1, `${name}: после ошибки (${wrong}) другой пример, часть не построена: «${after.condition.replace(/\n/g, " ")}»`);
      await tab.shoot(`${OUT}slip-${name}-after.png`);
      if (house.topic === "multiplication") {
        // the example in its place answered right: the line of the total under it, with both records of the same rows
        const now = await answersOf(tab.evaluate, `${house.topic}/house-${house.which}`);
        await tab.evaluate(clickChoice(now?.[0]));
        await pause(900);
        const total = await tab.evaluate(`document.querySelector('[data-part="summary"]')?.innerText ?? ""`);
        say(/^\d ряд(а|ов) по \d: \d · \d = \d · \d = \d+$/.test(total.trim()), `${name}: строка итога «${total}»`);
        await tab.shoot(`${OUT}total-${name}.png`);
      }
      const lines = [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools"));
      for (const l of lines) say(false, `консоль ${name}: ${l.slice(0, 200)}`);
      await tab.close();
    }
  }

  /* ---------- the four houses built, in the village ---------- */
  for (const size of SIZES.slice(0, 2)) {
    const tab = await openTab(size.width, size.height, { mobile: size.mobile });
    const tag = size.name;
    const state = () => tab.evaluate(`window.__game?.state() ?? "none"`);
    const has = (sel) => tab.evaluate(`!!document.querySelector(${JSON.stringify(sel)})`);
    const click = async (sel) => {
      const at = await tab.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      if (!at) return false;
      await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at[0], y: at[1] });
      for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: "left", buttons: type === "mousePressed" ? 1 : 0, clickCount: 1 });
      await pause(500);
      return true;
    };
    const key = async (code, k, vk, hold = 0) => {
      await tab.send("Input.dispatchKeyEvent", { type: "keyDown", code, key: k, windowsVirtualKeyCode: vk });
      if (hold) await pause(hold);
      await tab.send("Input.dispatchKeyEvent", { type: "keyUp", code, key: k, windowsVirtualKeyCode: vk });
    };
    const until = async (test, tries = 40) => {
      for (let n = 0; n < tries; n++) {
        if (await test()) return true;
        await pause(500);
      }
      return false;
    };
    const where = () => tab.evaluate(`JSON.stringify(window.__walk?.where?.() ?? null)`).then((s) => JSON.parse(s));
    const put = (x, z, yaw, pitch = 0) => tab.evaluate(`window.__walk.put(${x}, ${z}, ${yaw}, ${pitch}, 0)`);
    /** the lines of the key of action on the screen: the sign's and the walk's (a door) */
    const prompts = async () => JSON.parse(await tab.evaluate(`JSON.stringify([...document.querySelectorAll('[data-game="sign.prompt"], [data-walk="go"]')].map((el) => el.innerText.replace(/\\s+/g, " ").trim()))`));
    const report = async (what) => {
      const cam = JSON.parse(await tab.evaluate(`JSON.stringify(window.__walk.camera())`));
      const at = await where();
      console.log(`    ${what}: камера ${cam.mode} ${cam.distance?.toFixed?.(2)} из ${cam.asked}, герой ${at?.x?.toFixed(1)}, ${at?.z?.toFixed(1)}, подсказки ${JSON.stringify(await prompts())}`);
      return cam;
    };

    await tab.send("Emulation.setUserAgentOverride", { userAgent: await tab.evaluate("navigator.userAgent"), acceptLanguage: "ru" });
    await tab.goto("/", 1500);
    await tab.evaluate(`localStorage.clear(); localStorage.setItem("i18nextLng", "ru"); "ok"`);
    const spots = JSON.parse(await tab.evaluate(BUILD_ALL));
    say(spots.length === 4, `${tag}: построено домиков в деревне ${spots.length}`);
    await tab.goto("/", 6000);

    await click('[data-game="start.overview"]');
    await until(async () => (await state()) === "overview");
    await pause(3500);
    await tab.shoot(`${OUT}village-above-${tag}.png`);
    await key("Escape", "Escape", 27);
    await pause(1000);

    await click('[data-game="start.play"], [data-game="start.continue"]');
    for (let n = 0; n < 30 && !(await has('[data-game="look.done"]')) && (await state()) !== "walk"; n++) await pause(500);
    for (let n = 0; n < 20; n++) {
      if (await has('[data-game="look.done"]')) await tab.evaluate(`document.querySelector('[data-game="look.done"]').click(); "ok"`);
      await pause(500);
      if (!(await has('[data-game="look.done"]')) && (await state()) === "walk") break;
    }
    await until(async () => (await state()) === "walk", 60);
    await pause(3000);
    say((await state()) === "walk", `${tag}: прогулка`);
    // where the picture of the room of a built house hung in the air before it went with its house onto the site (its own cell (0, 2.6, -2.4) of the house, in the middle of the village)
    say(await put(0, 4, Math.PI, 0.12), `${tag}: встали к северу от площади`);
    await pause(1500);
    await tab.shoot(`${OUT}air-picture-${tag}${process.argv.includes("--before") ? "-before" : ""}.png`);
    if (process.argv.includes("--before")) {
      await tab.close();
      continue;
    }

    {
      // the first sign before any key was pressed: the line of the controls is still up, and the line of the sign must not stand on it; the board shows the sign of the topic
      const first = JSON.parse(await tab.evaluate(`JSON.stringify(window.__signs?.() ?? [])`)).find((s) => s.id === `house.${spots[0].id}`);
      say(await put(first.x, first.z + 2.4, Math.PI, 0.05), `${tag}: встали у первой таблички`);
      await pause(1500);
      const hint = JSON.parse(await tab.evaluate(`JSON.stringify((() => { const el = document.querySelector('[data-slot="walk-pad"][data-part="hint"]'); return el ? getComputedStyle(el).visibility : "none"; })())`));
      say(hint !== "visible", `${tag}: строка управления спрятана, пока видна подсказка F (${hint}, подсказки ${JSON.stringify(await prompts())})`);
      await tab.shoot(`${OUT}sign-hint-${tag}.png`);
    }

    for (const [n, spot] of spots.entries()) {
      const [x, z] = spot.at;
      // the walk looks along (sin, cos) of the yaw: toward -z is the yaw of pi. from the road behind the sign, a few steps toward the house, as a child comes: the body turns to the way it goes
      const signs = JSON.parse(await tab.evaluate(`JSON.stringify(window.__signs?.() ?? [])`));
      const sign = signs.find((s) => s.id === `house.${spot.id}`);
      say(await put(x - 2, z + 10, Math.PI, 0.05), `${tag}: встали перед домиком ${spot.id} (табличка ${sign?.x}, ${sign?.z})`);
      await key("KeyW", "w", 87, 350);
      await pause(1800);
      await report(`перед домиком ${spot.id}`);
      await tab.shoot(`${OUT}built-${spot.id}-${tag}.png`);
      if (n > 0) continue;
      // the line of the key of action, without the key's own label
      const line = async () => (await prompts()).map((p) => p.replace(/^F\s+/, "")).join(" | ");
      // the first person (the game's own view) and then the third (V): the sign, the gate, the door, the door open and inside
      for (const view of ["first", "third"]) {
        if (view === "third") await key("KeyV", "v", 86);
        const shot = `${spot.id}-${tag}${view === "third" ? "-third" : ""}`;
        // at the sign, facing its board: the sign's line, to build the house again
        say(await put(sign.x, sign.z + 2.4, Math.PI, 0.05), `${tag}: встали у таблички ${spot.id}`);
        await key("KeyW", "w", 87, 150);
        await pause(1500);
        const atSign = await report(`${view}: у таблички ${spot.id}`);
        say((await line()) === "Перестроить домик", `${tag} ${view}: у таблички построенного домика одна подсказка «Перестроить домик» (${await line()})`);
        say(atSign.mode === view, `${tag} ${view}: у таблички вид ${atSign.mode}`);
        await tab.shoot(`${OUT}at-sign-${shot}.png`);
        // beside the sign, facing the house: not the sign's line
        say(await put(sign.x + 2, sign.z + 1.5, Math.PI, 0.05), `${tag}: встали рядом с табличкой ${spot.id}`);
        await key("KeyW", "w", 87, 150);
        await pause(1200);
        say((await line()) === "", `${tag} ${view}: рядом с табличкой, лицом к домику, подсказки нет (${await line()})`);
        // between the sign and the house, on the path through the gate of the fence, facing the house
        say(await put(x, z + 6.2, Math.PI, 0.05), `${tag}: встали у калитки ${spot.id}`);
        await key("KeyW", "w", 87, 150);
        await pause(1500);
        await report(`${view}: у калитки ${spot.id}`);
        await tab.shoot(`${OUT}at-gate-${shot}.png`);
        say(await put(x, z + 4.6, Math.PI, 0.05), `${tag}: встали у двери ${spot.id}`);
        // up to the shut door as a child walks: the leaf stops the hero in front of it
        await key("KeyW", "w", 87, 900);
        await pause(1200);
        const atDoor = await report(`${view}: у двери ${spot.id}`);
        say((await line()) === "Открыть дверь", `${tag} ${view}: у двери одна подсказка «Открыть дверь» (${await line()})`);
        if (view === "third") say(atDoor.mode === "third" && atDoor.distance >= 1.6, `${tag}: у двери камера за спиной героя, не в голове (${atDoor.distance})`);
        await tab.shoot(`${OUT}at-door-${shot}.png`);
        await key("KeyF", "f", 70);
        await pause(1500);
        await report(`${view}: дверь открыта ${spot.id}`);
        say((await line()) === "Закрыть дверь", `${tag} ${view}: у открытой двери одна подсказка «Закрыть дверь» (${await line()})`);
        await tab.shoot(`${OUT}door-open-${shot}.png`);
        // the walk in: forward through the doorway
        await key("KeyW", "w", 87, 1600);
        await pause(800);
        const inside = await where();
        say(inside && inside.z < z + 3 && Math.abs(inside.x - x) < 4, `${tag} ${view}: вошли в домик через дверь (${inside?.x?.toFixed(1)}, ${inside?.z?.toFixed(1)}; дом ${x}, ${z})`);
        await report(`${view}: внутри ${spot.id}`);
        await tab.shoot(`${OUT}inside-${shot}.png`);
        await tab.evaluate(`window.__walk.turn(0, 0); "ok"`);
        await pause(800);
        await tab.shoot(`${OUT}inside-back-${shot}.png`);
        // out again and the door shut behind, for the next view
        say(await put(x, z + 3.9, 0, 0.05), `${tag}: вышли из домика`);
        await pause(500);
        await key("KeyF", "f", 70);
        await pause(800);
      }
      // back to the first person, the game's own view, for the other houses
      await key("KeyV", "v", 86);
    }
    const lines = [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router") && !l.includes("React DevTools"));
    for (const l of lines) say(false, `консоль деревни ${tag}: ${l.slice(0, 200)}`);
    await tab.close();
  }
} catch (err) {
  red++;
  console.error(String(err?.stack ?? err));
} finally {
  await browser.stop();
}
console.log(`shots ${OUT}`);
process.exit(red ? 1 : 0);
