// how well the numbers of a shot are read: for every number that numbers-shots.mjs wrote down (<shot>.json beside <shot>.png), its height in px and the contrast
// of its figure against what is round it (the lightest quarter of the pixels of its box against the darkest quarter, as WCAG counts contrast: (L1 + 0.05) / (L2 + 0.05)).
//   CDP_PORT=9441 node scripts/browser/numbers-contrast.mjs <shot.png> [<shot.png> ...]
import { readFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT || 9441);
const shots = process.argv.slice(2);
if (shots.length === 0) {
  console.error("usage: numbers-contrast.mjs <shot.png> [<shot.png> ...]");
  process.exit(2);
}
const b = await launchBrowser({ port: PORT });
try {
  const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let n = 0;
  const wait = new Map();
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) {
      wait.get(m.id)(m);
      wait.delete(m.id);
    }
  });
  const send = (method, params = {}) => new Promise((r) => { const id = ++n; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  for (const shot of shots) {
    const data = readFileSync(shot).toString("base64");
    const list = JSON.parse(readFileSync(shot.replace(/\.png$/, ".json"), "utf8")).list;
    const expression = `(async () => {
      const img = new Image();
      img.src = "data:image/png;base64,${data}";
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      return JSON.stringify(${JSON.stringify(list)}.map((s) => {
        const w = Math.max(4, Math.round(s.high * 0.7)), h = Math.max(4, Math.round(s.high));
        const d = g.getImageData(Math.round(s.x - w / 2), Math.round(s.y - h / 2), w, h).data;
        const ls = [];
        for (let i = 0; i < d.length; i += 4) ls.push(0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]));
        ls.sort((a, b) => a - b);
        const q = Math.max(1, Math.floor(ls.length / 4));
        const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
        const dark = mean(ls.slice(0, q)), light = mean(ls.slice(-q));
        return { n: s.n, x: s.x, high: s.high, contrast: Math.round(((light + 0.05) / (dark + 0.05)) * 10) / 10 };
      }));
    })()`;
    const got = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    console.log(shot);
    for (const s of JSON.parse(got.result?.result?.value ?? "[]")) console.log(`  number ${s.n} at x ${s.x}: high ${s.high} px, contrast ${s.contrast}`);
  }
} finally {
  await b.stop();
}
