// measures how smoothly a lesson or a house plays: opens the page in a tab of its own, walks every step (answering it right, then the next control) and records,
// for the first seconds of each step, the animation frames counted, the mean and the worst interval between them and the intervals over 50 ms;
// also the time from navigation to the first drawn frame and every error or warning the page prints.
// over the devtools websocket of a chrome that is already listening (docs/commands.md). usage: node frame-probe.mjs <topic>/<lesson|house-a|house-b> [width]
// the page is /topics/<topic>/lesson or /topics/<topic>/house/<a|b>; what is shared with the other walking scripts is in walk.mjs
import process from "node:process";
import { refuseWindowed } from "./browser.mjs";
import { PORT, ROUTE, SITE, STORY, READ_STEP, answersOf, pageOf, press, solve, startScript } from "./walk.mjs";

// only a browser with no window is spoken to (scripts/browser/browser.mjs)
await refuseWindowed(PORT);

const WIDTH = 1200;
// a wide screen and a phone: the height of the screen at each, in px
const HEIGHTS = { wide: 800, narrow: 844 };
const NARROW = 600;
const WATCH = 4000;
const SLOW = 50;
const SKIP = 500;
const PATIENCE = 8000;
const POLL = 100;
const ANSWER = 20000;
const OPEN = 10000;

const [route, wide] = process.argv.slice(2);
const width = wide === undefined ? WIDTH : Number(wide);
if (!route || !ROUTE.test(route) || !(width > 0)) {
  console.error("usage: node frame-probe.mjs <topic>/<lesson|house-a|house-b> [width]");
  process.exit(2);
}
const { address } = pageOf(route);
const height = Number(process.env.HEIGHT) || (width <= NARROW ? HEIGHTS.narrow : HEIGHTS.wide);
const base = `http://127.0.0.1:${PORT}`;
const pause = ms => new Promise(r => setTimeout(r, ms));

const page = await (await fetch(`${base}/json/new?about:blank`, { method: "PUT", signal: AbortSignal.timeout(OPEN) })).json();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener("open", r, { once: true }));
let id = 0;
const waiting = new Map();
const printed = [];
ws.addEventListener("message", e => {
  const m = JSON.parse(e.data);
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); return; }
  if (m.method === "Runtime.consoleAPICalled" && ["error", "warning", "assert"].includes(m.params.type)) {
    printed.push(`${m.params.type}: ${m.params.args.map(a => a.value ?? a.description ?? "").join(" ").slice(0, 160)}`);
  }
  if (m.method === "Runtime.exceptionThrown") printed.push(`exception: ${(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 160)}`);
});
const send = (method, params = {}) =>
  new Promise(res => {
    const n = ++id;
    const timer = setTimeout(() => { console.error(`RED ${method} did not answer in ${ANSWER} ms`); process.exit(1); }, ANSWER);
    waiting.set(n, m => { clearTimeout(timer); res(m); });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
const evaluate = async expr => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
  return r.result?.result?.value;
};
const leave = async code => {
  ws.close();
  await fetch(`${base}/json/close/${page.id}`).catch(() => {});
  process.exit(code);
};

// the page keeps the times of its animation frames from the start; the first frame with a canvas in the story is the first drawn frame
const HOOK = `(() => {
  const p = (window.__probe = { frames: [], first: null });
  const tick = t => {
    p.frames.push(t);
    if (p.first === null && document.querySelector('canvas')) p.first = t;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})()`;

await send("Page.enable");
await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
// the hook first, then the script that begins the page at its first step (runs left open are dropped)
await send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
await send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("") });
await send("Page.navigate", { url: `${SITE}${address}` });

let found = false;
for (let waited = 0; waited <= PATIENCE && !found; waited += POLL) {
  await pause(POLL);
  found = await evaluate(`!!document.querySelector(${JSON.stringify(STORY)})`);
}
if (!found) {
  console.error("RED no task panel on this page");
  await leave(1);
}
console.log(`w${width}: first drawn frame ${Math.round(await evaluate("window.__probe.first"))} ms after navigation`);

const answers = await answersOf(evaluate, route);
// the frames of a step are those after the moment it opened: the first step from the start of the page, the others from the press of "next"
const MARK = `window.__probe.mark = performance.now(); "ok"`;
const REPORT = `(() => {
  const p = window.__probe;
  const from = (p.mark ?? p.frames[0]) + ${SKIP};
  const to = (p.mark ?? p.frames[0]) + ${WATCH};
  const f = p.frames.filter(t => t >= from && t <= to);
  const gaps = f.slice(1).map((t, i) => t - f[i]);
  const mean = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;
  return JSON.stringify({ frames: p.frames.filter(t => t >= from - ${SKIP} && t <= to).length, mean: Math.round(mean * 10) / 10, worst: Math.round(Math.max(0, ...gaps)), slow: gaps.filter(g => g > ${SLOW}).length });
})()`;

const rows = [];
await evaluate(`window.__probe.mark = window.__probe.mark ?? performance.now(); "ok"`);
for (;;) {
  await pause(WATCH);
  const now = JSON.parse(await evaluate(READ_STEP));
  if (!now || now.done) break;
  const r = JSON.parse(await evaluate(REPORT));
  rows.push({ step: now.at, ...r });
  console.log(`w${width} step ${String(now.at).padStart(2)} frames ${String(r.frames).padStart(3)} mean ${String(r.mean).padStart(5)} ms worst ${String(r.worst).padStart(4)} ms over ${SLOW} ms: ${r.slow}`);
  if (!(await solve({ evaluate, pause }, answers, now.at))) { console.error(`RED step ${now.at}: no right answer was found`); break; }
  await evaluate(MARK);
  if ((await evaluate(press("next"))) !== "ok") break;
}
// the page of the end of the lesson or of the house is measured too: it puts a new picture in the world
await pause(WATCH);
if (rows.length) {
  const end = JSON.parse(await evaluate(REPORT));
  rows.push({ step: "end", ...end });
  console.log(`w${width} end     frames ${String(end.frames).padStart(3)} mean ${String(end.mean).padStart(5)} ms worst ${String(end.worst).padStart(4)} ms over ${SLOW} ms: ${end.slow}`);
}
const bad = rows.filter(r => r.mean > 20 || r.slow > 0);
console.log(`w${width}: ${rows.length} measured, ${bad.length} over the target (mean 20 ms, no interval over ${SLOW} ms)`);
for (const line of [...new Set(printed)]) console.log(`console ${line}`);
console.log(`w${width}: console lines ${printed.length}`);
await leave(0);
