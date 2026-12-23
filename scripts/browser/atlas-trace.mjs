// what the long tasks of the opening of the atlas are made of: in the walk the atlas is opened by M under a trace of the browser, and for each task of the main thread over 30 ms its parts
// (script, parsing of markup, style, layout, paint, …) are summed by name and printed. ONLY=day-1280 (or night-844, …) for one look and size.
//   CDP_PORT=9400 node scripts/browser/atlas-trace.mjs
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9400;
process.env.CDP_PORT = String(PORT);
const { openTab, pause } = await import("./castle-cdp.mjs");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const limit = setTimeout(() => {
  console.error("RED atlas-trace gave up after 300 s");
  process.exit(1);
}, 300000);

const STATE = `document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none"`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 100) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(100);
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

try {
  for (const [night, w, h, mobile] of [
    [false, 1280, 800, false],
    [true, 844, 390, true],
  ].filter(([night, w]) => !process.env.ONLY || process.env.ONLY === `${night ? "night" : "day"}-${w}`)) {
    const tab = await openTab(w, h, { mobile });
    await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
    await tab.evaluate(SEED);
    await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
    await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
    for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
      await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
      await until(tab, `(${STATE}).startsWith("walk")`, 30000);
    }
    await until(tab, `window.__walk`, 30000);
    await pause(3000);
    const events = [];
    let done;
    const finished = new Promise((r) => (done = r));
    tab.hook.onEvent = (m) => {
      if (m.method === "Tracing.dataCollected") events.push(...m.params.value);
      if (m.method === "Tracing.tracingComplete") done();
    };
    await tab.send("Tracing.start", { categories: "devtools.timeline,disabled-by-default-devtools.timeline,v8.execute,blink", transferMode: "ReportEvents" });
    await pause(300);
    await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "m", code: "KeyM", windowsVirtualKeyCode: 77 });
    await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "m", code: "KeyM", windowsVirtualKeyCode: 77 });
    await pause(2500);
    await tab.send("Tracing.end");
    await finished;
    // the main thread of the page: the one with the most RunTask time
    const tasks = events.filter((e) => e.name === "RunTask" && e.ph === "X");
    const byThread = new Map();
    for (const t of tasks) byThread.set(`${t.pid}:${t.tid}`, (byThread.get(`${t.pid}:${t.tid}`) ?? 0) + t.dur);
    const [main] = [...byThread.entries()].sort((a, b) => b[1] - a[1])[0];
    const mine = events.filter((e) => `${e.pid}:${e.tid}` === main && e.ph === "X");
    const long = tasks.filter((t) => `${t.pid}:${t.tid}` === main && t.dur > 30000).sort((a, b) => a.ts - b.ts);
    console.log(`${night ? "night" : "day"}-${w}: ${long.length} tasks over 30 ms`);
    for (const t of long) {
      const inner = mine.filter((e) => e !== t && e.ts >= t.ts && e.ts + e.dur <= t.ts + t.dur && e.name !== "RunTask");
      // the parts directly under the task: those no other part holds
      const top = inner.filter((e) => !inner.some((o) => o !== e && o.ts <= e.ts && o.ts + o.dur >= e.ts + e.dur && o.dur > e.dur));
      const sum = new Map();
      for (const e of top) sum.set(e.name, (sum.get(e.name) ?? 0) + e.dur);
      const parts = [...sum.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, d]) => `${n} ${Math.round(d / 1000)}`);
      // what the script did inside: its parts by name too
      const js = inner.filter((e) => ["ParseHTML", "UpdateLayoutTree", "Layout", "Paint", "PrePaint", "HitTest", "Document::updateStyleAndLayout", "ScheduleStyleRecalculation"].includes(e.name));
      const jsSum = new Map();
      for (const e of js) jsSum.set(e.name, (jsSum.get(e.name) ?? 0) + e.dur);
      console.log(`  ${Math.round(t.dur / 1000)} ms: ${parts.join(", ")} | inside: ${[...jsSum.entries()].map(([n, d]) => `${n} ${Math.round(d / 1000)}`).join(", ")}`);
    }
    await tab.close();
  }
} finally {
  clearTimeout(limit);
  await own?.stop();
}
process.exit(0);
