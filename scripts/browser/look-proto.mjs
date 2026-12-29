// the page of prototypes of the new look (.local/look/show.html through the dev server):
// by day the whole page in parts, the meadow, and every scene of the list close up; by night the meadow and the scenes that have lights.
//   CDP_PORT=9441 node scripts/browser/look-proto.mjs [out dir]
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT || 9441);
const URL_OF = "http://localhost:1273/@fs/Users/kseni/Documents/GitHub/Study-for-kids/.local/look/show.html";
const [outDir = "shots/look"] = process.argv.slice(2);
/** the scenes shot close up (the `data-id` of a card), by day and by night */
const CLOSE = {
  day: ["blocks", "tree", "blossom", "tall", "bushes", "rocks", "water", "hero", "cats", "bunnies", "folk", "street", "house", "fence", "fountain", "sign", "build", "castle", "burrow-0", "burrow-1", "far-0", "far-1", "far-2", "dragon", "dragon-1", "dragon-2"],
  night: ["street", "house", "build", "castle", "far-2"],
};
/** `IDS=tree,house`: only these scenes close up, by day and by night, without the parts of the page (a quick look while working) */
const QUICK = process.env.IDS ? process.env.IDS.split(",") : null;
if (QUICK) { CLOSE.day = QUICK; CLOSE.night = QUICK; }
const PART = 2400;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(outDir, { recursive: true });
const b = await launchBrowser({ port: PORT });
try {
  const page = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let n = 0;
  const wait = new Map();
  const errors = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  });
  const send = (method, params = {}) => new Promise((r) => { const id = ++n; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.result?.value;
  const size = (width, height, scale = 1) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
  const shot = async (name, clip) => {
    const s = await send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
    writeFileSync(`${outDir}/${name}.png`, Buffer.from(s.result.data, "base64"));
    console.log("shot", `${outDir}/${name}.png`);
  };
  await send("Page.enable");
  await send("Runtime.enable");
  for (const mode of ["day", "night"]) {
    await size(1280, 800);
    await send("Page.navigate", { url: `${URL_OF}?mode=${mode}&still=1` });
    await sleep(QUICK ? 500 : 5000);
    console.log(mode, "cards:", await js('document.querySelectorAll(".card").length'));
    if (mode === "day") {
      // the check of flicker: faces of boxes in one plane, counted by the page for every scene (kit.ts, `clashes`)
      if (QUICK) await sleep(4000);
      console.log("clashes:", await js('JSON.stringify(Object.fromEntries(Object.entries((window.__look || { clashes: {} }).clashes).map(([k, v]) => [k, v.count]).filter(([, n]) => n > 0)))'));
      // the price of the scenes (show.ts writes `window.__look.cost[id] = { calls, tris }`): the scenes of `IDS` or all of them, the heaviest first; then the three heaviest of the whole page
      const cost = JSON.parse((await js('JSON.stringify((window.__look || {}).cost || {})')) || "{}");
      const heavy = Object.entries(cost).filter(([, v]) => typeof v.tris === "number").sort((a, c) => c[1].tris - a[1].tris);
      console.log("cost:", JSON.stringify(Object.fromEntries(heavy.filter(([k]) => !QUICK || QUICK.includes(k)))));
      console.log("heaviest:", JSON.stringify(Object.fromEntries(heavy.slice(0, 3))));
      if (process.env.CLASH) console.log("first of", process.env.CLASH, await js(`JSON.stringify(((window.__look || { clashes: {} }).clashes[${JSON.stringify(process.env.CLASH)}] || {}).first)`));
    }
    if (!QUICK) {
      await js('document.querySelector(".card.wide .view").scrollIntoView({ block: "center" })');
      await sleep(1500);
      await shot(`meadow-${mode}`);
    }
    if (mode === "day" && !QUICK) {
      // the whole page, in parts one under another
      const full = await js("document.documentElement.scrollHeight");
      await size(1280, PART);
      for (let part = 0; part * PART < full; part++) {
        await js(`window.scrollTo(0, ${part * PART})`);
        await sleep(2500);
        await shot(`page-day-${part + 1}`);
      }
    }
    // every scene of the list close up: the page shows it alone, as large as the window (`?only=`)
    await size(1280, 800);
    for (const id of CLOSE[mode]) {
      await send("Page.navigate", { url: `${URL_OF}?mode=${mode}&still=1&only=${id}` });
      await sleep(3600);
      if ((await js('document.querySelectorAll(".card").length')) !== 1) { errors.push(`no card ${id}`); continue; }
      await shot(`${id}-${mode}`);
    }
  }
  if (process.env.COMPARE) {
    // the sheet "before and after": pairs from shots/look/before and shots/look, laid by .local/look/compare.html
    await size(1600, 900);
    await send("Page.navigate", { url: URL_OF.replace("show.html", "compare.html") });
    await sleep(3000);
    const tall = await js("document.documentElement.scrollHeight");
    await size(1600, tall);
    await sleep(1500);
    await shot("quality-compare");
  }
  console.log("errors:", errors.length ? errors.join(" | ") : "none");
} finally {
  await b.stop();
}
