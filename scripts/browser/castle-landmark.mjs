// which landmarks a page has: the elements that are `main` or have role main, and the count of regions (task Q2, the sweep's `landmark-one-main`).
// usage: node castle-landmark.mjs <path...>
import { limit, openTab } from "./castle-cdp.mjs";

limit(90000, "castle-landmark");
const tab = await openTab(1200, 800);
for (const path of process.argv.slice(2)) {
  await tab.goto(path, 5000);
  console.log(path, await tab.evaluate(`JSON.stringify({ main: [...document.querySelectorAll('main,[role=main]')].map((e) => e.tagName + '#' + e.id), content: document.querySelector('#content')?.tagName, regions: document.querySelectorAll('[role=region]').length })`));
}
await tab.close();
process.exit(0);
