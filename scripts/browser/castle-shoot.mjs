// one picture a page: node castle-shoot.mjs <width> <name=path>...   out: shots/$CASTLE_OUT/shoot-<name>-w<width>.png (a wait of 8 s after the load)
import { DIR, limit, openTab } from "./castle-cdp.mjs";

limit(240000, "castle-shoot");
const [width, ...pairs] = process.argv.slice(2);
const w = Number(width);
const tab = await openTab(w, w <= 600 ? 844 : 800, { mobile: w <= 600 });
for (const pair of pairs) {
  const [name, path] = pair.split("=");
  await tab.goto(path, 8000);
  await tab.shoot(`${DIR}shoot-${name}-w${w}.png`);
}
for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
await tab.close();
process.exit(0);
