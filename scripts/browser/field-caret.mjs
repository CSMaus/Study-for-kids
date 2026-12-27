// the caret of the example field of the sandbox: is it put where the field is pressed? for each size and each kind of press (a mouse click, a touch) an example is typed, the field
// is pressed between each two signs in turn, and the place of the caret is read back from the page; then a figure is typed and the text is read. prints one line per press.
//   CDP_PORT=9396 node scripts/browser/field-caret.mjs        out: shots/field-caret/
//   MODE=own CDP_PORT=9441 node scripts/browser/field-caret.mjs   the measures of .local/tasks/field-caret.md (see own() below)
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
/**
 * MODE=own: the measures of the list .local/tasks/field-caret.md. for each size, by the mouse and by a touch: how far the field moves at the first press; how wide the zone of each
 * sign of "12+34:5" is, and where the caret goes at a press of its left half, of its right half, left of the first sign and right of the last; the caret itself (width, height,
 * colour, the delay of its blinking, and no blinking with less motion). then "12+34" is edited in the middle by presses of the pad at their places on the screen, with four frames.
 */
async function own() {
  const keyAt = (label) => `(() => { const k = [...document.querySelectorAll('[data-slot="example-pad"][data-part="key"]')].find((b) => b.offsetParent !== null && (b.innerText.trim() === ${JSON.stringify(label)} || b.dataset.kind === ${JSON.stringify(label)})); if (!k) return "null"; const r = k.getBoundingClientRect(); return JSON.stringify([r.left + r.width / 2, r.top + r.height / 2]); })()`;
  for (const [sizeName, size] of Object.entries(SIZES)) {
    for (const kind of ["mouse", "touch"]) {
      const tag = `${sizeName} ${kind}`;
      const open = async (example, reduced = false) => {
        const tab = await openTab(size.width, size.height, { mobile: size.mobile, reduced });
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
          await pause(500);
        };
        const read = async () => JSON.parse(await tab.evaluate(state));
        const key = async (label) => {
          const at = JSON.parse(await tab.evaluate(keyAt(label)));
          if (!at) { console.log(`RED ${tag}: no key ${label}`); red++; return; }
          await press(at[0], at[1]);
        };
        return { tab, press, read, key };
      };
      const check = (ok, words) => { if (!ok) red++; console.log(`${ok ? "ok " : "RED"} ${tag}: ${words}`); };

      // the zones and the first press
      {
        const example = "12+34:5";
        const { tab, press, read } = await open(example);
        let s = await read();
        const before = s.box;
        await press(s.chars[3][0], s.y);
        s = await read();
        const moved = [s.box[0] - before[0], s.box[1] - before[1]];
        check(Math.abs(moved[0]) <= 2 && Math.abs(moved[1]) <= 2, `the field at the first press moved by ${moved[0]}, ${moved[1]} px (box ${before} -> ${s.box})`);
        const need = sizeName === "wide" ? 32 : 28;
        const widths = s.chars.map(([l, r]) => Math.round((r - l) * 10) / 10);
        check(widths.every((w) => w >= need), `zones of "${example}": ${widths.join(", ")} px (not less than ${need})`);
        const gaps = s.chars.slice(1).map(([l], i) => Math.round((l - s.chars[i][1]) * 10) / 10);
        console.log(`    ${tag}: between the zones: ${gaps.join(", ")} px (the caret with its room where not 0)`);
        for (let i = 0; i < example.length; i++) {
          for (const [half, want] of [[0.25, i], [0.75, i + 1]]) {
            s = await read();
            const [l, r] = s.chars[i];
            await press(l + (r - l) * half, s.y);
            const after = await read();
            check(after.caretAt === want, `sign ${i} "${example[i]}" pressed at its ${half === 0.25 ? "left" : "right"} half: caret at ${after.caretAt} (wanted ${want})`);
          }
        }
        s = await read();
        await press(s.box[0] + 4, s.y);
        let after = await read();
        check(after.caretAt === 0, `pressed left of the first sign: caret at ${after.caretAt} (wanted 0)`);
        s = await read();
        await press(s.box[0] + s.box[2] - 5, s.y);
        after = await read();
        check(after.caretAt === example.length, `pressed right of the last sign: caret at ${after.caretAt} (wanted ${example.length})`);
        const look = await tab.evaluate(`(() => { const f = [...document.querySelectorAll('[data-slot="example-pad"][data-part="field"]')].find((el) => el.offsetParent !== null); const c = f.querySelector('[data-part="caret"]'); const ch = f.querySelector('[data-part="char"]'); const cs = getComputedStyle(c); const r = c.getBoundingClientRect(); return JSON.stringify({ width: r.width, height: r.height, sign: ch.getBoundingClientRect().height, colour: cs.backgroundColor, delay: cs.animationDelay, lasts: cs.animationDuration, name: cs.animationName, margins: [cs.marginLeft, cs.marginRight], glow: getComputedStyle(f).getPropertyValue("--g-glow").trim() }); })()`);
        console.log(`    ${tag}: the caret ${look}`);
        await tab.close();
        const still = await open(example, true);
        await still.press((await still.read()).chars[3][0], (await still.read()).y);
        const name = await still.tab.evaluate(`getComputedStyle(document.querySelector('[data-slot="example-pad"][data-part="field"] [data-part="caret"]')).animationName`);
        check(name === "none", `with less motion the caret has the animation "${name}"`);
        await still.tab.close();
      }

      // the edit in the middle: frames only by the mouse on the wide screen and by a touch on the phone held across
      {
        const { tab, press, read, key } = await open("12+34");
        const shot = sizeName === "wide" ? kind === "mouse" : kind === "touch";
        const shoot = async (n) => { if (shot) await tab.shoot(`${OUT}own-${sizeName}-${kind}-${n}.png`); };
        await shoot(1);
        let s = await read();
        await press(s.chars[4][0], s.y);
        s = await read();
        await press(s.chars[4][0] + 3, s.y);
        s = await read();
        check(s.caretAt === 4, `the caret between "3" and "4": at ${s.caretAt}`);
        await shoot(2);
        await key("erase");
        await key("5");
        s = await read();
        check(s.text.replace(/\s/g, "") === "12+54", `"3" erased and "5" typed: "${s.text}" (wanted 12+54), caret at ${s.caretAt}`);
        await shoot(3);
        await press(s.chars[2][1] - 4, s.y);
        s = await read();
        check(s.caretAt === 3, `the caret after "+": at ${s.caretAt}`);
        await key("erase");
        await key("\u00b7");
        s = await read();
        check(s.text.replace(/\s/g, "") === "12\u00b754", `"+" changed for the dot: "${s.text}" (wanted 12\u00b754), caret at ${s.caretAt}`);
        await shoot(4);
        await tab.close();
      }
    }
  }
}

try {
  if (process.env.MODE === "own") await own();
  else for (const [sizeName, size] of Object.entries(SIZES)) {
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
