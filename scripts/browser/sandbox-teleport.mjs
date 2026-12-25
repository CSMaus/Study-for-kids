// the sandbox as a place of the world (.local/sandbox/brief-teleport.md, 24.12.2026), walked live: the atlas's beacon "sandbox" brings the hero to the sign of the sandbox by a passage of
// cubes (and opens no page), the key of action at the sign opens the page, every way out of the page (its round button, its link "to the village", Escape, the browser's "back") brings the
// hero back to the sign, a reload after it keeps the hero there, and the sandbox opened by its address goes to the main menu. for each step: the time from the press to the hero (or the
// page) that can be used, the worst frame, the passage's sounds, a shot. 1280x800 and 844x390, by day and by night, and with less motion; the line of the sign in en, ru, fr, ko at 844.
//   CDP_PORT=9470 node scripts/browser/sandbox-teleport.mjs        (SIZES=1280 or 844; TIMES=day or night; NO_REDUCED=1; NO_LANGS=1)
import { mkdirSync, writeFileSync } from "node:fs";
import { browserOnPort, launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT) || 9470;
process.env.CDP_PORT = String(PORT);
process.env.CASTLE_OUT = "sandbox-teleport";
const { openTab, pause, DIR, limit } = await import("./castle-cdp.mjs");
mkdirSync(DIR, { recursive: true });
limit((Number(process.env.LIMIT_S) || 1500) * 1000, "sandbox-teleport");
const own = (await browserOnPort(PORT)) ? null : await launchBrowser({ port: PORT });

const STATE = `(document.querySelector('[data-slot="game"]')?.getAttribute("data-game-state") ?? "none")`;
const until = async (tab, expression, most = 30000) => {
  for (let waited = 0; waited < most; waited += 150) {
    if (await tab.evaluate(`!!(${expression})`).catch(() => false)) return true;
    await pause(150);
  }
  return false;
};
const lang = (code) => `(async () => { await (await import("/src/i18n.ts")).default.changeLanguage(${JSON.stringify(code)}); return "ok"; })()`;
const SEED = `(async () => {
  const { storeCastle } = await import("/src/lib/castle.ts");
  const { previewState } = await import("/src/castle/state/preview.ts");
  storeCastle(previewState("built"));
  await (await import("/src/i18n.ts")).default.changeLanguage("en");
  return "seeded";
})()`;
const SOUNDS = `(() => ({ ambience: typeof window.__ambience?.soundCounts === "function" ? window.__ambience.soundCounts() : null, page: typeof window.__passageSound === "function" ? window.__passageSound() ?? null : null }))()`;
const travelOf = (s0, s1) => {
  const out = {};
  for (const [k, v] of Object.entries(s1?.called ?? {})) if (k.startsWith("travel.") && v - (s0?.called?.[k] ?? 0)) out[k] = `${v - (s0?.called?.[k] ?? 0)}/${(s1?.played?.[k] ?? 0) - (s0?.played?.[k] ?? 0)}`;
  return out;
};

/** every frame from the press to the moment the hero (or the page) can be used, with the phases and modes of the passage seen on the way */
const REC = `(() => {
  if (window.__st) return "kept";
  const canvas = () => { const all = [...document.querySelectorAll("canvas")].filter((c) => typeof c.__travel === "function"); return all.find((c) => { const t = c.__travel(); return t && t.phase !== "idle"; }) ?? all[all.length - 1] ?? null; };
  const st = (window.__st = { press: 0, ready: 0, frames: [], phases: [], modes: [], began: false, until: null });
  const tick = (now) => {
    if (st.press && !st.ready) {
      st.frames.push(now);
      const t = canvas()?.__travel?.() ?? null;
      const phase = t ? t.phase : "none";
      if (!st.phases.includes(phase)) st.phases.push(phase);
      if (t && t.mode && !st.modes.includes(t.mode)) st.modes.push(t.mode);
      if (phase !== "idle" && phase !== "none") st.began = true;
      if (st.until && st.until(phase) && (st.began || now - st.press > 1500)) st.ready = now;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return "made";
})()`;
const IN_WALK = `(phase) => { const w = window.__walk?.where?.(); return (location.pathname === "/castle" || location.pathname === "/") && w && w.phase === "walk" && ${STATE} === "walk" && (phase === "idle" || phase === "none" || phase === "fire"); }`;
const ON_PAGE = `(phase) => location.pathname === "/sandbox" && !!document.querySelector('[data-page="sandbox"] canvas') && (phase === "idle" || phase === "none")`;
const AT_MENU = `(phase) => (location.pathname === "/castle" || location.pathname === "/") && (${STATE}).startsWith("start")`;

