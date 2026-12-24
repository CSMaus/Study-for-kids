// a contact sheet: many shots on one picture, each with its name, to look at them all at once.
//   CDP_PORT=9440 node scripts/browser/sheet.mjs <out.png> <list.txt> [columns] [thumb width]
// list.txt: one line a shot, "<absolute or repo-relative path>|<caption>" (the caption may be left out: the file name is written); a line "# <words>" starts a new row with a heading.
// the page of the sheet is written beside the picture (<out>.html) and shot whole by the headless browser of the common rules (browser.mjs)
import { readFileSync, writeFileSync } from "node:fs";
import { resolve, basename } from "node:path";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT || 9392);
const [out, listFile, colsArg, widthArg] = process.argv.slice(2);
if (!out || !listFile) {
  console.error("usage: sheet.mjs <out.png> <list.txt> [columns] [thumb width]");
  process.exit(2);
}
const COLS = Number(colsArg) || 4;
const THUMB = Number(widthArg) || 480;
const root = resolve(new URL("../../", import.meta.url).pathname);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const blocks = [];
for (const raw of readFileSync(listFile, "utf8").split("\n")) {
  const line = raw.trim();
  if (!line) continue;
  if (line.startsWith("#")) {
    blocks.push(`<h2>${esc(line.slice(1).trim())}</h2>`);
    continue;
  }
  const [path, caption] = line.split("|");
  const abs = path.startsWith("/") ? path : resolve(root, path);
  blocks.push(`<figure><img src="file://${esc(abs)}" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'none',textContent:'нет снимка'}))"><figcaption>${esc(caption ?? basename(abs))}</figcaption></figure>`);
}
const width = COLS * (THUMB + 12) + 24;
const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body { margin: 12px; background: #1d1b2e; color: #eee; font: 13px/1.3 system-ui, sans-serif; width: ${width - 24}px; }
main { display: grid; grid-template-columns: repeat(${COLS}, ${THUMB}px); gap: 12px 12px; align-items: start; }
h2 { grid-column: 1 / -1; margin: 10px 0 0; font-size: 16px; color: #d8d3f5; border-top: 1px solid #3b3760; padding-top: 8px; }
figure { margin: 0; } img { width: ${THUMB}px; display: block; border-radius: 6px; border: 1px solid #3b3760; }
figcaption { margin-top: 3px; color: #b8b2dd; } .none { padding: 30px; border: 1px dashed #5b5690; color: #8f89bd; text-align: center; }
</style></head><body><main>${blocks.join("\n")}</main></body></html>`;
const page = `${out.replace(/\.png$/, "")}.html`;
writeFileSync(page, html);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height: 800, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `file://${resolve(page)}` });
  await sleep(2500);
  const h = (await send("Runtime.evaluate", { expression: "document.documentElement.scrollHeight", returnByValue: true })).result?.result?.value ?? 800;
  await send("Emulation.setDeviceMetricsOverride", { width, height: h, deviceScaleFactor: 1, mobile: false });
  await sleep(500);
  const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  writeFileSync(out, Buffer.from(shot.result.data, "base64"));
  console.log(`sheet ${out} ${width}x${h}`);
} finally {
  await b.stop();
}
