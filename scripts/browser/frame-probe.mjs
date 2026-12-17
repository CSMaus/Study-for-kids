// measures how smoothly a lesson or a house plays: opens the page in a tab of its own, walks every step with the next control and records,
// for the first seconds of each step, the animation frames counted, the mean and the worst interval between them and the intervals over 50 ms;
// also the time from navigation to the first drawn frame and every error or warning the page prints.
// over the devtools websocket of a chrome that is already listening (docs/commands.md). usage: node frame-probe.mjs <topic>/<lesson|house-a|house-b> [width]
// the task panel carries data-slot="task", its count data-slot="task-count" and its next button data-task="next"
import process from "node:process";

const PORT = 9391;
const SITE = "http://localhost:1273";
const WIDTH = 1200;
const HEIGHT = 1400;
const WATCH = 4000;
const SLOW = 50;
const SKIP = 500;
const PATIENCE = 8000;
const POLL = 100;
const ANSWER = 20000;
const OPEN = 10000;
const STORY = '[data-slot="task"]';

const [route, wide] = process.argv.slice(2);
const width = wide === undefined ? WIDTH : Number(wide);
if (!route || !/^[\w-]+\/(lesson|house-a|house-b)$/.test(route) || !(width > 0)) {
  console.error("usage: node frame-probe.mjs <topic>/<lesson|house-a|house-b> [width]");
  process.exit(2);
}
const [topic, name] = route.split("/");
// the address of the page: a topic has one lesson and two houses
const address = name === "lesson" ? `/topics/${topic}/lesson` : `/topics/${topic}/house/${name.slice(-1)}`;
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
await send("Emulation.setDeviceMetricsOverride", { width, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
await send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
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

const READ = `(() => { const s = document.querySelector(${JSON.stringify(STORY)}); const n = (s.querySelector('[data-slot="task-count"]').textContent.match(/\\d+/g) || []).map(Number); return JSON.stringify({ id: s.dataset.step, at: Math.min(...n), of: Math.max(...n) }); })()`;
const NEXT = `(() => { const b = document.querySelector(${JSON.stringify(STORY + ' [data-task="next"]')}); if (!b) return "none"; window.__probe.mark = performance.now(); b.click(); return "ok"; })()`;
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
for (;;) {
  await evaluate(`window.__probe.mark = window.__probe.mark ?? performance.now()`);
  await pause(WATCH);
  const now = JSON.parse(await evaluate(READ));
  const r = JSON.parse(await evaluate(REPORT));
  rows.push({ step: now.at, id: now.id, ...r });
  console.log(`w${width} step ${String(now.at).padStart(2)} ${now.id.padEnd(10)} frames ${String(r.frames).padStart(3)} mean ${String(r.mean).padStart(5)} ms worst ${String(r.worst).padStart(4)} ms over ${SLOW} ms: ${r.slow}`);
  if (now.at >= now.of) break;
  if ((await evaluate(NEXT)) !== "ok") break;
}
const bad = rows.filter(r => r.mean > 20 || r.slow > 0);
console.log(`w${width}: ${rows.length} steps, ${bad.length} over the target (mean 20 ms, no interval over ${SLOW} ms)`);
for (const line of [...new Set(printed)]) console.log(`console ${line}`);
console.log(`w${width}: console lines ${printed.length}`);
await leave(0);