/** a press, timed: `press` is run (an expression, or a function given the tab), and the frames are read once the hero or the page can be used */
async function timed(tab, untilFn, press) {
  const s0 = JSON.parse(await tab.evaluate(`JSON.stringify(${SOUNDS})`));
  await tab.evaluate(REC);
  await tab.evaluate(`(() => { const st = window.__st; st.frames = []; st.phases = []; st.modes = []; st.began = false; st.ready = 0; st.until = ${untilFn}; st.press = performance.now(); return "ok"; })()`);
  if (typeof press === "function") await press(tab);
  else await tab.evaluate(press);
  const done = await until(tab, `window.__st && window.__st.ready > 0`, 20000);
  await pause(800);
  const st = JSON.parse(await tab.evaluate(`JSON.stringify({ press: window.__st?.press ?? 0, ready: window.__st?.ready ?? 0, frames: window.__st?.frames ?? [], phases: window.__st?.phases ?? [], modes: window.__st?.modes ?? [] })`).catch(() => "null"));
  const s1 = JSON.parse(await tab.evaluate(`JSON.stringify(${SOUNDS})`));
  if (!st) return { ready: null, worst: null, over33: null, phases: [], modes: [], sounds: {} };
  const gaps = st.frames.slice(1).map((t, i) => t - st.frames[i]);
  const sounds = { ...travelOf(s0?.ambience, s1?.ambience), ...Object.fromEntries(Object.entries(travelOf(s0?.page, s1?.page)).map(([k, v]) => [`page:${k}`, v])) };
  return { ready: done ? Math.round(st.ready - st.press) : null, worst: Math.round(Math.max(0, ...gaps)), over33: gaps.filter((g) => g > 33).length, frames: st.frames.length, phases: st.phases, modes: st.modes, sounds };
}

const key = async (tab, k, code, vk) => {
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, text: k.length === 1 ? k : undefined });
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk });
};
const click = async (tab) => {
  for (const type of ["mousePressed", "mouseReleased"]) await tab.send("Input.dispatchMouseEvent", { type, x: 2, y: 2, button: "left", clickCount: 1 });
};
const pose = (tab) => tab.evaluate(`JSON.stringify({ path: location.pathname, state: ${STATE}, at: window.__walk?.where?.() ?? null, prompt: document.querySelector('[data-game="sign.prompt"]')?.getAttribute("data-sign") ?? null, promptText: document.querySelector('[data-game="sign.prompt"]')?.textContent ?? null })`).then(JSON.parse);
/** where the hero should stand at the sign (src/lib/sandboxYard.ts, SANDBOX_STAND) */
const STAND = { x: -0.2, z: 37.5, toSign: -Math.PI / 2, fromSign: Math.PI / 2 };
const angle = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const atSign = (p, yaw) => !!p.at && p.at.place === "world" && Math.hypot(p.at.x - STAND.x, p.at.z - STAND.z) < 0.6 && angle(p.at.yaw, yaw) < 0.2;

async function intoWalk(tab, night) {
  await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
  await tab.evaluate(SEED);
  await tab.goto(`/castle${night ? "?night=1" : ""}`, 3000);
  await until(tab, `document.querySelector('[data-slot="game"]') && ${STATE} !== "loading"`);
  await click(tab);
  for (let n = 0; n < 4 && !String(await tab.evaluate(STATE)).startsWith("walk"); n++) {
    await tab.evaluate(`(document.querySelector('[data-game="start.continue"]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"][data-main]') ?? document.querySelector('[data-slot="game-menu"][data-part="item"]'))?.click(); "ok"`);
    await until(tab, `(${STATE}).startsWith("walk")`, 30000);
  }
  await until(tab, `window.__walk && window.__walk.where().phase === "walk"`, 30000);
  await pause(2500);
}

async function atlasBeacon(tab, beacon) {
  await key(tab, "m", "KeyM", 77);
  await until(tab, `document.querySelector('[data-slot="castle-atlas"] [data-part="layer"]')?.getAttribute("data-phase") === "open"`, 15000);
  await tab.evaluate(`document.querySelector('[data-slot="castle-atlas"] [data-tab="village"]')?.click(); "ok"`);
  return until(tab, `!document.querySelector('[data-slot="castle-atlas"] [data-part="pages"][data-turning]') && document.querySelector('[data-slot="castle-atlas"] [data-spread]:not([inert]) [data-page="village"] [data-beacon="${beacon}"]')`, 15000);
}
const PRESS_BEACON = (beacon) => `document.querySelector('[data-slot="castle-atlas"] [data-spread]:not([inert]) [data-page="village"] [data-beacon="${beacon}"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true }))`;

