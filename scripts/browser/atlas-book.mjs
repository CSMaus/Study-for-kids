// the atlas as a real book (castle-atlas.tsx, castle-atlas/book.ts): in the walk the atlas is opened by M (the cover opens) on the whole map, a leaf is taken by its corner with the
// mouse and let go before the middle (it falls back), taken again and let go past the middle (it turns over), turned back; on a phone it is swiped; the tabs turn it quickly to the
// village and the castle; the arrows turn it; a press on the map away from a beacon does nothing; the book is shut by the cross (the cover shuts) and opened again on the whole map.
// at each step the long tasks of the page and the frames are counted, and the middle of the cover, of the bend of a leaf and the pages it ends on are shot to
// shots/<ATLAS_OUT or atlas-book>/ (day and night, 1280x800 and 844x390).
//   CDP_PORT=9400 node scripts/browser/atlas-book.mjs        ONLY=day-1280 (one look and size), REDUCE=1 (less motion asked for)
import { mkdirSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9400;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = process.env.ATLAS_OUT || "atlas-book";
const { openTab, pause, DIR } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });
const limit = setTimeout(() => {
  console.error("RED atlas-book gave up after 900 s");
  process.exit(1);
}, 900000);

const STATE = `document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none"`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 50) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(50);
  }
  return false;
};
const SEED = `(async () => {
  const { storeCastle } = await import("/src/lib/castle.ts");
  const { previewState } = await import("/src/castle/state/preview.ts");
  storeCastle(previewState("built"));
  await (await import("/src/i18n.ts")).default.changeLanguage("ru");
  return "seeded";
})()`;
// the long tasks of the page and the frames (the gaps between them), gathered from now on; `took()` gives them and begins again
const WATCH = `(() => {
  window.__long = []; window.__gaps = [];
  new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ type: "longtask" });
  let last = performance.now();
  const tick = (t) => { window.__gaps.push(t - last); last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  return "ok";
})()`;
const took = (tab) =>
  tab
    .evaluate(
      `(() => { const l = window.__long ?? [], g = (window.__gaps ?? []).slice(1); window.__long = []; window.__gaps = []; return JSON.stringify({ long: l, worst: Math.round(Math.max(0, ...g)), slow: g.filter((x) => x > 34).length, frames: g.length }); })()`,
    )
    .then(JSON.parse);
const A = `document.querySelector('[data-slot="castle-atlas"][data-part="layer"]')`;
const SHOWN = `document.querySelector('[data-slot="castle-atlas"] [data-part="pages"] > [data-part="spread"]:not([data-asleep])')?.getAttribute("data-spread")`;
const PHASE = `${A}?.getAttribute("data-phase") ?? "gone"`;
const TURNING = `!!document.querySelector('[data-slot="castle-atlas"] [data-part="turning"]')`;
const key = async (tab, k, code, vk) => {
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk });
};
const box = (tab) => tab.evaluate(`JSON.stringify(document.querySelector('[data-slot="castle-atlas"] [data-part="pages"]').getBoundingClientRect())`).then(JSON.parse);
// a hand on the page: the mouse pressed, moved in steps (one a frame), and let go (or a finger on a phone)
async function hand(tab, mobile, from, to, { steps = 16, hold = null, gap = 16 } = {}) {
  const mouse = (type, [x, y]) => tab.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1, pointerType: "mouse" });
  const finger = (type, [x, y]) => tab.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  const at = (t) => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t];
  if (mobile) await finger("touchStart", from);
  else {
    await tab.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: from[0], y: from[1] });
    await mouse("mousePressed", from);
  }
  for (let i = 1; i <= steps; i++) {
    if (mobile) await finger("touchMove", at(i / steps));
    else await mouse("mouseMoved", at(i / steps));
    await pause(gap);
  }
  if (hold) await hold();
  if (mobile) await finger("touchEnd", to);
  else await mouse("mouseReleased", to);
}

async function walk(tab, night) {
  await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
  await tab.evaluate(SEED);
  await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  await until(tab, `window.__walk`, 30000);
  await pause(2500);
}

