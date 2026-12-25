// audit A: the sandbox's choices (the way, the things, the tab, the build tools) — are they kept when the tab is switched, the page left and come back to, the page reloaded?
//   node scripts/browser/audit-a-sandbox.mjs      (headless shell on 9396, dev server on :1273); shots in shots/audit-a/
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(300000, "audit-a-sandbox");
const OUT = new URL("../../shots/audit-a/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const typeInto = (text) =>
  `(() => { const field =[...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')].find((el) => el.offsetParent !== null); if (!field) return "no field"; field.focus(); field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); for (const key of ${JSON.stringify(text)}) field.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); return field.innerText; })()`;
const STATE = `JSON.stringify({
  path: location.pathname,
  tab: document.querySelector('[data-page="sandbox"]')?.dataset.tab,
  field: [...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')].find((el) => el.offsetParent !== null)?.innerText.trim(),
  line: document.querySelector('[data-part="example-line"]')?.innerText,
  way: [...document.querySelectorAll('[data-slot="sandbox"][data-part="choice"][data-kind="card"][aria-pressed="true"]')].map((e) => e.innerText.trim()).join("|"),
  ways: [...document.querySelectorAll('[data-slot="sandbox"][data-part="choice"][data-kind="card"]')].map((e) => e.innerText.trim()),
  things: [...document.querySelectorAll('[data-slot="sandbox"][data-part="choice"][data-kind="icon"][aria-pressed="true"]')].map((e) => e.getAttribute("aria-label")).join("|"),
  summary: document.querySelector('[data-part="settings-summary"]')?.innerText,
  buildPressed: [...document.querySelectorAll('[role="tabpanel"] [aria-pressed="true"], [role="tabpanel"] [aria-checked="true"], [role="tabpanel"] [data-state="on"]')].map((e) => (e.getAttribute("aria-label") || e.innerText).trim()).join("|"),
})`;
const click = (sel, text) => `(() => { const all = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((el) => el.offsetParent !== null); const el = ${text ? `all.find((e) => e.innerText.trim().startsWith(${JSON.stringify(text)}) || e.getAttribute("aria-label") === ${JSON.stringify(text)})` : "all[0]"}; if (!el) return "none:" + all.map((e) => e.innerText.trim()).join("/"); el.click(); return "ok"; })()`;
const go = (to) => `(() => { history.pushState({}, "", ${JSON.stringify(to)}); dispatchEvent(new PopStateEvent("popstate")); return "ok"; })()`;
const tabBtn = (n) => `(() => { const t = [...document.querySelectorAll('[role="tab"]')][${n}]; t.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); t.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); t.click(); return t.innerText; })()`;

const browser = await launchBrowser({ port: PORT });
try {
  for (const [w, h] of [[1280, 800], [844, 390]]) {
    const tab = await openTab(w, h, { mobile: w < 900 });
    const log = async (label) => console.log(`${w}x${h} ${label}: ${await tab.evaluate(STATE)}`);
    await tab.goto("/sandbox", 5000);
    console.log("type", await tab.evaluate(typeInto("7+5")));
    await pause(1500);
    await log("после 7+5");
    // the second way card
    console.log("way2", await tab.evaluate(`(() => { const c = [...document.querySelectorAll('[data-slot="sandbox"][data-part="choice"][data-kind="card"]')]; if (c.length < 2) return "only " + c.length; c[1].click(); return c[1].innerText.trim(); })()`));
    await pause(800);
    console.log("cats", await tab.evaluate(click('[data-slot="sandbox"][data-part="choice"][data-kind="icon"]', "\u041a\u043e\u0448\u043a\u0438")));
    await pause(800);
    await log("выбран способ 2 и вещи");
    await tab.shoot(`${OUT}sandbox-${w}-chosen.png`);
    // a new example typed: is the chosen way kept when it fits?
    await tab.evaluate(typeInto("8+6"));
    await pause(1200);
    await log("после 8+6 (способ должен остаться)");
    // tab switch
    console.log("tab", await tab.evaluate(tabBtn(1)));
    await pause(800);
    await log("вкладка Строить");
    // build tools: press the second choice of each group if any
    console.log("build choices", await tab.evaluate(`(() => { const b = [...document.querySelectorAll('[role="tabpanel"] button')].filter((e) => e.offsetParent !== null); return b.map((e) => (e.getAttribute("aria-label") || e.innerText).trim() + (e.getAttribute("aria-pressed") ? "[" + e.getAttribute("aria-pressed") + "]" : "")).join(" / "); })()`));
    await tab.shoot(`${OUT}sandbox-${w}-build.png`);
    console.log("tab back", await tab.evaluate(tabBtn(0)));
    await pause(800);
    await log("назад на Пример");
    // leave and come back (client-side)
    await tab.evaluate(go("/grownup"));
    await pause(1500);
    await tab.evaluate("history.back(), 'ok'");
    await pause(3000);
    await log("ушли на /grownup и вернулись «Назад»");
    await tab.shoot(`${OUT}sandbox-${w}-after-back.png`);
    await tab.evaluate(typeInto("7+5"));
    await pause(1200);
    await log("снова 7+5 после возврата");
    await tab.goto("/sandbox", 5000);
    await log("после перезагрузки");
    // the pad sheet at the size held across: does it fit?
    if (w < 900) {
      const r = await tab.evaluate(`(() => { const f = document.querySelector('[data-slot="example-pad"][data-part="field"]'); const b = f.getBoundingClientRect(); return JSON.stringify([b.left + b.width / 2, b.top + b.height / 2]); })()`);
      const [x, y] = JSON.parse(r);
      await tab.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await pause(40);
      await tab.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await pause(800);
      console.log("pad", await tab.evaluate(`(() => { const s = document.querySelector('[data-sheet="pad"]'); if (!s) return "no sheet"; const r = s.getBoundingClientRect(); const keys = [...s.querySelectorAll('[data-part="key"]')].map((k) => k.getBoundingClientRect()); const out = keys.filter((k) => k.bottom > innerHeight + 1 || k.top < -1 || k.right > innerWidth + 1).length; return JSON.stringify({ sheet: [r.top, r.bottom, r.height], scroll: s.scrollHeight > s.clientHeight + 1, keys: keys.length, outOfScreen: out, vh: innerHeight }); })()`));
      await tab.shoot(`${OUT}sandbox-${w}-pad.png`);
    }
    for (const l of [...new Set(tab.lines)].filter((l) => !l.includes("React DevTools"))) console.log("console", l.slice(0, 200));
    await tab.close();
  }
} catch (err) {
  console.error(String(err?.stack ?? err));
} finally {
  await browser.stop();
}
