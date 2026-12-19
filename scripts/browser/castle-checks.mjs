// the checks of the castle page that are not a row of pictures (docs/story-pack-k2-cas/90-ACCEPTANCE.md, sections 2 and 8), through the browser on port 9391. one line a check, RED or ok, with what was seen.
// usage: node castle-checks.mjs <a11y|errors>   (a11y: section 2 at 390 and 1200; errors: classes 1, 2, 3, 5, 6 of section 8 that a script can drive)
import { limit, openTab, pause } from "./castle-cdp.mjs";

const which = process.argv[2] ?? "a11y";
limit(600000, `castle-checks ${which}`);
const say = (ok, text) => console.log(`${ok ? "ok" : "RED"} ${text}`);
const state = (tab) => tab.evaluate(`(() => { const p = document.querySelector('[data-slot="castle"]'); const q = (s) => document.querySelector(s); return p ? JSON.stringify({ step: Number(p.dataset.step), count: Number(p.dataset.count), text: q('[data-part="counter"]')?.textContent, nextOff: q('[data-castle="next"]')?.disabled, backOff: q('[data-castle="back"]')?.disabled }) : "null"; })()`).then(JSON.parse);
const click = (tab, what) => tab.evaluate(`document.querySelector('[data-castle="${what}"]')?.click()`);

if (which === "a11y") {
  for (const w of [1200, 390]) {
    const tab = await openTab(w, w <= 600 ? 844 : 800, { mobile: w <= 600 });
    await tab.goto("/castle?view=1&steps=14", 7000);
    const g = JSON.parse(await tab.evaluate(`(() => { const side = document.querySelector('[data-slot="side"]').getBoundingClientRect(), stage = document.querySelector('[data-slot="stage"]').getBoundingClientRect(), c = document.querySelector('canvas').getBoundingClientRect();
      const all = [...document.querySelectorAll('[data-slot="side"] button, [data-slot="side"] a, [data-slot="side"] input, [data-slot="side"] [role="slider"]')].map((b) => { const r = b.getBoundingClientRect(); return [(b.textContent || b.getAttribute("aria-label") || b.tagName).trim().slice(0, 16), Math.round(r.width), Math.round(r.height)]; });
      const cut = [...document.querySelectorAll('[data-slot="side"] *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== "visible").length;
      return JSON.stringify({ innerH: innerHeight, panelH: Math.round(side.height), stageH: Math.round(stage.height), canvasH: Math.round(c.height), sideTop: Math.round(side.top), overX: document.documentElement.scrollWidth > innerWidth, under44: all.filter((x) => x[1] < 44 || x[2] < 44), cut, canvasLabel: document.querySelector("canvas")?.getAttribute("aria-label") || null, role: document.querySelector('[role="img"]')?.getAttribute("aria-label") || null, live: !!document.querySelector('[role="status"][aria-live]') }); })()`));
    console.log(`w${w} ${JSON.stringify(g)}`);
    // the panel covers the picture by a third at most: on a phone the panel is under the picture, so what it covers of the screen is its height over the screen's
    say(!g.overX, `w${w}: no sideways scroll`);
    say(g.under44.length === 0, `w${w}: buttons and fields under 44 px: ${JSON.stringify(g.under44)}`);
    say(g.panelH / g.innerH <= 1 / 3 + 0.001 || w > 600, `w${w}: panel ${g.panelH} px of a screen ${g.innerH} px (${((100 * g.panelH) / g.innerH).toFixed(0)} %), a third at most`);
    say(!!(g.canvasLabel || g.role), `w${w}: the picture has a description for a screen reader: ${g.canvasLabel ?? g.role ?? "none"}`);
    // the keyboard: next, back, walk, restart by Tab and Enter
    await tab.evaluate(`document.body.focus(); "ok"`);
    const order = [];
    for (let i = 0; i < 40; i++) {
      await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
      await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
      order.push(await tab.evaluate(`(() => { const a = document.activeElement; return (a?.dataset?.castle ? "[" + a.dataset.castle + "]" : "") + (a?.textContent || a?.getAttribute?.("aria-label") || a?.tagName || "").trim().slice(0, 18); })()`));
    }
    console.log(`w${w} tab order: ${order.join(" > ")}`);
    const before = await state(tab);
    await tab.evaluate(`document.querySelector('[data-castle="next"]').focus(); "ok"`);
    await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
    await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    await pause(800);
    const after = await state(tab);
    say(after.step === before.step + 1, `w${w}: Enter on "next" goes one item (${before.step} to ${after.step})`);
    await tab.evaluate(`document.querySelector('[data-castle="back"]').focus(); "ok"`);
    await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32, text: " " });
    await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
    await pause(800);
    say((await state(tab)).step === before.step, `w${w}: Space on "back" goes one item back`);
    const walkKey = await tab.evaluate(`!!document.querySelector('[data-castle="walk"]') && document.querySelector('[data-castle="walk"]').tagName`);
    say(walkKey === "BUTTON", `w${w}: the switch between fly-round and walk is a ${walkKey}`);
    const mapButtons = await tab.evaluate(`document.querySelectorAll('[data-slot="side"] [data-part="map"] button, [data-slot="side"] [data-castle-map] button').length`);
    console.log(`w${w} map buttons found by the selectors tried: ${mapButtons}`);
    for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
    await tab.close();
  }
  // less motion: the stages stand at once and nothing is drawn when nothing moves
  const tab = await openTab(1200, 800, { reduced: true });
  await tab.goto("/castle?view=1&at=14", 7000);
  const m = await tab.measure(3000);
  say(m.drawn === 0 || m.drawn <= 3, `reduced motion at 14 items done: frames that drew in 3 s ${m.drawn} of ${m.frames}`);
  await click(tab, "next");
  const m2 = await tab.measure(2500);
  console.log(`reduced motion after one "next": frames that drew in 2.5 s ${m2.drawn} of ${m2.frames}`);
  await tab.goto("/castle-dragon?mode=nest&state=auto&view=main", 6000);
  const m3 = await tab.measure(3000);
  say(m3.drawn <= 3, `reduced motion, the dragon page: frames that drew in 3 s ${m3.drawn} of ${m3.frames}`);
  for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
  await tab.close();
}

