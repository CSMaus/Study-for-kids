// the ways out of the page of the sandbox as they are seen: the page opened at its sign (and by its address), let settle, and the round button of the corner and the link "to the village"
// read (where they are, whether they are seen and pressed there) at 1280x800 and 844x390, with a shot of each. CDP_PORT=9470 node scripts/browser/sandbox-corner.mjs
import { mkdirSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9470;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "sandbox-teleport";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
limit(400000, "sandbox-corner");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 150) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(150);
  }
  return false;
};
const SEEN = (sel) => `(() => { const b = document.querySelector(${JSON.stringify(sel)}); if (!b) return null; const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); let o = 1; for (let e = b; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), visibility: cs.visibility, opacity: Math.round(o * 100) / 100, onTop: !!top && (top === b || b.contains(top)), topIs: top ? top.tagName + "." + (top.getAttribute("data-slot") ?? "") : null }; })()`;
try {
  for (const [w, h, mobile] of [[1280, 800, false], [844, 390, true]]) {
    const tab = await openTab(w, h, { mobile });
    await tab.goto("/castle", 3000);
    await tab.evaluate(`(async () => { const { storeCastle } = await import("/src/lib/castle.ts"); const { previewState } = await import("/src/castle/state/preview.ts"); storeCastle(previewState("built")); await (await import("/src/i18n.ts")).default.changeLanguage("en"); return "ok"; })()`);
    await tab.goto("/castle", 3000);
    await until(tab, `${STATE} !== "loading"`);
    await tab.evaluate(`(document.querySelector('[data-game="start.continue"]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]'))?.click(); "ok"`);
    await until(tab, `window.__walk && window.__walk.where().phase === "walk" && ${STATE} === "walk"`, 30000);
    await pause(2000);
    await tab.evaluate(`window.__goPlace("sandbox"); "ok"`);
    await until(tab, `document.querySelector('[data-game="sign.prompt"]')`, 15000);
    await pause(2500);
    await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "f", code: "KeyF", windowsVirtualKeyCode: 70, text: "f" });
    await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "f", code: "KeyF", windowsVirtualKeyCode: 70 });
    await until(tab, `location.pathname === "/sandbox"`, 15000);
    for (const wait of [1000, 5000]) {
      await pause(wait);
      console.log(`${w} sign +${wait}: home ${JSON.stringify(await tab.evaluate(SEEN('[data-game="home"]')))} passage ${await tab.evaluate(`document.documentElement.hasAttribute("data-passage")`)}`);
    }
    await tab.shoot(`${DIR}corner-${w}-example.png`);
    await tab.evaluate(`(() => { const t = [...document.querySelectorAll('[role="tab"]')][1]; t?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); t?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); t?.click(); return "ok"; })()`);
    await pause(800);
    console.log(`${w} build tab: home ${JSON.stringify(await tab.evaluate(SEEN('[data-game="home"]')))} link ${JSON.stringify(await tab.evaluate(SEEN('[data-game="back"]')))}`);
    await tab.shoot(`${DIR}corner-${w}-build.png`);
    await tab.close();
  }
} finally {
  await own?.stop();
}
process.exit(0);
