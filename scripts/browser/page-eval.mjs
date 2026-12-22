// evaluates an expression in the page of the dev server and prints what it gives: node scripts/browser/page-eval.mjs "<expression>" [path]
// starts the headless shell by the common rules (browser.mjs) on EVAL_PORT (9396), needs the dev server on :1273. the expression may be async and may import the app's modules
// (`await import("/src/...")`); what it gives is printed as JSON. for questions about the data of the app that are quicker asked in the page than in a test.
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.EVAL_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab } = await import("./castle-cdp.mjs");

limit(180000, "page-eval");
const [expression, path = "/castle"] = process.argv.slice(2);
if (!expression) {
  console.error('usage: node scripts/browser/page-eval.mjs "<expression>" [path]');
  process.exit(2);
}
const browser = await launchBrowser({ port: PORT });
try {
  const tab = await openTab(1280, 800);
  await tab.goto(path, 3000);
  const value = await tab.evaluate(`(async () => JSON.stringify(await (async () => (${expression}))()))()`);
  console.log(value);
  for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("tanstack-router"))) console.log(`console ${l.slice(0, 300)}`);
  await tab.close();
} finally {
  await browser.stop();
}
process.exit(0);