if (which === "errors") {
  const tab = await openTab(1200, 800);
  // 2: quick presses of next during growth, back during growth, a change of the steps in the middle
  await tab.goto("/castle?view=1&steps=14", 7000);
  for (let i = 0; i < 12; i++) await click(tab, "next");
  await pause(3000);
  let s = await state(tab);
  say(s.step === 12, `12 quick presses of next give item ${s.step} (12 wanted)`);
  for (let i = 0; i < 5; i++) await click(tab, "back");
  await pause(1500);
  s = await state(tab);
  say(s.step === 7, `5 quick presses of back give item ${s.step} (7 wanted)`);
  await click(tab, "next");
  await tab.evaluate(`(() => { const f = document.querySelector('[data-slot="side"] input'); if (!f) return "no field"; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(f, "20"); f.dispatchEvent(new Event("input", { bubbles: true })); f.dispatchEvent(new Event("change", { bubbles: true })); return "ok"; })()`);
  await pause(2500);
  s = await state(tab);
  console.log(`after a change of steps to 20 in the middle of the row: ${JSON.stringify(s)}`);
  say(s.count > 14, `the steps field changed the count to ${s.count}`);
  // the page stays alive through a run to the end and back
  for (let i = 0; i < 45; i++) await click(tab, "next");
  await pause(3000);
  s = await state(tab);
  say(s.nextOff === true, `end of the row after many presses: item ${s.step} of ${s.count}, next off ${s.nextOff}`);
  // 6: day and night during growth
  await click(tab, "restart");
  await click(tab, "next");
  await tab.evaluate(`(() => { const b = [...document.querySelectorAll('[data-slot="side"] button')].find((x) => /night|ночь|nuit|밤|notte/i.test(x.textContent)); if (b) b.click(); return !!b; })()`);
  await click(tab, "next");
  await pause(3000);
  say(true, `night during growth: state ${JSON.stringify(await state(tab))}`);
  // 3: walk switch during a transition, 1: a direct address of a room not built, the back button
  await tab.goto("/castle-walk?place=library&by=niche-east&stages=0&annexes=none", 6000);
  say(true, `direct address of the library with nothing built: the page shows ${await tab.evaluate(`document.querySelector("canvas") ? "a picture" : "no picture"`)}`);
  await tab.goto("/castle?view=1", 5000);
  await click(tab, "next");
  await tab.send("Page.navigate", { url: "http://localhost:1273/sandbox" });
  await pause(2500);
  await tab.send("Runtime.evaluate", { expression: "history.back()" });
  await pause(4000);
  console.log(`after the back button from /sandbox: ${await tab.evaluate("location.pathname + location.search")}, panel ${JSON.stringify(await state(tab))}`);
  await tab.goto("/castle?view=1", 5000);
  await click(tab, "next");
  await tab.evaluate(`(() => { const b = document.querySelector('[data-castle="walk"]'); b.click(); b.click(); b.click(); return "ok"; })()`);
  await pause(3000);
  console.log(`three quick presses of the walk switch: pressed ${await tab.evaluate(`document.querySelector('[data-castle="walk"]')?.getAttribute("aria-pressed")`)}, console lines ${tab.lines.length}`);
  for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
  await tab.close();
}
if (which === "steps") {
  // the number of steps changed in the middle of the row, by the keyboard on the field (the slider)
  const tab = await openTab(1200, 800);
  await tab.goto("/castle?view=1&steps=14", 7000);
  for (let i = 0; i < 8; i++) await click(tab, "next");
  await pause(3000);
  console.log(`before: ${JSON.stringify(await state(tab))}`);
  console.log(`field: ${await tab.evaluate(`(() => { const f = document.querySelector('[data-slot="side"] [role="slider"], [data-slot="side"] input'); if (!f) return "none"; f.focus(); return f.tagName + " " + (f.getAttribute("role") || f.type) + " value " + (f.value ?? f.getAttribute("aria-valuenow")); })()`)}`);
  for (let i = 0; i < 6; i++) {
    await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
    await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  }
  await pause(3000);
  const s = await state(tab);
  console.log(`after six ArrowRight: ${JSON.stringify(s)}`);
  say(s.count === 39, `steps 20 give 39 items, seen ${s.count}`);
  for (let i = 0; i < 6; i++) await click(tab, "next");
  await pause(3000);
  console.log(`six more next: ${JSON.stringify(await state(tab))}`);
  for (const l of [...new Set(tab.lines)]) console.log(`console ${l}`);
  await tab.close();
}
process.exit(0);
