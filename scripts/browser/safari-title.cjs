// the start screen in WebKit (Safari's engine), headless, with a temporary profile: the console, the errors and a shot of the menu, twice (the second visit shows the kept picture).
// run: NODE_PATH=<npx cache>/node_modules node scripts/browser/safari-title.cjs   (needs the dev server on :1273)
const { webkit } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");

const OUT = path.join(__dirname, "../../shots/safari");
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const browser = await webkit.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on("console", (m) => console.log(`[${m.type()}] ${m.text().slice(0, 400)}`));
  page.on("pageerror", (e) => console.log(`[pageerror] ${String(e.stack || e).slice(0, 800)}`));
  try {
    for (const visit of [1, 2]) {
      await page.goto("http://localhost:1273/", { waitUntil: "load" });
      await page.waitForTimeout(15000);
      const info = await page.evaluate(() => {
        const layer = document.querySelector('[data-slot="game-backdrop"]');
        const gl = document.createElement("canvas").getContext("webgl2");
        return {
          layer: layer ? { ready: layer.getAttribute("data-ready"), html: layer.innerHTML.slice(0, 300) } : null,
          canvases: document.querySelectorAll("canvas").length,
          webgl2: !!gl,
          idle: typeof window.requestIdleCallback,
        };
      });
      console.log(`visit ${visit}:`, JSON.stringify(info));
      await page.screenshot({ path: path.join(OUT, `title-${visit}.png`) });
    }
  } finally {
    await browser.close();
  }
})();
