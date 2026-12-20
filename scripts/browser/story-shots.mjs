// photographs a lesson or a house of a topic, step by step, the same way as fullshot.mjs:
// over the devtools websocket of a chrome that is already listening (docs/commands.md).
// usage: node story-shots.mjs <topic>/<lesson|house-a|house-b> [width]. MODE names light or dark, STORY_LANG the language (ru, en, ko, fr).
// the page is /topics/<topic>/lesson or /topics/<topic>/house/<a|b>. each step is photographed three times: before the answer (s01-before),
// with the hint open (s01-hint) and after the right answer (s01-after), then the page of the end (end). the step is answered right by
// the answer of the page's own engine (walk.mjs), or by trying 0 to 60 when the page does not carry its examples. the picture is the
// whole screen at the width given: the world and the panel as the child has them.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { refuseWindowed } from "./browser.mjs";
import { PORT, ROUTE, SITE, STORY, READ_STEP, answersOf, pageOf, press, solve, startScript } from "./walk.mjs";

// only a browser with no window is spoken to (scripts/browser/browser.mjs)
await refuseWindowed(PORT);

const WIDTH = 1200;
// a wide screen and a phone: the height of the screen at each, in px
const HEIGHTS = { wide: 800, narrow: 844 };
const NARROW = 600;
// the camera of a new step moves over about 5.5 s from its entry; the first picture of a step is taken once it has settled. the hint and
// the answer change the picture and the panel and not the camera, so they wait less
const SETTLE = 6500;
const SETTLE_AFTER = 2500;
const PATIENCE = 5000;
const POLL = 250;
const ANSWER = 20000;
const OPEN = 10000;
const QUALITY = 80;
const OUT = fileURLToPath(new URL("../../shots/story/", import.meta.url));

const [route, wide] = process.argv.slice(2);
const width = wide === undefined ? WIDTH : Number(wide);
const mode = process.env.MODE || "light";
const language = /^[a-z]{2}$/.test(process.env.STORY_LANG ?? "") ? process.env.STORY_LANG : "";
if (!route || !ROUTE.test(route) || !(width > 0)) {
  console.error("usage: node story-shots.mjs <topic>/<lesson|house-a|house-b> [width]");
  process.exit(2);
}
const { topic, name, address } = pageOf(route);
const height = Number(process.env.HEIGHT) || (width <= NARROW ? HEIGHTS.narrow : HEIGHTS.wide);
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
await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
// the page begins at its first step: runs left open are dropped, and STORY_LANG names the language the page opens in (left out, the one the browser remembers)
await send("Page.addScriptToEvaluateOnNewDocument", { source: startScript(language) });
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

const state = async () => JSON.parse(await evaluate(READ_STEP));
const answers = await answersOf(evaluate, route);
console.error(`w${width}: ${answers ? `${answers.length} answers from the engine of the page` : "the page does not carry its examples: the answers are tried, 0 to 60"}`);

const dir = path.join(OUT, `${topic}-${name}`, mode === "dark" ? `w${width}-dark` : `w${width}`);
fs.mkdirSync(dir, { recursive: true });
let shots = 0;
/** the whole screen as it is, written as `<file>.jpg` and told on stdout, so that a sheet is made of these and not of a picture left by an earlier run */
async function shoot(file) {
  const r = await send("Page.captureScreenshot", { format: "jpeg", quality: QUALITY, captureBeyondViewport: false });
  shots += 1;
  fs.writeFileSync(path.join(dir, `${file}.jpg`), Buffer.from(r.result.data, "base64"));
  console.log(`shot ${file}.jpg`);
}

const two = n => String(n).padStart(2, "0");
let steps = 0;
let failed = false;
for (let expect = 1; !failed; expect++) {
  doing = `step ${expect} (reading)`;
  await pause(SETTLE);
  const now = await state();
  if (!now) { console.error(`RED gave up on step ${expect}: the task panel is gone`); failed = true; break; }
  if (now.done) {
    // the page of the end of the lesson or of the house
    doing = "the end";
    await shoot("end");
    break;
  }
  steps = now.of;
  if (now.at !== expect) {
    console.error(`RED gave up on step ${expect}: the task panel shows step ${now.at} of ${now.of}, so step ${expect} did not open`);
    failed = true;
    break;
  }
  const label = `s${two(now.at)}`;
  doing = `step ${now.at} (before the answer)`;
  await shoot(`${label}-before`);
  console.error(`w${width}: step ${now.at} of ${now.of}`);

  doing = `step ${now.at} (the hint)`;
  if ((await evaluate(press("hint"))) !== "ok") { console.error(`RED gave up on step ${now.at}: no hint control`); failed = true; break; }
  await pause(SETTLE_AFTER);
  await shoot(`${label}-hint`);

  doing = `step ${now.at} (the answer)`;
  if (!(await solve({ evaluate, pause }, answers, now.at))) { console.error(`RED gave up on step ${now.at}: no right answer was found`); failed = true; break; }
  await pause(SETTLE_AFTER);
  await shoot(`${label}-after`);

  doing = `step ${now.at} (next button)`;
  if ((await evaluate(press("next"))) !== "ok") { console.error(`RED gave up on step ${now.at + 1}: no next control on step ${now.at}`); failed = true; break; }
}

// every error of the console is a line `console <step>: <text>` that the checker turns into a red line
for (const e of errors) console.log(`console ${e.step}: ${e.text}`);
console.log(`${shots} shots -> ${dir}`);
// three pictures to a step and the page of the end
if (failed || shots !== steps * 3 + 1) {
  console.error(`${shots} shots for ${steps} steps (${steps * 3 + 1} expected)`);
  await leave(1);
}
await leave(0);
