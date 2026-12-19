// class 7 of the acceptance, section 8, in the browser: a save made where 5 stages stand loaded where 12 stand, and the other way, by "Merge" and by "Replace all", through the page /save of the grown-up
// (the save text is made by the app's own `buildSave`/`saveText`, imported into the page from the development server; it is pasted into the page's own field). it writes to the storage of the browser
// on port 9391 only (the profile of the debugging browser). one line a check: what the device holds after the load, and the line about the castle of the summary.
// usage: node castle-save.mjs
import { limit, openTab, pause } from "./castle-cdp.mjs";

limit(240000, "castle-save");
const tab = await openTab(1200, 900);
await tab.goto("/save", 4000);
const put = (n) => tab.evaluate(`(async () => {
  const ids = await import("/src/castle/ids.ts");
  const stored = JSON.parse(localStorage.getItem("kids_state") || '{"version":1,"settings":{"lang":"en","reducedMotion":null},"progress":{}}');
  stored.settings.lang = "en";
  stored.progress.castle = { version: 1, built: ids.STAGE_IDS.slice(0, ${n}), annexes: [], unsealed: [], chests: [], finds: [], dragonAt: "away" };
  localStorage.setItem("kids_state", JSON.stringify(stored));
  return stored.progress.castle.built.length;
})()`);
const textOf = (n) => tab.evaluate(`(async () => {
  const s = await import("/src/lib/save.ts");
  const ids = await import("/src/castle/ids.ts");
  const stored = { version: 1, settings: { lang: "en", reducedMotion: null }, progress: { castle: { version: 1, built: ids.STAGE_IDS.slice(0, ${n}), annexes: [], unsealed: [], chests: [], finds: [], dragonAt: "away" } } };
  return s.saveText(s.buildSave(stored));
})()`);
const built = () => tab.evaluate(`JSON.parse(localStorage.getItem("kids_state") || "{}").progress?.castle?.built?.length ?? "none"`);
const press = (text) => tab.evaluate(`(() => { const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === ${JSON.stringify(text)} && !x.disabled); if (!b) return false; b.click(); return true; })()`);
const paste = (text) => tab.evaluate(`(() => {
  const area = document.querySelector("#save-paste");
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
  set.call(area, ${JSON.stringify(text)});
  area.dispatchEvent(new Event("input", { bubbles: true }));
  return true;
})()`);
const line = () => tab.evaluate(`document.querySelector('[data-part="castle-line"]')?.textContent ?? "no castle line"`);

async function run(fileSteps, deviceSteps, how) {
  const text = await textOf(fileSteps);
  await put(deviceSteps);
  await tab.goto("/save", 3500);
  await press("Paste text");
  await pause(300);
  await paste(text);
  await pause(300);
  await press("Read");
  await pause(600);
  const shown = await line();
  await press(how === "replace" ? "Replace all" : "Merge");
  if (how === "replace") { await pause(300); await press("Yes, replace"); }
  await pause(800);
  console.log(`file ${fileSteps} stages, device ${deviceSteps} stages, ${how}: device now ${await built()} stages; summary line: ${shown}`);
}
await run(5, 12, "merge");
await run(5, 12, "replace");
await run(12, 5, "merge");
await run(12, 5, "replace");
for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
await tab.close();
process.exit(0);