/** the ways out of the page of the sandbox */
const EXITS = {
  home: { title: "круглая кнопка в углу", press: `document.querySelector('[data-game="home"]')?.click()` },
  link: { title: "«В деревню» (вкладка «Строить»)", press: async (tab) => tab.evaluate(`document.querySelector('[data-game="back"]')?.click(); "ok"`), before: `(() => { const t = [...document.querySelectorAll('[role="tab"]')].find((x) => x.getAttribute("data-state") !== "active" && /build|строить|constru|짓/i.test((x.id || "") + x.textContent)) ?? [...document.querySelectorAll('[role="tab"]')][1]; t?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); t?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); t?.click(); return t ? "tab" : "no tab"; })()` },
  esc: { title: "Esc", press: async (tab) => key(tab, "Escape", "Escape", 27) },
  back: { title: "кнопка браузера «назад»", press: async (tab) => { const h = await tab.send("Page.getNavigationHistory"); const { currentIndex, entries } = h.result; await tab.send("Page.navigateToHistoryEntry", { entryId: entries[currentIndex - 1].id }); } },
};

const rows = [];
const log = (row) => {
  rows.push(row);
  console.log(`${row.run} ${row.step}: ${row.ok ? "ok " : "BAD"} ready ${row.ready ?? "-"} ms, worst ${row.worst ?? "-"} ms, >33 ${row.over33 ?? "-"}, modes ${JSON.stringify(row.modes ?? [])}, sounds ${JSON.stringify(row.sounds ?? {})}${row.note ? `, ${row.note}` : ""}`);
  writeFileSync(`${DIR}results.json`, JSON.stringify(rows, null, 2));
};

