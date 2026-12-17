// photographs every step of a lesson or a house, one jpg a step, the same way as fullshot.mjs:
// over the devtools websocket of a chrome that is already listening (docs/commands.md).
// usage: node story-shots.mjs <topic>/<lesson|house-a|house-b> [width]. MODE names light or dark, STORY_LANG the language (ru, en, ko, fr).
// the task panel carries data-slot="task", its count data-slot="task-count" and its next button data-task="next".
// a step opens its next only after a right answer: the walk by the next button waits for the engine's generator, whose seed gives the answers (K3).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = 9391;
const SITE = "http://localhost:1273";
const WIDTH = 1200;
const HEIGHT = 1400;
// the longest step orders its motion over about 5.5 s from its entry; the shot is taken once every step has finished
const SETTLE = 6500;
const PATIENCE = 5000;
const POLL = 250;
const ANSWER = 20000;
const OPEN = 10000;
const QUALITY = 80;
const OUT = fileURLToPath(new URL("../../shots/story/", import.meta.url));
const STORY = '[data-slot="task"]';
// the app keeps the language in its one record, with the settings and the progress (src/lib/store.ts)
const STORE_KEY = "kids_state";
const STORE_VERSION = 1;

const [route, wide] = process.argv.slice(2);
const width = wide === undefined ? WIDTH : Number(wide);
const mode = process.env.MODE || "light";
const language = /^[a-z]{2}$/.test(process.env.STORY_LANG ?? "") ? process.env.STORY_LANG : "";
if (!route || !/^[\w-]+\/(lesson|house-a|house-b)$/.test(route) || !(width > 0)) {
  console.error("usage: node story-shots.mjs <topic>/<lesson|house-a|house-b> [width]");
  process.exit(2);
}
const [topic, name] = route.split("/");
// the address of the page: a topic has one lesson and two houses
const address = name === "lesson" ? `/topics/${topic}/lesson` : `/topics/${topic}/house/${name.slice(-1)}`;
const base = `http://127.0.0.1:${PORT}`;
const pause = ms => new Promise(r => setTimeout(r, ms));

async function targets() {
  for (let i = 0; i < 60; i++) {
    try { return await (await fetch(`${base}/json/list`)).json(); }
    catch { await pause(POLL); }
  }
  throw new Error("no devtools");
}

