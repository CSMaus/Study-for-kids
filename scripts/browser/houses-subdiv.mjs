// the houses of division in the village (.local/tasks/houses-subdiv.md), looked at in the game itself, 844x390, day, en:
//   CDP_PORT=9404 node scripts/browser/houses-subdiv.mjs
// the page of the village from above with the two new sites; the sites from the ground; the sign of the site a, its prompt and the page it opens, with the first example; three
// right answers (each with its beat), the part built after each; then the houses of division finished in the record: the village from the ground and from above.
// frames: shots/houses-subdiv/f<n>-<name>.png; the sheet: shots/houses-subdiv/own-check.png.
// starts its own headless shell by the common rules (browser.mjs) and stops it; needs the dev server on :1273
import { mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";
import { answersOf, READ_STEP } from "./walk.mjs";

const PORT = Number(process.env.CDP_PORT) || 9404;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "houses-subdiv";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
limit(420000, "houses-subdiv");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

const [W, H] = [844, 390];
const NORTH = Math.PI;
const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 150) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(150);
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

/** the game is opened and the walk begun from its menu, as a child begins it */
async function walk(tab, language) {
  await tab.goto("/castle", 3000);
  if (language) {
    await tab.evaluate(seed(language));
    await tab.goto("/castle", 3000);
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
  const file = `${DIR}f${String(shot.length + 1).padStart(2, "0")}-${id}.png`;
  await tab.shoot(file);
  shot.push({ file, words: `${shot.length + 1}. ${words}` });
  console.log(`frame ${id}`);
}
const where = (tab) => tab.evaluate(`JSON.stringify((({ x, z, floor }) => ({ x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, floor }))(window.__walk.where()))`);
const stand = async (tab, x, z, yaw, pitch = 0.12) => {
  await tab.evaluate(`window.__walk.put(${x}, ${z}, ${yaw}, ${pitch}, 0)`);
  await pause(2200);
  return where(tab);
};
const entryNow = (tab) => tab.evaluate(`document.querySelector('[data-part="entry"]')?.textContent ?? ""`);
const conditionNow = (tab) => tab.evaluate(`(document.querySelector('[data-slot="task"] [data-part="condition"]')?.textContent ?? "").slice(0, 160)`);

try {
  const tab = await openTab(W, H, { mobile: true });
  await tab.goto("/", 1500);
  await tab.evaluate(`localStorage.clear(); "ok"`);

  // 1: the walk, an empty save; the page of the village from above comes after the language is set
  say(await walk(tab, "en"), "the walk began (empty save, en)");
  await tab.goto("/village", 6000);
  const names = await tab.evaluate(`[...document.querySelectorAll('nav a')].map((a) => a.textContent).join(" | ")`);
  say(String(names).includes("Division"), `the list of the themes of the village has division: ${names}`);
  await frame(tab, "above-empty", `Вид сверху (страница деревни), пустое сохранение. Темы: ${names}`);

  // 2: the two sites from the ground
  say(await walk(tab, null), "the walk began again");
  say(true, `at the far lane, south of the site a: ${await stand(tab, -34, 64, NORTH)}`);
  await frame(tab, "site-a", "Место домика деления a с земли: герой на дальней дорожке, смотрит на север.");
  say(true, `south of the site b: ${await stand(tab, 34, 64, NORTH)}`);
  await frame(tab, "site-b", "Место домика деления b с земли.");
  say(true, `on the road of the south, by the last plots of sand: ${await stand(tab, 0, 53, 0)}`);
  await frame(tab, "road", "Продолжение южной дороги к дальней дорожке (между участками песка).");

  // 3: the sign of the site a: the prompt, the key, the page of the house
  await stand(tab, -34, 60.7, NORTH, 0.05);
  const prompted = await until(tab, `document.querySelector('[data-game="sign.prompt"][data-sign="house.division.a"]')`, 6000);
  say(prompted, `the prompt of the sign of the site a is shown: ${await tab.evaluate(`document.querySelector('[data-game="sign.prompt"]')?.textContent ?? "none"`)}`);
  await frame(tab, "sign-prompt", "У таблички места a: подсказка действия.");
  await tab.evaluate(`document.querySelector('[data-game="sign.prompt"]')?.click(); "ok"`);
  const opened = await until(tab, `location.pathname.endsWith("/topics/division/house/a")`, 15000);
  say(opened, `the sign opens the page of the house: ${await tab.evaluate("location.pathname")}`);
  for (let n = 0; n < 160 && (await tab.evaluate(`window.__dragonHouse?.state?.() ?? "none"`)) !== "lie"; n++) await pause(250);
  await pause(1200);
  const first = await entryNow(tab);
  say(/\d+ : \d+ = \?/.test(first), `the first example is a division: «${first}»; ${await conditionNow(tab)}`);
  await frame(tab, "first-example", `Страница домика деления a, первый пример: ${first}`);

  // 4: three right answers, each with its beat (about 0.9 s), the part built after each
  const answers = await answersOf(tab.evaluate, "division/house-a");
  say(Array.isArray(answers) && answers.length === 7, `the answers of the house are known: ${JSON.stringify(answers)}`);
  for (let n = 1; n <= 3; n++) {
    const step = JSON.parse(await tab.evaluate(READ_STEP));
    const example = await entryNow(tab);
    const right = answers[step.at - 1];
    const pressed = await tab.evaluate(`(() => { const b = [...document.querySelectorAll("[data-choice]")].find((el) => el.dataset.choice === ${JSON.stringify(String(right))}); if (!b) return "none"; b.click(); return "ok"; })()`);
    await pause(1100);
    const solved = await until(tab, `document.querySelector('[data-slot="task"] [data-task="next"]')`, 6000);
    say(pressed === "ok" && solved, `part ${step.at}: «${example}», answered ${right}, the part is built (${await entryNow(tab)})`);
    await pause(3800);
    await frame(tab, `built-${n}`, `Верный ответ ${n}: ${example.replace("?", String(right))}. Часть ${step.at} из ${step.of} построена.`);
    await tab.evaluate(`document.querySelector('[data-slot="task"] [data-task="next"]')?.click(); "ok"`);
    await pause(2200);
  }

  // 5: the houses of division finished in the record (with those of before): the village from the ground and from above
  await tab.evaluate(`(() => {
    const record = JSON.parse(localStorage.getItem("kids_state") || "{}");
    record.progress = record.progress || {};
    const lessons = record.progress.lessons && typeof record.progress.lessons === "object" ? record.progress.lessons : { version: 1, open: {}, done: {} };
    lessons.open = {};
    for (const [key, seed] of [["addition/house/a", 3], ["multiplication/house/a", 5], ["division/house/a", 7], ["division/house/b", 8]]) lessons.done[key + "?" + seed] = { form: "house", seed, day: "2026-12-28" };
    record.progress.lessons = lessons;
    localStorage.setItem("kids_state", JSON.stringify(record));
    return "ok";
  })()`);
  say(await walk(tab, null), "the walk began with the houses built");
  say(true, `south of the house a: ${await stand(tab, -34, 65, NORTH)}`);
  await frame(tab, "house-a", "Домик деления a построен (запись): камень, синяя крыша.");
  say(true, `south of the house b: ${await stand(tab, 34, 65, NORTH)}`);
  await frame(tab, "house-b", "Домик деления b построен: доски, розовая крыша.");
  say(true, `by the house of multiplication a, on the lane: ${await stand(tab, -30, 36.5, NORTH)}`);
  await frame(tab, "old-house", "Домик умножения a (старая запись) на прежнем месте, с переулка.");
  await tab.goto("/village", 6000);
  await frame(tab, "above-built", "Вид сверху с домиками: сложение a, умножение a, деление a и b.");

  for (const l of [...new Set(tab.lines)].filter((x) => !x.includes("tanstack-router") && !x.includes("code-split"))) console.log(`console: ${l}`);

  // the sheet
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1d1b2b;color:#fff;font:15px/1.25 sans-serif"><div style="display:grid;grid-template-columns:repeat(3,562px);gap:8px;padding:8px">${shot.map((f) => `<figure style="margin:0"><img src="file://${f.file}" style="width:562px;display:block"><figcaption>${esc(f.words)}</figcaption></figure>`).join("")}</div></body>`;
  writeFileSync(`${DIR}own-check.html`, html);
  await tab.send("Emulation.setDeviceMetricsOverride", { width: 1718, height: 900, deviceScaleFactor: 1, mobile: false });
  await tab.goto(`file://${DIR}own-check.html`, 1500);
  const high = Number(await tab.evaluate(`document.documentElement.scrollHeight`));
  await tab.send("Emulation.setDeviceMetricsOverride", { width: 1718, height: high, deviceScaleFactor: 1, mobile: false });
  await pause(400);
  await tab.shoot(`${DIR}own-check.png`);
  console.log(`sheet shots/houses-subdiv/own-check.png (${shot.length} frames)`);
  await tab.close();
} catch (err) {
  red++;
  console.error(String(err?.stack ?? err));
} finally {
  await own?.stop();
}
process.exit(red ? 1 : 0);
