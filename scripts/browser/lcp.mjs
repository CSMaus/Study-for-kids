// the Largest Contentful Paint of a page, measured as Chrome measures it, and the element that gave it.
//   node scripts/browser/lcp.mjs <site> [path] [runs] [slow]
//     site   e.g. http://localhost:1273 (the server of development) or http://localhost:4173 (vite preview of a build)
//     path   the page, "/" by default
//     runs   how many cold loads (each in a new tab, with the cache off), 3 by default
//     slow   "slow" adds a phone-like brake: the processor 4 times slower and a 4G-like network (150 ms, 1.6 Mbit/s down)
// it starts its own headless shell by the rules of browser.mjs on a port of its own (9395), with a profile of its own in shots/crawl/profile-lcp
// (not the folder of browser.mjs, so the profiles of browsers of other scripts are never swept away), and stops it at the end.
import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { BROWSER_KEYS, headlessShellPath } from "./browser.mjs";

const PORT = 9395;
const SITE = process.argv[2] ?? "http://localhost:1273";
const PATH = process.argv[3] ?? "/";
const RUNS = Number(process.argv[4]) || 3;
const SLOW = process.argv[5] === "slow";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const limit = setTimeout(() => { console.error("RED lcp gave up after 300 s"); process.exit(1); }, 300000);
limit.unref?.();

const HOOK = `(() => {
  const p = (window.__lcp = { entries: [], marks: {} });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      const el = e.element;
      p.entries.push({ t: Math.round(e.startTime), render: Math.round(e.renderTime), load: Math.round(e.loadTime), size: e.size,
        tag: el ? el.tagName.toLowerCase() : e.id || "(gone)", text: el ? (el.textContent || "").trim().slice(0, 50) : "", url: e.url ? e.url.slice(-60) : "",
        cls: el ? (el.getAttribute("data-slot") || el.className || "").toString().slice(0, 60) : "" });
    }
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((list) => { for (const e of list.getEntries()) p.marks[e.name] = Math.round(e.startTime); }).observe({ type: "paint", buffered: true });
  // the h2 frame by frame: whenever its text, box, size of letters, font or the opacity of it or a parent changes, the time and what it became
  p.h2 = []; let seen = "";
  const look = (t) => {
    const h = document.querySelector("h2");
    if (h) {
      const r = h.getBoundingClientRect(), s = getComputedStyle(h);
      let o = 1; for (let el = h; el; el = el.parentElement) o *= Number(getComputedStyle(el).opacity);
      const now = [h.textContent.trim().slice(0, 30), Math.round(r.width) + "x" + Math.round(r.height), s.fontSize, s.fontFamily.slice(0, 20), "o" + o.toFixed(2), document.documentElement.lang, document.documentElement.dataset.theme || ""].join(" | ");
      if (now !== seen) { seen = now; p.h2.push(Math.round(t) + " " + now); }
    }
    if (t < 20000) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})()`;

const profile = join(new URL("../../", import.meta.url).pathname, "shots/crawl/profile-lcp", `run-${Date.now()}-${process.pid}`);
mkdirSync(profile, { recursive: true });
const child = spawn(headlessShellPath(), [`--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, ...BROWSER_KEYS], { stdio: "ignore" });
const cleanup = () => { if (child.exitCode === null) child.kill("SIGKILL"); try { rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 120 }); } catch { /* next time */ } };
process.on("exit", cleanup);
const base = `http://127.0.0.1:${PORT}`;
for (let n = 0; n < 60; n++) { try { if ((await fetch(`${base}/json/version`)).ok) break; } catch { /* not yet */ } await pause(300); }

async function once() {
  const page = await (await fetch(`${base}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const waiting = new Map();
  const requests = new Map();
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); return; }
    if (m.method === "Network.requestWillBeSent") requests.set(m.params.requestId, { url: m.params.request.url, start: m.params.timestamp });
    if (m.method === "Network.loadingFinished" && requests.has(m.params.requestId)) Object.assign(requests.get(m.params.requestId), { end: m.params.timestamp, bytes: m.params.encodedDataLength });
  });
  const send = (method, params = {}) => new Promise((res) => { const n = ++id; waiting.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.result?.value;
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Network.setCacheDisabled", { cacheDisabled: true });
  await send("Emulation.setDeviceMetricsOverride", { width: 412, height: 915, deviceScaleFactor: 1, mobile: false });
  if (SLOW) {
    await send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  }
  await send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
  await send("Page.navigate", { url: `${SITE}${PATH}` });
  await pause(SLOW ? 15000 : 7000);
  const r = await evaluate(`JSON.stringify({ lcp: window.__lcp, nav: (() => { const n = performance.getEntriesByType("navigation")[0]; return { ttfb: Math.round(n.responseStart), dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) }; })(), res: performance.getEntriesByType("resource").length, fonts: [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family + " " + f.weight), h2: [...document.querySelectorAll("h2")].map((h) => ({ text: h.textContent.trim().slice(0, 40), slot: h.getAttribute("data-slot"), font: getComputedStyle(h).fontFamily.slice(0, 50), anim: getComputedStyle(h).animationName, opacity: getComputedStyle(h).opacity })) })`);
  const reqs = [...requests.values()].filter((q) => q.end);
  const t0 = Math.min(...reqs.map((q) => q.start));
  const tail = reqs.map((q) => ({ url: q.url.replace(SITE, "").slice(0, 90), ms: Math.round((q.end - t0) * 1000), kb: Math.round((q.bytes ?? 0) / 1024) })).sort((a, b) => b.ms - a.ms);
  ws.close();
  await fetch(`${base}/json/close/${page.id}`).catch(() => {});
  return { ...JSON.parse(r), requests: reqs.length, totalKb: tail.reduce((a, q) => a + q.kb, 0), latest: tail.slice(0, 8), fontReqs: tail.filter((q) => /woff|ttf|otf/.test(q.url)) };
}

try {
  for (let n = 0; n < RUNS; n++) {
    const r = await once();
    const last = r.lcp.entries.at(-1);
    console.log(`run ${n + 1} ${SITE}${PATH}${SLOW ? " [slow]" : ""}: LCP ${last?.t} ms <${last?.tag}> "${last?.text}" ${last?.url} | FCP ${r.lcp.marks["first-contentful-paint"]} | ttfb ${r.nav.ttfb} dcl ${r.nav.dcl} load ${r.nav.load} | requests ${r.requests}, ${r.totalKb} KB`);
    console.log(`   lcp entries: ${JSON.stringify(r.lcp.entries)}`);
    console.log(`   h2 over time:\n     ${r.lcp.h2.join("\n     ")}`);
    if (n === 0) {
      console.log(`   h2: ${JSON.stringify(r.h2)}`);
      console.log(`   fonts loaded: ${JSON.stringify(r.fonts)}`);
      console.log(`   font requests: ${JSON.stringify(r.fontReqs)}`);
      console.log(`   latest requests: ${JSON.stringify(r.latest)}`);
    }
  }
} catch (err) {
  console.error(`RED ${String(err?.stack ?? err)}`);
}
cleanup();
process.exit(0);
