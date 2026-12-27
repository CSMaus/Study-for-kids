// the caret of the example field of the sandbox: is it put where the field is pressed? for each size and each kind of press (a mouse click, a touch) an example is typed, the field
// is pressed between each two signs in turn, and the place of the caret is read back from the page; then a figure is typed and the text is read. prints one line per press.
//   CDP_PORT=9396 node scripts/browser/field-caret.mjs        out: shots/field-caret/
import { mkdirSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { startScript } from "./walk.mjs";

const PORT = Number(process.env.CDP_PORT) || 9396;
process.env.CDP_PORT = String(PORT);
const { limit, openTab, pause } = await import("./castle-cdp.mjs");
limit(600000, "field-caret");
const OUT = new URL("../../shots/field-caret/", import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const SIZES = { wide: { width: 1280, height: 800, mobile: false }, across: { width: 844, height: 390, mobile: true } };
const EXAMPLES = (process.env.EXAMPLES ?? "27+15,144:12").split(",");

/** the field seen (the one of the pad while it is open), its signs and where the caret stands among them */
const state = `(() => {
  const fields = [...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')];
  const seen = fields.filter((f) => f.getClientRects().length > 0 && f.offsetParent !== null);
  const top = seen.map((f) => { const r = f.getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { f, r, hit: el ? f.contains(el) : false, over: el ? (el.dataset?.part ?? el.tagName) + "/" + (el.closest("[data-sheet]")?.dataset.sheet ?? el.closest("[data-slot]")?.dataset.slot ?? "") : "none" }; });
  const pick = top.find((t) => t.hit) ?? top[0];
  if (!pick) return JSON.stringify({ none: true, fields: fields.length });
  const kids = [...(pick.f.querySelector('[data-part="text"]')?.children ?? [])];
  const caretAt = kids.findIndex((k) => k.dataset.part === "caret");
  const chars = kids.filter((k) => k.dataset.part === "char").map((k) => { const r = k.getBoundingClientRect(); return [Math.round(r.left * 10) / 10, Math.round(r.right * 10) / 10]; });
  const caret = pick.f.querySelector('[data-part="caret"]');
  const cr = caret?.getBoundingClientRect();
  const cs = caret ? getComputedStyle(caret) : null;
  return JSON.stringify({ seen: seen.length, hit: pick.hit, over: pick.over, text: pick.f.innerText.replace(/\\s+/g, " ").trim(), caretAt, chars, y: Math.round(pick.r.top + pick.r.height / 2), box: [Math.round(pick.r.left), Math.round(pick.r.top), Math.round(pick.r.width), Math.round(pick.r.height)], caret: cr ? [Math.round(cr.left), Math.round(cr.width * 10) / 10, Math.round(cr.height), cs.backgroundColor, cs.opacity, cs.animationName] : null, sheet: document.querySelector('[data-sheet="pad"]')?.dataset.state ?? document.querySelector('[data-sheet="pad"]')?.getAttribute("open") ?? "?" });
})()`;
const typeInto = (text) =>
  `(() => { const field =[...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')].find((el) => el.offsetParent !== null); if (!field) return "no field"; field.focus(); field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); for (const key of [...${JSON.stringify(text)}]) field.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); return field.innerText; })()`;

const browser = await launchBrowser({ port: PORT });
let red = 0;
try {
  for (const [sizeName, size] of Object.entries(SIZES)) {
    for (const kind of ["mouse", "touch"]) {
      for (const example of EXAMPLES) {
        const tab = await openTab(size.width, size.height, { mobile: size.mobile });
        await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: startScript("en") });
        if (kind === "touch") await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
        await tab.goto("/sandbox", 5000);
        await tab.evaluate(typeInto(example));
        await pause(300);
        const press = async (x, y) => {
          if (kind === "mouse") {
            await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
            await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
            await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
          } else {
            await tab.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
            await pause(60);
            await tab.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
          }
          await pause(700);
        };
        const tag = `${sizeName} ${kind} ${example}`;
        let s = JSON.parse(await tab.evaluate(state));
        console.log(`${tag}: start ${JSON.stringify(s)}`);
        // the first press: on the field of the panel, in the middle of the record (the pad opens)
        const want0 = Math.floor(example.length / 2);
        await press(s.chars[want0][0], s.y);
        s = JSON.parse(await tab.evaluate(state));
        const ok0 = s.caretAt === want0;
        if (!ok0) red++;
        console.log(`${ok0 ? "ok " : "RED"} ${tag}: first press before sign ${want0}: caret at ${s.caretAt}; ${JSON.stringify(s)}`);
        await tab.shoot(`${OUT}${sizeName}-${kind}-${example.replace(/\W/g, "_")}-first.png`);
        // then each place between two signs, from the last to the first
        for (let at = example.length; at >= 0; at--) {
          s = JSON.parse(await tab.evaluate(state));
          if (!s.chars?.length) { console.log(`RED ${tag}: no signs ${JSON.stringify(s)}`); red++; break; }
          const x = at < s.chars.length ? s.chars[at][0] + 1 : s.chars[s.chars.length - 1][1] - 1;
          await press(x, s.y);
          const after = JSON.parse(await tab.evaluate(state));
          const ok = after.caretAt === at;
          if (!ok) red++;
          console.log(`${ok ? "ok " : "RED"} ${tag}: press at place ${at} (x ${Math.round(x)}): caret at ${after.caretAt}, hit ${after.hit}, over ${after.over}`);
        }
        // a figure typed at place 1 by the key of the pad, if the pad is open, else by the keyboard
        s = JSON.parse(await tab.evaluate(state));
        await press(s.chars[1][0] + 1, s.y);
        const typed = await tab.evaluate(`(() => { const k = [...document.querySelectorAll('[data-slot="example-pad"][data-part="keys"] button')].find((b) => b.offsetParent !== null && b.innerText.trim() === "9"); if (k) { k.click(); return "pad"; } const f = [...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')].find((el) => el.offsetParent !== null); f.dispatchEvent(new KeyboardEvent("keydown", { key: "9", bubbles: true, cancelable: true })); return "keyboard"; })()`);
        await pause(300);
        s = JSON.parse(await tab.evaluate(state));
        const wantText = example[0] + "9" + example.slice(1);
        const okT = s.text.replace(/\s/g, "") === wantText;
        if (!okT) red++;
        console.log(`${okT ? "ok " : "RED"} ${tag}: "9" by the ${typed} at place 1 gives "${s.text}" (wanted "${wantText}"), caret at ${s.caretAt}`);
        await tab.shoot(`${OUT}${sizeName}-${kind}-${example.replace(/\W/g, "_")}-typed.png`);
        await tab.close();
      }
    }
  }
} finally {
  await browser.stop();
}
console.log(red ? `${red} red` : "all ok");
