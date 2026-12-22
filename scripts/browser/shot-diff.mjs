// compares two folders of shots of the same names: node scripts/browser/shot-diff.mjs <folder-a> <folder-b> [out-folder]
// starts the headless shell by the common rules (browser.mjs) on DIFF_PORT (9396) and compares the pictures in it: for each name, how many points differ by more than THRESHOLD (of 255,
// on any channel), and a picture of the difference (the points that differ in red over the first picture, dimmed). what moves by itself (clouds, animals, water, flags) differs between
// any two runs; the picture of the difference shows where.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.DIFF_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab } = await import("./castle-cdp.mjs");
limit(300000, "shot-diff");
const [a, b, out = join(b ?? ".", "diff")] = process.argv.slice(2);
if (!a || !b) {
  console.error("usage: node scripts/browser/shot-diff.mjs <folder-a> <folder-b> [out-folder]");
  process.exit(2);
}
const THRESHOLD = Number(process.env.THRESHOLD ?? 24);
mkdirSync(out, { recursive: true });
const names = readdirSync(a).filter((n) => n.endsWith(".png") && readdirSync(b).includes(n));
const browser = await launchBrowser({ port: PORT });
try {
  const tab = await openTab(400, 300);
  await tab.goto("about:blank", 300);
  for (const name of names) {
    const one = readFileSync(join(a, name)).toString("base64");
    const two = readFileSync(join(b, name)).toString("base64");
    const r = JSON.parse(await tab.evaluate(`(async () => {
      const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = "data:image/png;base64," + s; });
      const [p, q] = await Promise.all([load(${JSON.stringify(one)}), load(${JSON.stringify(two)})]);
      const w = Math.min(p.width, q.width), h = Math.min(p.height, q.height);
      const read = (img) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return g.getImageData(0, 0, w, h); };
      const A = read(p), B = read(q);
      const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d");
      const D = g.createImageData(w, h);
      let differ = 0;
      for (let i = 0; i < A.data.length; i += 4) {
        const d = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2]));
        if (d > ${THRESHOLD}) { differ++; D.data[i] = 255; D.data[i + 1] = 0; D.data[i + 2] = 0; }
        else { D.data[i] = A.data[i] / 3; D.data[i + 1] = A.data[i + 1] / 3; D.data[i + 2] = A.data[i + 2] / 3; }
        D.data[i + 3] = 255;
      }
      g.putImageData(D, 0, 0);
      // CROP=x,y,w,h: the two pictures side by side, that part of them only, four times as large, instead of the picture of the difference
      const crop = ${JSON.stringify(process.env.CROP ?? "")}.split(",").map(Number);
      if (crop.length === 4) {
        const k = 4, [x, y, cw, ch] = crop;
        c.width = cw * k * 2 + k; c.height = ch * k;
        g.imageSmoothingEnabled = false;
        g.drawImage(p, x, y, cw, ch, 0, 0, cw * k, ch * k);
        g.drawImage(q, x, y, cw, ch, cw * k + k, 0, cw * k, ch * k);
      }
      return JSON.stringify({ differ, share: differ / (w * h), png: c.toDataURL("image/png").split(",")[1] });
    })()`));
    writeFileSync(join(out, name), Buffer.from(r.png, "base64"));
    console.log(`${name.padEnd(20)} points that differ: ${String(r.differ).padStart(7)} (${(r.share * 100).toFixed(2)} %)`);
  }
  await tab.close();
} finally {
  await browser.stop();
}
process.exit(0);
