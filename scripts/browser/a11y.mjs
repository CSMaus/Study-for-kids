// runs axe-core on one page in the headless chrome and prints the violations, one line per
// failing element: rule, impact, a short selector, and the summary.
// usage: MODE=light node a11y.mjs <url> [axe.min.js path]
// with STEPS=1 and the address of a lesson or a house (/topics/<topic>/lesson, /topics/<topic>/house/<a|b>) the page is scanned
// at every state of its walk: each step before the answer, with the hint open and after the right answer (answered by the
// engine of the page, or by trying 0 to 60: walk.mjs), and the page of the end. the first line then counts all violations.
import { refuseWindowed } from "./browser.mjs";
import { PORT, READ_STEP, answersOf, press, solve, startScript } from "./walk.mjs";

// only a browser with no window is spoken to (scripts/browser/browser.mjs)
await refuseWindowed(PORT);
const base = `http://127.0.0.1:${PORT}`;
const mode = process.env.MODE || "light";
const walking = process.env.STEPS === "1";
const axePath = process.argv[3] || "node_modules/axe-core/axe.min.js";
async function targets() {
  for (let i = 0; i < 60; i++) {
    try { return await (await fetch(`${base}/json/list`)).json(); }
    catch { await new Promise(r => setTimeout(r, 250)); }
  }
  throw new Error("no devtools");
}
// a tab of its own, closed on every way out: the tab already open may be frozen or in use by another run
await targets();
let page;
try {
  page = await (await fetch(`${base}/json/new?about:blank`, { method: "PUT", signal: AbortSignal.timeout(10000) })).json();
} catch (e) {
  console.error(`RED gave up on start: no new tab in 10000 ms (${e.name})`);
  process.exit(1);
}
const close_tab = () => fetch(`${base}/json/close/${page.id}`, { signal: AbortSignal.timeout(10000) }).catch(() => {});
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => {
  const timer = setTimeout(() => { console.error("RED gave up on the websocket: not open in 10000 ms"); process.exit(1); }, 10000);
  ws.addEventListener("open", () => { clearTimeout(timer); r(); }, { once: true });
});
let id = 0;
const waiting = new Map();
ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); } });
const ANSWER = 30000;
const send = (method, params = {}) => new Promise(res => {
  const n = ++id;
  const timer = setTimeout(() => { console.error(`RED gave up on ${method}: no answer in ${ANSWER} ms`); close_tab().then(() => process.exit(1)); }, ANSWER);
  waiting.set(n, m => { clearTimeout(timer); res(m); });
  ws.send(JSON.stringify({ id: n, method, params }));
});
const evaluate = async expr => {
  const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 600));
  return r.result?.result?.value;
};
const pause = ms => new Promise(r => setTimeout(r, ms));
const fs = await import("node:fs");
const url = process.argv[2];
await send("Page.enable");
await send("Runtime.enable");
// a walk begins at the first step: runs left open are dropped
if (walking) await send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("") });
await send("Page.navigate", { url });
await pause(3000);
await evaluate(`document.documentElement.dataset.mode = ${JSON.stringify(mode)}; "ok"`);
await pause(1500);
await evaluate(fs.readFileSync(axePath, "utf8") + "; 'axe loaded'");

/** the violations of the page as it is now: a list of { id, impact, help, count, nodes } */
const scan = async () =>
  JSON.parse(await evaluate(`axe.run(document, { resultTypes: ["violations"] }).then(r => JSON.stringify(r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 6).map(n => ({ target: n.target[0], summary: n.failureSummary.replace(/\\s+/g, " ").slice(0, 220) })), count: v.nodes.length }))))`));

const lines = [];
const report = (found, where) => {
  for (const x of found) {
    lines.push(`- ${x.id} [${x.impact}] ${x.help} (${x.count})${where ? `  at ${where}` : ""}`);
    for (const n of x.nodes) lines.push(`    ${n.target}  ::  ${n.summary}`);
  }
};

let total = 0;
const panel = walking ? JSON.parse((await evaluate(READ_STEP)) ?? "null") : null;
if (!panel) {
  const found = await scan();
  total = found.length;
  report(found, "");
} else {
  // every state of the walk: before the answer, with the hint, after the right answer; then the end
  const answers = await answersOf(evaluate, process.env.ROUTE ?? new URL(url).pathname.replace(/^\/topics\//, "").replace(/\/house\/(a|b)$/, "/house-$1"));
  const states = [];
  const here = async where => {
    await pause(600);
    const found = await scan();
    total += found.length;
    states.push(`${where}: ${found.length}`);
    report(found, where);
  };
  for (;;) {
    const now = JSON.parse(await evaluate(READ_STEP));
    if (!now) break;
    if (now.done) { await here("end"); break; }
    await here(`step ${now.at} before`);
    if ((await evaluate(press("hint"))) === "ok") await here(`step ${now.at} hint`);
    if (!(await solve({ evaluate, pause }, answers, now.at))) { lines.push(`RED step ${now.at}: no right answer was found`); break; }
    await here(`step ${now.at} after`);
    if ((await evaluate(press("next"))) !== "ok") break;
    await pause(300);
  }
  lines.push(`states: ${states.join("; ")}`);
}
console.log(`${url}  ${mode}  violations: ${total}`);
for (const line of lines) console.log(line);
ws.close();
await close_tab();
process.exit(0);