let red = 0;
const say = (ok, line) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${line}`);
};
const LONG = 50;
const REDUCE = !!process.env.REDUCE;
const calm = (t) => t.long.every((d) => d < LONG);

try {
  for (const [night, w, h, mobile] of [
    [false, 1280, 800, false],
    [true, 1280, 800, false],
    [false, 844, 390, true],
    [true, 844, 390, true],
  ].filter(([night, w]) => !process.env.ONLY || process.env.ONLY === `${night ? "night" : "day"}-${w}`)) {
    const name = `${night ? "night" : "day"}-${w}`;
    const tab = await openTab(w, h, { mobile, reduced: !!process.env.REDUCE });
    if (mobile) await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
    await walk(tab, night);
    await tab.evaluate(WATCH);
    // the cover opens
    await key(tab, "m", "KeyM", 77);
    await pause(560);
    await tab.shoot(`${DIR}${name}-0-cover.png`);
    const opened = (await until(tab, `(${PHASE}) === "open"`, 6000)) && (await until(tab, `document.querySelector('[data-slot="castle-atlas"] [data-page="world"] [data-part="labels"]')`, 8000));
    let t = await took(tab);
    say(opened && (await tab.evaluate(SHOWN)) === "world" && calm(t), `${name} the cover opens on the whole map: ${await tab.evaluate(SHOWN)}; long tasks ${JSON.stringify(t.long)}, worst frame ${t.worst} ms`);
    const all = mobile ? 3 : 2;
    const built = await until(tab, `document.querySelectorAll('[data-slot="castle-atlas"] [data-part="pages"] > [data-part="spread"]').length === ${all}`, 8000);
    await pause(700);
    t = await took(tab);
    say(built, `${name} the other spreads built beforehand (${all}); long tasks while building ${JSON.stringify(t.long)}`);
    const fog = await tab.evaluate(`!!document.querySelector('[data-slot="castle-atlas"] [data-spread="world"] [data-part="fog-body"]')`);
    say(fog, `${name} the fog lies over what is not explored: ${fog}`);
    await tab.shoot(`${DIR}${name}-1-world.png`);
    const b = await box(tab);
    // a press on the map away from the beacons does nothing
    const before = await tab.evaluate(SHOWN);
    await tab.send("Input.dispatchMouseEvent", { type: "mousePressed", x: b.x + b.width * 0.3, y: b.y + b.height * 0.5, button: "left", buttons: 1, clickCount: 1 });
    await tab.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: b.x + b.width * 0.3, y: b.y + b.height * 0.5, button: "left", buttons: 0, clickCount: 1 });
    await pause(500);
    say((await tab.evaluate(SHOWN)) === before && !(await tab.evaluate(TURNING)) && (await tab.evaluate(PHASE)) === "open", `${name} a press on the map turns nothing and takes nowhere`);
    await took(tab);
    // the corner taken and let go before the middle: the leaf falls back
    const corner = [b.x + b.width - 10, b.y + b.height - 10];
    const near = [b.x + b.width - (mobile ? b.width : b.width / 2) * 0.55, b.y + b.height - 70];
    await hand(tab, mobile, corner, near, {
      steps: 14,
      hold: async () => {
        await pause(60);
        await tab.shoot(`${DIR}${name}-2-bend.png`);
      },
    });
    await until(tab, `!(${TURNING})`, 3000);
    await pause(200);
    t = await took(tab);
    say((await tab.evaluate(SHOWN)) === "world" && calm(t), `${name} the corner let go before the middle: falls back to ${await tab.evaluate(SHOWN)}; long tasks ${JSON.stringify(t.long)}, worst frame ${t.worst} ms, slow ${t.slow}/${t.frames}`);
    // taken again and taken past the middle (on a phone a swipe from the middle of the page): it turns over
    const nextAt = mobile ? "village" : "detail";
    if (mobile) await hand(tab, true, [b.x + b.width * 0.7, b.y + b.height * 0.6], [b.x + b.width * 0.25, b.y + b.height * 0.62], { steps: 10 });
    else await hand(tab, false, corner, [b.x + b.width * 0.18, b.y + b.height - 40], { steps: 22 });
    await until(tab, `!(${TURNING})`, 3000);
    await pause(250);
    t = await took(tab);
    say((await tab.evaluate(SHOWN)) === nextAt && calm(t), `${name} ${mobile ? "a swipe to the left" : "the corner past the middle"}: turns over to ${await tab.evaluate(SHOWN)}; long tasks ${JSON.stringify(t.long)}, worst frame ${t.worst} ms, slow ${t.slow}/${t.frames}`);
    await tab.shoot(`${DIR}${name}-3-${nextAt}.png`);
    // back: the left corner (a phone: a swipe to the right)
    if (mobile) await hand(tab, true, [b.x + b.width * 0.25, b.y + b.height * 0.6], [b.x + b.width * 0.8, b.y + b.height * 0.6], { steps: 10 });
    else await hand(tab, false, [b.x + 10, b.y + b.height - 10], [b.x + b.width * 0.85, b.y + b.height - 40], { steps: 22 });
    await until(tab, `!(${TURNING})`, 3000);
    await pause(250);
    t = await took(tab);
    say((await tab.evaluate(SHOWN)) === "world" && calm(t), `${name} turned back: ${await tab.evaluate(SHOWN)}; long tasks ${JSON.stringify(t.long)}, worst frame ${t.worst} ms`);
    // the tab of the castle: the book runs its leaves to it (on a phone two leaves); the middle is shot
    await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-tab="castle"]').click(); "ok"`);
    await pause(mobile ? 200 : 330);
    await tab.shoot(`${DIR}${name}-4-tab-mid.png`);
    await until(tab, `(${SHOWN}) === "${mobile ? "castle" : "detail"}" && !(${TURNING})`, 4000);
    await pause(300);
    t = await took(tab);
    say((await tab.evaluate(SHOWN)) === (mobile ? "castle" : "detail") && calm(t), `${name} the tab of the castle: ${await tab.evaluate(SHOWN)}; long tasks ${JSON.stringify(t.long)}, worst frame ${t.worst} ms`);
    await tab.shoot(`${DIR}${name}-5-castle.png`);
    if (mobile) {
      await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-tab="village"]').click(); "ok"`);
      await until(tab, `(${SHOWN}) === "village" && !(${TURNING})`, 4000);
      await pause(300);
      await tab.shoot(`${DIR}${name}-6-village.png`);
      say((await tab.evaluate(SHOWN)) === "village", `${name} the tab of the village: ${await tab.evaluate(SHOWN)}`);
    }
    // the arrows: left back to the whole map, right on
    await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-part="atlas"]').focus(); "ok"`);
    await key(tab, "Home", "Home", 36);
    await until(tab, `(${SHOWN}) === "world" && !(${TURNING})`, 5000);
    await key(tab, "ArrowRight", "ArrowRight", 39);
    await pause(320);
    await tab.shoot(`${DIR}${name}-7-arrow-mid.png`);
    await until(tab, `!(${TURNING})`, 3000);
    await pause(300);
    const right = await tab.evaluate(SHOWN);
    // the focus on a beacon of the page shown (as after Tab): the arrow still turns the book
    const onBeacon = await tab.evaluate(`(() => { const b = document.querySelector('[data-slot="castle-atlas"] [data-part="pages"] > [data-part="spread"]:not([data-asleep]) [data-beacon]'); b?.focus(); return !!b && document.activeElement === b; })()`);
    await key(tab, "ArrowLeft", "ArrowLeft", 37);
    await pause(100);
    await until(tab, `!(${TURNING})`, 3000);
    await pause(300);
    t = await took(tab);
    say(right === nextAt && (await tab.evaluate(SHOWN)) === "world" && calm(t), `${name} arrow right → ${right}, left (focus on a beacon: ${onBeacon}) → ${await tab.evaluate(SHOWN)}; long tasks ${JSON.stringify(t.long)}; focus ${await tab.evaluate(`document.activeElement?.outerHTML.slice(0, 60)`)}`);
    // the cover shuts, and the book opens again on the whole map
    await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-part="close"]')?.click(); "ok"`);
    await pause(450);
    await tab.shoot(`${DIR}${name}-8-shutting.png`);
    const gone = await until(tab, `!(${A})`, 5000);
    await pause(800);
    await took(tab);
    await key(tab, "m", "KeyM", 77);
    await until(tab, `(${PHASE}) === "open"`, 6000);
    await until(tab, `document.querySelector('[data-slot="castle-atlas"] [data-page="world"] [data-part="labels"]')`, 8000);
    t = await took(tab);
    say(gone && (await tab.evaluate(SHOWN)) === "world" && calm(t), `${name} shut and opened again on: ${await tab.evaluate(SHOWN)}; long tasks ${JSON.stringify(t.long)}`);
    // the key of the map shuts the book the same way, by its cover
    await pause(600);
    await key(tab, "m", "KeyM", 77);
    await pause(300);
    const midShut = await tab.evaluate(`(${PHASE})`);
    await tab.shoot(`${DIR}${name}-9-key-shutting.png`);
    const keyGone = await until(tab, `!(${A})`, 5000);
    say((REDUCE ? midShut === "gone" : midShut === "closing") && keyGone, `${name} the key M shuts it${REDUCE ? " at once" : " by the cover"}: ${midShut}, then gone ${keyGone}`);
    // the opening and the shutting seen on the way (shots cost time, so nothing is measured here)
    // every animation of the book is held and set to the moment shot (a shot takes longer than a frame, so the book is not shot running); what the book does by its own
    // timers at a moment (the cover over the left side, the dust) is set by hand the same way
    if (!REDUCE) {
      const hold = (lidOver, dustAt) => `(async (t) => {
        const anims = document.getAnimations().filter((a) => a.effect?.target?.closest?.('[data-slot="castle-atlas"][data-part="layer"]'));
        const book = document.querySelector('[data-slot="castle-atlas"] [data-part="book"]');
        book?.toggleAttribute("data-lid-over", ${lidOver});
        ${dustAt ? `book?.toggleAttribute("data-dust", t >= ${dustAt});` : ""}
        await new Promise((r) => requestAnimationFrame(r));
        for (const a of document.getAnimations().filter((a) => a.effect?.target?.closest?.('[data-slot="castle-atlas"][data-part="layer"]'))) {
          a.pause();
          const dust = !!a.effect?.target?.closest?.('[data-part="dust"]');
          a.currentTime = dust ? Math.max(0, t - ${dustAt || 0}) : t;
        }
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        return anims.length;
      })`;
      const OPEN_OVER = 340 + 700 * 0.74;
      await pause(600);
      await key(tab, "m", "KeyM", 77);
      await until(tab, `(${PHASE}) === "opening"`, 3000);
      for (const ms of [60, 200, 330, 470, 620, 760, 900, 1000, 1120, 1250, 1400, 1550]) {
        await tab.evaluate(`${hold(`t >= ${OPEN_OVER}`, 0)}(${ms})`);
        await tab.shoot(`${DIR}${name}-open-${String(ms).padStart(4, "0")}.png`);
      }
      await tab.evaluate(`document.getAnimations().forEach((a) => a.playState === "paused" && a.play()); "ok"`);
      await until(tab, `(${PHASE}) === "open"`, 6000);
      await pause(1500);
      await tab.shoot(`${DIR}${name}-open-done.png`);
      await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-part="close"]')?.click(); "ok"`);
      await until(tab, `(${PHASE}) === "closing"`, 3000);
      const SHUT_OVER = 260 + 620 * 0.55,
        SLAM = 260 + 620 * 0.86;
      for (const ms of [150, 330, 500, 650, 760, 800, 860, 960, 1100, 1250]) {
        await tab.evaluate(`${hold(`t < ${SHUT_OVER}`, SLAM)}(${ms})`);
        await tab.shoot(`${DIR}${name}-shut-${String(ms).padStart(4, "0")}.png`);
      }
      await tab.evaluate(`document.getAnimations().forEach((a) => a.playState === "paused" && a.play()); "ok"`);
      say(await until(tab, `!(${A})`, 5000), `${name} shot on the way open and shut`);
    }
    const errors = tab.lines.filter((l) => !/Download the React DevTools|\[vite\]|tanstack-router/.test(l));
    say(errors.length === 0, `${name} no errors in the page${errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""}`);
    await tab.close();
  }
} finally {
  clearTimeout(limit);
  await own?.stop();
}
console.log(red ? `RED ${red}` : "all ok");
process.exit(0);