// a tab of its own: the tab already open may be frozen by an earlier run or in use by another one
await targets();
let page;
try {
  page = await (await fetch(`${base}/json/new?about:blank`, { method: "PUT", signal: AbortSignal.timeout(OPEN) })).json();
} catch (e) {
  console.error(`RED gave up on start: no new tab in ${OPEN} ms (${e.name})`);
  process.exit(1);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => {
  const timer = setTimeout(() => { console.error(`RED gave up on start: websocket did not open in ${OPEN} ms`); process.exit(1); }, OPEN);
  ws.addEventListener("open", () => { clearTimeout(timer); r(); }, { once: true });
});
let id = 0;
const waiting = new Map();
// every command has a time limit; a page that does not answer is a red line naming the step
let doing = "start";
// the errors of the console on any step: a thrown exception, a console.error call and a log entry of level error, each with the step it came in
const errors = [];
const oneLine = s => String(s).replace(/\s+/g, " ").trim().slice(0, 200);
const argText = a => a.value ?? a.description ?? a.type;
const note = text => { if (!errors.some(e => e.step === doing && e.text === text)) errors.push({ step: doing, text }); };
ws.addEventListener("message", e => {
  const m = JSON.parse(e.data);
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") note(oneLine(m.params.args.map(argText).join(" ")));
  if (m.method === "Runtime.exceptionThrown") note(oneLine(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
  if (m.method === "Log.entryAdded" && m.params.entry.level === "error") note(oneLine(m.params.entry.text));
});
const give_up = (what, ms) => {
  console.error(`RED gave up on ${doing}: ${what} did not answer in ${ms} ms`);
  close_tab().then(() => process.exit(1));
};
const send = (method, params = {}, limit = ANSWER) =>
  new Promise(res => {
    const n = ++id;
    const timer = setTimeout(() => give_up(method, limit), limit);
    waiting.set(n, m => { clearTimeout(timer); res(m); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
const evaluate = async expr => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
  return r.result?.result?.value;
};
// the tab made here is closed on every way out
const close_tab = () => fetch(`${base}/json/close/${page.id}`, { signal: AbortSignal.timeout(OPEN) }).catch(() => {});
const leave = async code => { ws.close(); await close_tab(); process.exit(code); };

doing = "setup";
await send("Page.enable");
await send("Runtime.enable");
await send("Log.enable");
await send("Emulation.setDeviceMetricsOverride", { width, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
// STORY_LANG names the language the page opens in; left out, the page opens in the language the browser remembers
if (language) {
  const source = `(() => {
    let record = {};
    try { record = JSON.parse(localStorage.getItem(${JSON.stringify(STORE_KEY)}) || "{}") || {}; } catch (e) { record = {}; }
    if (record.version !== ${STORE_VERSION}) record = { version: ${STORE_VERSION}, settings: { lang: null, reducedMotion: null }, progress: {} };
    record.settings = { ...record.settings, lang: ${JSON.stringify(language)} };
    localStorage.setItem(${JSON.stringify(STORE_KEY)}, JSON.stringify(record));
  })();`;
  await send("Page.addScriptToEvaluateOnNewDocument", { source });
}
doing = "opening the page";
await send("Page.navigate", { url: `${SITE}${address}` });

doing = "waiting for the task panel";
let found = false;
for (let waited = 0; waited <= PATIENCE && !found; waited += POLL) {
  await pause(POLL);
  found = await evaluate(`!!document.querySelector(${JSON.stringify(STORY)})`);
}
if (!found) {
  console.error("RED gave up on waiting for the task panel: none on this page");
  await leave(1);
}
console.error(`w${width}: task panel found`);
await evaluate(`document.documentElement.dataset.mode = ${JSON.stringify(mode)}; "ok"`);

// the count is read as numbers only, so it holds in every language: the smaller is the step
const READ = `(() => {
  const story = document.querySelector(${JSON.stringify(STORY)});
  story.scrollIntoView({ block: "center" });
  const box = story.getBoundingClientRect();
  const count = (story.querySelector('[data-slot="task-count"]').textContent.match(/\\d+/g) || []).map(Number);
  return JSON.stringify({
    id: story.dataset.step || "step",
    at: Math.min(...count),
    of: Math.max(...count),
    x: box.left + window.scrollX,
    y: box.top + window.scrollY,
    width: box.width,
    height: box.height,
  });
})()`;
// the next control by its own attribute, never by its place among the buttons
const NEXT = `(() => { const b = document.querySelector(${JSON.stringify(STORY + ' [data-task="next"]')}); if (!b) return "none"; b.click(); return "ok"; })()`;

const dir = path.join(OUT, `${topic}-${name}`, mode === "dark" ? `w${width}-dark` : `w${width}`);
fs.mkdirSync(dir, { recursive: true });
let shots = 0;
let steps = 0;
for (;;) {
  doing = `step ${shots + 1} (reading)`;
  await evaluate(READ);
  await pause(SETTLE);
  const now = JSON.parse(await evaluate(READ));
  doing = `step ${now.at} ${now.id} (shot)`;
  steps = now.of;
  if (now.at !== shots + 1) {
    console.error(`RED gave up on step ${shots + 1}: the task panel shows step ${now.at} of ${now.of}, so step ${shots + 1} did not open`);
    break;
  }
  const r = await send("Page.captureScreenshot", {
    format: "jpeg",
    quality: QUALITY,
    captureBeyondViewport: false,
    clip: { x: now.x, y: now.y, width: now.width, height: now.height, scale: 1 },
  });
  shots += 1;
  const file = `${String(shots).padStart(2, "0")}-${now.id}.jpg`;
  fs.writeFileSync(path.join(dir, file), Buffer.from(r.result.data, "base64"));
  // the names written now are printed, so a sheet is made of these and not of a picture left by a step since renamed
  console.log(`shot ${file}`);
  console.error(`w${width}: step ${shots} of ${steps} ${now.id}`);
  if (now.at >= now.of) break;
  doing = `step ${now.at} ${now.id} (next button)`;
  if ((await evaluate(NEXT)) !== "ok") {
    console.error(`RED gave up on step ${now.at + 1}: no next control on step ${now.at} ${now.id}`);
    break;
  }
}

// every error of the console is a line `console <step>: <text>` that the checker turns into a red line
for (const e of errors) console.log(`console ${e.step}: ${e.text}`);
console.log(`${shots} shots -> ${dir}`);
if (shots !== steps) {
  console.error(`${shots} shots for ${steps} steps`);
  await leave(1);
}
await leave(0);