try {
  const sizes = [[1280, 800, false], [844, 390, true]].filter(([w]) => !process.env.SIZES || process.env.SIZES.split(",").includes(String(w)));
  const times = ["day", "night"].filter((t) => !process.env.TIMES || process.env.TIMES.split(",").includes(t));
  const runs = [];
  for (const [w, h, mobile] of sizes) for (const time of times) runs.push({ w, h, mobile, time, reduced: false });
  if (!process.env.NO_REDUCED) for (const [w, h, mobile] of sizes) runs.push({ w, h, mobile, time: "day", reduced: true });
  for (const r of runs) {
    const run = `${r.w}-${r.time}${r.reduced ? "-still" : ""}`;
    const tab = await openTab(r.w, r.h, { mobile: r.mobile, reduced: r.reduced });
    await intoWalk(tab, r.time === "night");
    // the hero somewhere else first: the square
    await tab.evaluate(`window.__goPlace("village"); "ok"`);
    await until(tab, `window.__walk?.where?.().phase === "walk" && ${STATE} === "walk"`, 20000);
    await pause(2500);

    // 1. the atlas's beacon "sandbox": a passage of cubes to the sign, no page
    let ok = await atlasBeacon(tab, "to-sandbox");
    let t = ok ? await timed(tab, IN_WALK, PRESS_BEACON("to-sandbox")) : { note: "the atlas did not open" };
    await pause(600);
    let p = await pose(tab);
    await tab.shoot(`${DIR}${run}-1-atlas.png`);
    log({ run, step: "atlas-sandbox", ...t, ok: p.path !== "/sandbox" && atSign(p, STAND.toSign) && p.prompt === "sandbox", pose: p, note: `path ${p.path}, at ${p.at ? `${p.at.x.toFixed(2)},${p.at.z.toFixed(2)} yaw ${p.at.yaw.toFixed(2)}` : "-"}, prompt ${p.prompt} «${p.promptText}»` });

    // the line of the sign in the four languages, at 844 by day
    if (r.w === 844 && r.time === "day" && !r.reduced && !process.env.NO_LANGS) {
      for (const code of ["en", "ru", "fr", "ko"]) {
        await tab.evaluate(lang(code));
        await pause(700);
        const q = await pose(tab);
        await tab.shoot(`${DIR}prompt-844-${code}.png`);
        const box = JSON.parse(await tab.evaluate(`JSON.stringify((() => { const b = document.querySelector('[data-game="sign.prompt"]'); if (!b) return null; const r = b.getBoundingClientRect(); const fs = Math.min(...[...b.querySelectorAll("*"), b].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize))); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, font: fs, over: b.scrollWidth > b.clientWidth + 1 }; })())`));
        log({ run, step: `prompt-${code}`, ok: q.prompt === "sandbox" && !!box?.inside && !box?.over, note: `«${q.promptText}» box ${JSON.stringify(box)}` });
      }
      await tab.evaluate(lang("en"));
      await pause(500);
    }

    // 2. the key of action at the sign: the page of the sandbox
    t = await timed(tab, ON_PAGE, async (x) => key(x, "f", "KeyF", 70));
    await pause(1200);
    p = await pose(tab);
    await tab.shoot(`${DIR}${run}-2-sign-f.png`);
    log({ run, step: "sign-f", ...t, ok: p.path === "/sandbox", note: `path ${p.path}` });

    // 3. every way out: back into the walk, the hero at the sign looking away from it; then the key of action opens the page again for the next
    const exits = r.reduced ? ["home", "back"] : Object.keys(EXITS);
    for (const [n, id] of exits.entries()) {
      if (n > 0) {
        await until(tab, `document.querySelector('[data-game="sign.prompt"]')`, 5000);
        await key(tab, "f", "KeyF", 70);
        await until(tab, `location.pathname === "/sandbox" && document.querySelector('[data-page="sandbox"] canvas')`, 15000);
        await pause(2500);
      }
      const exit = EXITS[id];
      if (exit.before) {
        await tab.evaluate(exit.before);
        await until(tab, `document.querySelector('[data-game="back"]')`, 5000);
        await pause(500);
      }
      const hasLink = await tab.evaluate(`!!document.querySelector('[data-game="back"]')`);
      t = await timed(tab, IN_WALK, exit.press);
      await pause(600);
      p = await pose(tab);
      await tab.shoot(`${DIR}${run}-3-out-${id}.png`);
      log({ run, step: `out-${id}`, ...t, ok: (p.path === "/castle" || p.path === "/") && p.state === "walk" && atSign(p, STAND.fromSign), note: `${exit.title}; path ${p.path} state ${p.state}, at ${p.at ? `${p.at.x.toFixed(2)},${p.at.z.toFixed(2)} yaw ${p.at.yaw.toFixed(2)}` : "-"}, prompt ${p.prompt}${id === "link" ? `, link there ${hasLink}` : ""}` });
    }

    // 4. a reload after the way out: the hero at the sandbox
    await pause(2000);
    await tab.goto(`/castle${r.time === "night" ? "?night=1" : ""}`, 3000);
    await until(tab, `(${STATE}).startsWith("start") && document.querySelector('[data-game="start.continue"]')`, 30000);
    await click(tab);
    t = await timed(tab, IN_WALK, `document.querySelector('[data-game="start.continue"]')?.click()`);
    await pause(1500);
    p = await pose(tab);
    await tab.shoot(`${DIR}${run}-4-reload.png`);
    log({ run, step: "reload", ...t, ok: atSign(p, STAND.fromSign), note: `at ${p.at ? `${p.at.x.toFixed(2)},${p.at.z.toFixed(2)} yaw ${p.at.yaw.toFixed(2)}` : "-"}` });

    // 5. the sandbox by its address: every way out to the main menu
    for (const id of r.reduced ? ["home"] : ["home", "link", "esc"]) {
      await tab.goto(`/sandbox${r.time === "night" ? "?night=1" : ""}`, 3000);
      await until(tab, `document.querySelector('[data-page="sandbox"] canvas')`, 15000);
      await pause(1500);
      const exit = EXITS[id];
      if (exit.before) {
        await tab.evaluate(exit.before);
        await until(tab, `document.querySelector('[data-game="back"]')`, 5000);
      }
      t = await timed(tab, AT_MENU, exit.press);
      await pause(1500);
      p = await pose(tab);
      await tab.shoot(`${DIR}${run}-5-address-${id}.png`);
      log({ run, step: `address-${id}`, ...t, ok: (p.path === "/castle" || p.path === "/") && String(p.state).startsWith("start"), note: `${exit.title}; path ${p.path} state ${p.state}` });
    }
    console.log(`    console: ${[...new Set(tab.lines)].filter((l) => !/tanstack/i.test(l)).slice(0, 6).join(" | ") || "clean"}`);
    await tab.close();
  }
} finally {
  writeFileSync(`${DIR}results.json`, JSON.stringify(rows, null, 2));
  await own?.stop();
}
const bad = rows.filter((r) => !r.ok);
console.log(`${rows.length - bad.length}/${rows.length} ok${bad.length ? `; BAD: ${bad.map((r) => `${r.run} ${r.step}`).join(", ")}` : ""}`);
process.exit(0);
