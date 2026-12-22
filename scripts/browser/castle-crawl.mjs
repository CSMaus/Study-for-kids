// the crawler of the castle game (docs/story-pack-k2-cas-fix/05-AUDIT.md, layer 2). one command, no tokens:
//   npm run crawl:castle            the whole crawl: the computer and the phone (a narrow landscape screen, touches), at once, each in a tab of its own
//   CRAWL_DEVICE=desktop|phone      one device only
//   CRAWL_OBJECTS=all               every object the map names is tried (with one device: both do not fit in the limit); without it, the chest and the first seat of a room
//   CRAWL_UNTIL=<state id>          stops the tour after this state (for the one who writes a task)
//   CRAWL_START=<state id>          begins the tour at this state, come to by the nearest way from the root (with CRAWL_UNTIL: a short run about a few states)
//   CRAWL_NIGHT=1                   the same crawl by night (the acceptance's way 10): shots in shots/crawl/<device>-night/, the report in shots/crawl/report-night.txt
// it reads the map of states (docs/KIDS-CASTLE-STATES.json), goes into every state by the ways of `enter`, out by the ways of `exit`, as a player does (keys, mouse, touches; never a command that
// moves the hero), checks the points of the baseline marked "С" (docs/story-pack-k2-cas-fix/03-BASELINE.md), takes the time of a frame in every place, reloads the page in the middle of the way.
// what the game does not have is written "нет в сборке" and never stops the crawl: a task adds data to the map (the selectors of `ui`, the expressions of `debug`, states, ways) and the checks begin to pass.
// out: shots/crawl/report.txt (a line a state, a line a point of the baseline), shots/crawl/<device>/<state>.jpg (one overview a state), shots/crawl/fail/*.jpg (where it did not match).
// it starts the dev server (1273) and the headless browser (9391) itself when they are not there, and stops what it started; a server or a browser that was there before is used and left.
// the whole run has a limit of 8 minutes.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { browserOnPort, launchBrowser } from "./browser.mjs";
import { PORT, SITE, openTab, pause } from "./castle-cdp.mjs";
// CRAWL_LAYOUT=1|narrow|wide: the crawler only brings the page into every state, and the check of the layout (castle-layout.mjs; 30-GAME-SCREEN.md, sections 9 and 11) looks at it at every size of the
// window and in every language; the report goes to shots/crawl/report-layout.txt and the report of the crawl itself is not written
import { LAYOUT, layoutTour, writeLayoutReport } from "./castle-layout.mjs";

const ROOT = new URL("../../", import.meta.url).pathname;
const OUT = join(ROOT, "shots/crawl");
const MAP_FILE = join(ROOT, "docs/KIDS-CASTLE-STATES.json");
const BASELINE_FILE = join(ROOT, "docs/story-pack-k2-cas-fix/03-BASELINE.md");
/** CRAWL_NIGHT=1: the same crawl by night (the acceptance's way 10): the time is put to the night and stopped before the tour, the shots go to shots/crawl/<device>-night/, the report to report-night.txt */
const NIGHT = process.env.CRAWL_NIGHT === "1";
/** CRAWL_TAG=<word>: the report goes to report-<word>.txt, so two tasks that crawl one after another do not write over each other's report */
const TAG = (process.env.CRAWL_TAG ?? "").replace(/[^\w-]+/g, "");
const REPORT = join(OUT, `report${NIGHT ? "-night" : ""}${TAG ? `-${TAG}` : ""}.txt`);
const TOTAL = 470000;
const started = Date.now();
const left = () => TOTAL - (Date.now() - started);
const ONLY = process.env.CRAWL_DEVICE ?? "";
const UNTIL = process.env.CRAWL_UNTIL ?? "";
const START = process.env.CRAWL_START ?? "";
const DEVICES = [
  { id: "desktop", name: "компьютер", width: 1280, height: 800, mobile: false },
  { id: "phone", name: "телефон", width: 844, height: 390, mobile: true },
].filter((d) => !ONLY || d.id === ONLY);

/** the same server by its number: a site of its own for the browser, so the second device keeps a record of its own */
const SECOND_SITE = "http://[::1]:1273";
const broke = [];
const PASS = "прошёл";
const FAIL = "не прошёл";
const ABSENT = "нет в сборке";
const SKIP = "не проверено";
const NA = "не относится";

for (const d of ["", "desktop", "phone", "fail", ...(NIGHT ? ["desktop-night", "phone-night"] : [])]) mkdirSync(join(OUT, d), { recursive: true });
const map = JSON.parse(readFileSync(MAP_FILE, "utf8"));
const states = map.states;
const byId = new Map(states.map((s) => [s.id, s]));

/* ---------- the server and the browser: started here when they are not there, and only then stopped here ---------- */
const mine = [];
const answers = async (url) => {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(1500) })).ok;
  } catch {
    return false;
  }
};
async function waitFor(url, ms) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; ) {
    if (await answers(url)) return true;
    await pause(300);
  }
  return false;
}
const setup = { server: "", browser: "", gpu: "" };
async function startServer() {
  if (await answers(SITE)) {
    setup.server = "сервер разработки уже работал на 1273, взят как есть и не остановлен";
    return;
  }
  if (!existsSync(join(ROOT, "ui-kit/src/theme.css"))) spawnSync("npm", ["run", "theme"], { cwd: ROOT, stdio: "ignore" });
  const child = spawn(process.execPath, [join(ROOT, "node_modules/vite/bin/vite.js"), "--port", "1273", "--strictPort"], { cwd: ROOT, stdio: "ignore" });
  mine.push(child);
  if (!(await waitFor(SITE, 40000))) throw new Error("сервер разработки не ответил на 1273 за 40 с");
  setup.server = "сервер разработки запущен обходчиком и остановлен им";
}
/** the browser the crawler starts: only the headless shell (a browser with no window). a full browser is never started: CRAWL_CHROME is taken only when it names a headless shell, and there is no other path to fall back on */
// the start itself, its keys (the mock keychain) and the profile of one run that is taken away at the end live in one place for all the scripts: scripts/browser/browser.mjs
let myBrowser = null;
async function startBrowser() {
  const there = await browserOnPort(PORT);
  if (there) {
    // a browser with a window on the port is not taken: it may ask the system for the keychain (30-GAME-SCREEN.md, section 1)
    if (!there.headless) throw new Error(`на 9391 работает браузер с окном (${there.name}): обходчик работает только с chrome-headless-shell`);
    setup.browser = "отладочный браузер уже работал на 9391, взят как есть и не остановлен";
    return;
  }
  myBrowser = await launchBrowser({ port: PORT });
  setup.browser = `безголовый браузер запущен обходчиком и остановлен им (${myBrowser.file.split("/").pop()}, профиль этого запуска убран)`;
}
async function stopMine() {
  // the browser first (its profile of this run goes with it), then the server
  if (myBrowser) await myBrowser.stop();
  myBrowser = null;
  for (const child of mine.splice(0).reverse()) {
    if (child.exitCode !== null) continue;
    child.kill("SIGTERM");
    for (let n = 0; n < 20 && child.exitCode === null; n++) await pause(100);
    if (child.exitCode === null) child.kill("SIGKILL");
  }
}

/* ---------- what is written down ---------- */
/** the lines of the states: `rows[state][device]` is a list of short pieces */
const rows = new Map();
const row = (state, device, piece) => {
  if (!rows.has(state)) rows.set(state, {});
  const list = (rows.get(state)[device] ??= []);
  if (!list.includes(piece)) list.push(piece);
};
/** the points of the baseline: `points[id][device] = { s, note }`; a worse answer is not written over by a better one */
const points = new Map();
const RANK = { [FAIL]: 4, [PASS]: 3, [ABSENT]: 2, [SKIP]: 1, [NA]: 0 };
function point(id, device, s, note = "") {
  if (!points.has(id)) points.set(id, {});
  const was = points.get(id)[device];
  if (was && RANK[was.s] > RANK[s]) return;
  points.get(id)[device] = { s, note: was && was.s === s && was.note ? was.note : note };
}
const findings = [];
const finding = (level, where, should, is, how, ref) => {
  const line = `[${level}] ${where} | ${should} | ${is} | ${how} | ${ref}`;
  if (!findings.includes(line)) findings.push(line);
};
const measures = [];
const shots = [];
/** the words of the first hint on the computer, to hold the phone's against */
let hintText = null;
const log = (...a) => console.log(`[${((Date.now() - started) / 1000).toFixed(0).padStart(3)} с]`, ...a);

/* ---------- one device ---------- */
const KEYS = {
  KeyW: ["w", "ц", 87], KeyA: ["a", "ф", 65], KeyS: ["s", "ы", 83], KeyD: ["d", "в", 68], KeyF: ["f", "а", 70], KeyG: ["g", "п", 71], KeyV: ["v", "м", 86], KeyQ: ["q", "й", 81], KeyE: ["e", "у", 69],
  Space: [" ", " ", 32], Escape: ["Escape", "Escape", 27], ShiftLeft: ["Shift", "Shift", 16], Enter: ["Enter", "Enter", 13],
  ArrowUp: ["ArrowUp", "ArrowUp", 38], ArrowDown: ["ArrowDown", "ArrowDown", 40], ArrowLeft: ["ArrowLeft", "ArrowLeft", 37], ArrowRight: ["ArrowRight", "ArrowRight", 39],
};

/** the record of lessons a player has after the first lesson: with it in the browser every write of the store joins it again, and a write that then draws the page again (the place of the hero is kept every 1.5 s of the walk) shows as long frames of the walk; without it the crawler does not see that class (T8-DIAGNOSIS.md, section 2) */
const LESSONS_SEED = { version: 1, open: {}, done: { "addition/lesson": { form: "lesson", seed: 7, day: "2026-12-01", examples: [{ key: "a", hinted: false }] } } };

/** what the page gets before its own code: the record of the castle and of the lessons (once a run), and the helper the crawler asks */
function pageScript(runId, seed) {
  return `(() => {
    try {
      if (localStorage.getItem("__crawl_run") !== ${JSON.stringify(runId)}) {
        localStorage.clear();
        localStorage.setItem("__crawl_run", ${JSON.stringify(runId)});
        localStorage.setItem("kids_state", JSON.stringify({ version: 1, settings: { lang: "ru", reducedMotion: null }, progress: { castle: ${JSON.stringify(seed)}, lessons: ${JSON.stringify(LESSONS_SEED)} } }));
      }
    } catch (e) { /* no storage */ }
    const UI = ${JSON.stringify(map.ui)};
    const DBG = ${JSON.stringify(map.debug)};
    const audio = { made: 0 };
    for (const name of ["AudioContext", "webkitAudioContext"]) {
      const Was = window[name];
      if (!Was) continue;
      window[name] = function (...a) { audio.made++; return new Was(...a); };
      window[name].prototype = Was.prototype;
    }
    const sel = (name, id) => { const s = UI[name]; return s ? s.split("{id}").join(id ?? "") : null; };
    // of the elements a selector finds, the first that has a box (a page may hold the same link twice, one of them for another width of the screen)
    const q = (name, id) => { const s = sel(name, id); try { if (!s) return null; const all = [...document.querySelectorAll(s)]; return all.find((el) => el.getClientRects().length > 0) ?? all[0] ?? null; } catch (e) { return null; } };
    const box = (name, id) => {
      const el = q(name, id);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const top = document.elementFromPoint(x, y);
      const st = getComputedStyle(el);
      // when the middle of the thing is under another or cut off, a point of it that can still be pressed is looked for (a button squeezed to a strip by its panel)
      let part = null;
      for (const fy of [0.5, 0.2, 0.8, 0.08, 0.92]) for (const fx of [0.5, 0.2, 0.8]) {
        const px = r.left + r.width * fx, py = r.top + r.height * fy;
        const hit = px >= 0 && py >= 0 && px <= innerWidth && py <= innerHeight ? document.elementFromPoint(px, py) : null;
        if (!part && hit && (hit === el || el.contains(hit))) part = { x: px, y: py };
      }
      return { part, x, y, w: Math.round(r.width), h: Math.round(r.height), shown: r.width > 0 && r.height > 0 && st.visibility !== "hidden" && st.display !== "none",
        inView: x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight, onTop: !!top && (top === el || el.contains(top)),
        text: (el.textContent || "").trim().slice(0, 160), disabled: el.disabled === true || el.getAttribute("aria-disabled") === "true" };
    };
    const vis = (name, id) => { const b = box(name, id); return !!b && b.shown && b.inView; };
    const attr = (name, a, id) => { const el = q(name, id); return el ? el.getAttribute(a) : null; };
    const dbg = (name, ...a) => { const e = DBG[name]; if (!e) return null; try { return (new Function("a", "C", "return (" + e + ")"))(a, window.__crawl) ?? null; } catch (err) { return null; } };
    const hero = () => dbg("hero");
    const is = (expr) => { try { const C = window.__crawl; return !!(new Function("C", "h", "return (" + expr + ")"))(C, hero()); } catch (err) { return false; } };
    // the counters of the game (the events of the bus, the sounds asked for, played and silent) begin again when the page is opened again or the game is left and come back to: what was
    // counted before is kept here (in the tab's own store, across reloads), so the checks of the sound see the whole crawl and not its last page
    const PARTS = ["events", "called", "played", "silent"];
    const sumOf = (o) => Object.values(o || {}).reduce((x, y) => x + (typeof y === "number" ? y : 0), 0);
    const addInto = (into, from) => { for (const [k, v] of Object.entries(from || {})) if (typeof v === "number") into[k] = (into[k] || 0) + v; return into; };
    let kept = {};
    try { kept = JSON.parse(sessionStorage.getItem("__crawl_totals") || "{}"); } catch (e) { kept = {}; }
    let lastCounts = {};
    const liveCounts = () => { const g = dbg("events"); const s = dbg("soundCounts"); return { events: g, called: s && s.called, played: s && s.played, silent: s && s.silent }; };
    const follow = () => {
      const now = liveCounts();
      for (const part of PARTS) {
        const was = lastCounts[part];
        if (was && sumOf(was) > (now[part] ? sumOf(now[part]) : -1)) kept[part] = addInto(kept[part] || {}, was);
        lastCounts[part] = now[part] ? { ...now[part] } : null;
      }
    };
    const totals = () => { follow(); return Object.fromEntries(PARTS.map((part) => [part, addInto({ ...(kept[part] || {}) }, lastCounts[part])])); };
    setInterval(follow, 400);
    addEventListener("pagehide", () => { try { sessionStorage.setItem("__crawl_totals", JSON.stringify(totals())); } catch (e) { /* no storage */ } });
    window.__crawl = { has: (name) => !!UI[name], q, box, vis, attr, dbg, hero, is, audio, totals, reveal: (name, id) => { const el = q(name, id); if (el) el.scrollIntoView({ block: "center", inline: "center" }); return !!el; } };
  })()`;
}

async function runDevice(device, seed, full) {
  const dev = device.id;
  const tab = await openTab(device.width, device.height, { mobile: device.mobile });
  // the two devices run at once, each in a tab of its own: each tab is told that it has the focus, as a tab that is looked at has
  await tab.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  const site = device.site;
  const runId = `${started}-${dev}`;
  if (device.mobile) await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: pageScript(runId, seed) });
  const ev = async (expr) => JSON.parse((await tab.evaluate(`JSON.stringify((${expr}) ?? null)`)) ?? "null");
  const hasUi = (name) => !!map.ui[name];
  const hasDbg = (name) => !!map.debug[name];
  const vis = (name, id) => (hasUi(name) ? ev(`__crawl.vis(${JSON.stringify(name)}, ${JSON.stringify(id ?? null)})`) : false);
  const box = (name, id) => (hasUi(name) ? ev(`__crawl.box(${JSON.stringify(name)}, ${JSON.stringify(id ?? null)})`) : null);
  const dbg = (name, ...a) => (hasDbg(name) ? ev(`__crawl.dbg(${JSON.stringify(name)}, ...${JSON.stringify(a)})`) : null);
  const hero = () => ev(`__crawl.hero()`);
  const isIn = (state) => ev(`__crawl.is(${JSON.stringify(state.is ?? "false")})`);
  const shoot = async (name) => {
    // by night the shots of the device lie in a folder of their own, beside the day's
    const file = NIGHT && name.startsWith(`${dev}/`) ? `${dev}-night/${name.slice(dev.length + 1)}` : name;
    const s = await tab.send("Page.captureScreenshot", { format: "jpeg", quality: 70 });
    writeFileSync(join(OUT, file), Buffer.from(s.result.data, "base64"));
    shots.push(`shots/crawl/${file}`);
  };
  /** how light the screen is now, from a shot of it made small: the mean lightness (0 to 255) and the share of points that are not dark, in percent; null when the shot could not be read */
  const luma = async () => {
    try {
      const s = await tab.send("Page.captureScreenshot", { format: "jpeg", quality: 40 });
      return JSON.parse(await tab.evaluate(`new Promise((done) => { const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); c.width = 64; c.height = 40; const g = c.getContext("2d"); g.drawImage(img, 0, 0, 64, 40); const d = g.getImageData(0, 0, 64, 40).data; let sum = 0, lit = 0; const px = []; for (let i = 0; i < d.length; i += 4) { const y = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; sum += y; px.push(Math.round(y)); if (y > 40) lit++; } done(JSON.stringify({ mean: Math.round(sum / (d.length / 4)), lit: Math.round((lit / (d.length / 4)) * 100), px })); }; img.onerror = () => done("null"); img.src = "data:image/jpeg;base64,${s.result.data}"; })`));
    } catch {
      return null;
    }
  };
  const fail = async (name) => shoot(`fail/${dev}-${name.replace(/[^\w.-]+/g, "_")}.jpg`);

  /* ----- the hands: keys, mouse, touches ----- */
  let russian = false;
  const held = new Set();
  const key = async (type, code) => {
    const k = KEYS[code];
    await tab.send("Input.dispatchKeyEvent", { type, code, key: russian ? k[1] : k[0], windowsVirtualKeyCode: k[2], nativeVirtualKeyCode: k[2], modifiers: held.has("ShiftLeft") ? 8 : 0 });
  };
  const hold = async (want) => {
    for (const code of [...held]) if (!want.has(code)) { held.delete(code); await key("keyUp", code); }
    for (const code of want) if (!held.has(code)) { held.add(code); await key(code === "Escape" || code === "ShiftLeft" ? "rawKeyDown" : "keyDown", code); }
  };
  const tapKey = async (code, ms = 60) => {
    await key(code === "Escape" ? "rawKeyDown" : "keyDown", code);
    await pause(ms);
    await key("keyUp", code);
  };
  const mouse = (type, x, y, extra = {}) => tab.send("Input.dispatchMouseEvent", { type, x, y, button: "none", ...extra });
  const touches = new Map();
  const touch = async (type, id, x, y) => {
    if (type === "touchEnd") touches.delete(id);
    else touches.set(id, { x: Math.round(x), y: Math.round(y), id });
    await tab.send("Input.dispatchTouchEvent", { type, touchPoints: [...touches.values()] });
  };
  /** the things of which only a part could be pressed */
  const partial = [];
  /** presses the thing as a player does: the mouse on a computer, a finger on a phone; the thing is brought into view when a panel hides it, and that is told */
  async function press(name, id) {
    if (!hasUi(name)) return { ok: false, why: `${name}: ${ABSENT}` };
    if (name === "castle.next") {
      // a step of the castle is built by a task now (src/components/CastleTask.tsx): the button stands after the right answer, so the answer is given first, as a child types it (the page of development carries it)
      const solved = await ev(`(() => { const t = document.querySelector('[data-slot="castle-task"][data-answer]'); if (!t || t.dataset.phase === "proof" || t.querySelector('[data-castle="next"]')) return false; const f = t.querySelector('input[name="answer"]'); if (!f) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(f, t.dataset.answer); f.dispatchEvent(new Event("input", { bubbles: true })); f.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); return true; })()`);
      if (solved) await pause(250);
    }
    let b = await box(name, id);
    if (!b || !b.shown) return { ok: false, why: `${name}${id ? ` ${id}` : ""}: на экране нет` };
    let scrolled = false;
    if (!b.inView || !b.onTop) {
      await ev(`__crawl.reveal(${JSON.stringify(name)}, ${JSON.stringify(id ?? null)})`);
      await pause(150);
      b = await box(name, id);
      scrolled = true;
      if (b && (!b.inView || !b.onTop) && b.part) {
        // only a part of it can be pressed: it is pressed there, and that is told as a finding
        b = { ...b, x: b.part.x, y: b.part.y, inView: true, onTop: true };
        if (!partial.includes(name)) partial.push(name);
        if (partial.length === 1) await fail(`cut-${name}`);
      }
      if (!b || !b.inView || !b.onTop) return { ok: false, why: `${name}${id ? ` ${id}` : ""}: закрыто другим или за краем экрана` };
    }
    if (b.disabled) return { ok: false, why: `${name}: выключено` };
    if (device.mobile) {
      await touch("touchStart", 9, b.x, b.y);
      await pause(40);
      await touch("touchEnd", 9);
    } else {
      await mouse("mouseMoved", b.x, b.y);
      await mouse("mousePressed", b.x, b.y, { button: "left", clickCount: 1 });
      await mouse("mouseReleased", b.x, b.y, { button: "left", clickCount: 1 });
    }
    await pause(250);
    return { ok: true, scrolled, box: b };
  }
  /** the look dragged across the picture by `dx` pixels: the mouse with its button down, or a finger on the right half; it also gives the keys back to the picture */
  async function drag(dx, dy = 0, steps = 8, each = 25) {
    const b = await box("walk.surface");
    if (!b) return false;
    const x0 = device.mobile ? b.x + b.w * 0.25 : b.x, y0 = b.y - b.h * 0.1;
    if (device.mobile) await touch("touchStart", 5, x0, y0);
    else { await mouse("mouseMoved", x0, y0); await mouse("mousePressed", x0, y0, { button: "left", clickCount: 1 }); }
    for (let n = 1; n <= steps; n++) {
      const x = x0 + (dx * n) / steps, y = y0 + (dy * n) / steps;
      if (device.mobile) await touch("touchMove", 5, x, y);
      else await mouse("mouseMoved", x, y, { button: "left", buttons: 1 });
      await pause(each);
    }
    if (device.mobile) await touch("touchEnd", 5);
    else await mouse("mouseReleased", x0 + dx, y0 + dy, { button: "left", clickCount: 1 });
    return true;
  }
  /** how often the keys did not reach the game after a button was pressed (the checks that press a button and then a key count it); the crawler never presses the picture to get the keys back */
  let keysLost = 0;
  async function ensureKeys() {}
  /** how many radians a pixel of the mouse or the finger turns the look now: the walk's own measure by the setting of the sensitivity */
  const lookPerPixel = async () => (map.game.lookPerPixel ?? 0.005) * (Number(((await dbg("settings")) ?? {})[map.game.sensitivity?.setting ?? "sensitivity"]) || 1);
  /** the name of the state the game says it is in, or null when the game does not tell */
  const gameState = () => dbg("state");
  const waitGame = async (test, ms = 9000) => {
    for (const t0 = Date.now(); Date.now() - t0 < ms; ) {
      if (test(await gameState())) return true;
      await pause(120);
    }
    return false;
  };
  /** the way of going: `f` forward and `r` to the right, each -1 to 1, as the hero faces; keys on a computer (eight ways), the circle under the thumb on a phone */
  const mover = {
    stickAt: null,
    async set(f, r) {
      if (device.mobile) {
        if (!this.stickAt) {
          const b = await box("walk.stick");
          if (!b || !b.shown) return false;
          this.stickAt = b;
          await touch("touchStart", 1, b.x, b.y);
        }
        const R = (this.stickAt.w / 2) * 0.85;
        await touch("touchMove", 1, this.stickAt.x + r * R, this.stickAt.y - f * R);
        return true;
      }
      if (held.size === 0) await ensureKeys();
      const want = new Set(held.has("ShiftLeft") ? ["ShiftLeft"] : []);
      const a = Math.round(Math.atan2(r, f) / (Math.PI / 4));
      if (Math.abs(a) <= 1) want.add("KeyW");
      if (Math.abs(a) >= 3) want.add("KeyS");
      if (a >= 1 && a <= 3) want.add("KeyD");
      if (a <= -1 && a >= -3) want.add("KeyA");
      await hold(want);
      return true;
    },
    async stop() {
      if (device.mobile) {
        if (this.stickAt) await touch("touchEnd", 1);
        this.stickAt = null;
      } else await hold(new Set());
    },
  };

  /* ----- walking: by the way the game's own grid gives, steered by where the hero is ----- */
  let climbed = false;
  let stairFrom = null;
  async function goTo(x, z, { until = null, radius = 0.4, limit = 20000 } = {}) {
    const t0 = Date.now();
    let last = null, lastAt = Date.now();
    for (;;) {
      if (Date.now() - t0 > limit || left() < 8000) return "время вышло";
      const h = await hero();
      if (!h) return "героя нет";
      // a floor that changed by more than a step inside one place is a stair walked up or down (M5)
      if (stairFrom && h.place === stairFrom.place && h.phase === "walk" && Math.abs(h.floor - stairFrom.floor) > 1) climbed = true;
      if (until && until(h)) return true;
      if (h.phase !== "walk") { await mover.stop(); await pause(80); lastAt = Date.now(); continue; }
      const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz);
      if (d < radius) return true;
      const yaw = h.moveYaw ?? h.yaw;
      if (!(await mover.set((dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d, (-dx * Math.cos(yaw) + dz * Math.sin(yaw)) / d))) return "нечем идти (на экране нет круга движения)";
      await pause(45);
      if (!last || Math.hypot(h.x - last.x, h.z - last.z) > 0.05) { last = h; lastAt = Date.now(); }
      else if (Date.now() - lastAt > 2500) return `застрял в ${h.place} ${h.x.toFixed(1)}, ${h.z.toFixed(1)}`;
    }
  }
  async function wayTo(goal) {
    if (goal.door) {
      const d = ((await dbg("doors")) ?? []).find((x) => x.id === goal.door);
      // a link with no doorway here (the statuette of the dragon in the vestibule): the way goes to the place beside its sign, which is the place one comes back to by that link
      const sign = d ? null : ((await dbg("signs")) ?? []).find((x) => x.door === goal.door);
      if (sign) {
        const p = ((await dbg("spawns")) ?? {})[goal.door];
        const way = p ? await dbg("route", p[0], p[1], p[2], 1) : null;
        return way ? { way, sign } : { why: `к знаку ${sign.id} нет пути по полу` };
      }
      if (!d) return { why: `двери ${goal.door} здесь нет` };
      if (d.state !== "open") return { why: `дверь ${goal.door}: ${d.state === "sealed" ? "запечатана" : "её нет (не построено)"}` };
      const c = [];
      for (let x = d.zone.x0; x <= d.zone.x1; x += 0.25) for (let z = d.zone.z0; z <= d.zone.z1; z += 0.25) c.push([x, z]);
      c.sort((a, b) => Math.hypot(a[0] - d.at[0], a[1] - d.at[2]) - Math.hypot(b[0] - d.at[0], b[1] - d.at[2]));
      for (const [x, z] of c) {
        const way = await dbg("route", x, z, d.floor, 1);
        if (way) return { way, door: d };
      }
      return { why: `к двери ${goal.door} нет пути по полу` };
    }
    const way = await dbg("route", goal.x, goal.z, goal.floor, 1);
    return way ? { way } : { why: "нет пути по полу" };
  }
  /** walks to a goal: a door (until the next place is clear), a point, or toward either `until` something holds. the answer is true or the reason */
  async function travel(goal, until = null) {
    if (!hasDbg("hero") || !hasDbg("route")) return "обходчику нечем узнать, где герой (debug.hero, debug.route)";
    // a hero that has just been brought to a place (by the map, by "continue") stands in the fog of a door for a moment: the way begins when the fog has cleared, as a player's does
    for (const t0 = Date.now(); Date.now() - t0 < 4000; ) {
      const h = await hero();
      if (h && h.phase === "walk") break;
      await pause(80);
    }
    const start = await hero();
    if (!start) return "героя нет";
    const was = start.place;
    const stop = goal.door ? (h) => h.place !== was || h.phase !== "walk" || (until ? until(h) : false) : until;
    stairFrom = { place: start.place, floor: start.floor };
    let planned = 0;
    let doorSpot = null;
    let signSpot = null;
    for (;;) {
      const { way, why, door, sign } = await wayTo(goal);
      if (!way) { await mover.stop(); return why; }
      doorSpot = door ?? null;
      signSpot = sign ?? null;
      let done = true;
      for (const [x, z] of way) {
        done = await goTo(x, z, { until: stop, radius: 0.3 });
        if (done !== true) break;
        const h = await hero();
        if (stop && h && stop(h)) break;
      }
      if (done === true) break;
      if (String(done).startsWith("застрял") && planned < 4) {
        // a step to the side, as a player who is caught on a corner makes, and the way is asked for again
        planned++;
        await mover.set(0, planned % 2 ? 1 : -1);
        await pause(350);
        await mover.set(-1, 0);
        await pause(200);
        await mover.stop();
        continue;
      }
      await mover.stop();
      return done;
    }
    // the way ends at the edge of the doorway: the last steps are straight into it, as a player walks into a door
    if (doorSpot && !stop(await hero())) await goTo(doorSpot.at[0], doorSpot.at[2], { until: stop, radius: 0.08, limit: 3500 });
    await mover.stop();
    // the castle's entrance from the court and the statuette of the dragon take the hero on only with the key of action, as a player presses it there
    if ((doorSpot?.key || signSpot) && !stop(await hero())) await tapKey("KeyF");
    if (goal.door && !(until && until(await hero()))) {
      const at = await hero();
      const waits = at && at.place === was && at.phase === "walk" ? 1500 : 12000;
      for (const t0 = Date.now(); Date.now() - t0 < waits; ) {
        const h = await hero();
        if (h && h.place !== was && h.phase === "walk") break;
        await pause(60);
      }
      const h = await hero();
      if (!h || h.place === was) return `дверь ${goal.door} открыта, но не пускает: герой дошёл до ${h ? `${h.x.toFixed(2)}, ${h.z.toFixed(2)}` : "?"}, проём x ${doorSpot?.zone.x0.toFixed(2)}..${doorSpot?.zone.x1.toFixed(2)}, z ${doorSpot?.zone.z0.toFixed(2)}..${doorSpot?.zone.z1.toFixed(2)}`;
      if (h.phase !== "walk") return `за дверью ${goal.door} место не появилось за 12 с`;
    }
    stairFrom = null;
    return true;
  }

  /* ----- frames: the gaps between animation frames since a mark (castle-cdp keeps them in the page) ----- */
  const mark = () => tab.evaluate(`window.__q1.mark = performance.now(); "ok"`);
  const frames = () => ev(`(() => { const p = window.__q1, f = p.frames.filter((x) => x[0] >= p.mark); const g = f.slice(1).map((x, i) => x[0] - f[i][0]).sort((a, b) => a - b);
    const drew = f.filter((x) => x[1] > 0).map((x) => x[1]).sort((a, b) => a - b);
    return { n: g.length, mean: g.length ? Math.round((g.reduce((a, b) => a + b, 0) / g.length) * 10) / 10 : 0, p95: g.length ? Math.round(g[Math.floor(g.length * 0.95)] * 10) / 10 : 0, worst: g.length ? Math.round(g[g.length - 1]) : 0, draws: drew.length ? drew[Math.floor(drew.length / 2)] : 0 }; })()`);

  /* ----- one step of a way of the map ----- */
  async function step(s, ctx = {}) {
    // a step for the other device is not this device's
    if (s.on && s.on !== dev) return true;
    if (s.goto !== undefined) {
      await mover.stop();
      await tab.goto(`${site}${s.goto}`, 300);
      for (const t0 = Date.now(); Date.now() - t0 < 15000; ) {
        if (await ev(`document.readyState === "complete" && !!document.querySelector("[data-slot]")`)) break;
        await pause(150);
      }
      await pause(s.wait ?? 1500);
      return true;
    }
    if (s.click !== undefined) {
      // `unless`: the step is for a screen on which the named thing is not in sight (the menu of a narrow screen is opened only when the link is folded into it)
      if (s.unless && (await vis(s.unless))) return true;
      // `or`: the same place of the screen holds one of two things (play, or continue when there is a save)
      const name = s.or && !(await vis(s.click, s.id)) && (await vis(s.or, s.id)) ? s.or : s.click;
      const done = await press(name, s.id);
      if (!done.ok) return done.why;
      if (done.scrolled) ctx.scrolled = true;
      return true;
    }
    if (s.key !== undefined) { await tapKey(s.key); await pause(300); return true; }
    if (s.door !== undefined) return travel({ door: s.door });
    if (s.walk !== undefined) {
      const until = s.walk.until ? (h) => { try { return !!new Function("h", `return (${s.walk.until})`)(h); } catch { return false; } } : null;
      if (s.walk.door) return travel({ door: s.walk.door }, until);
      const spawns = (await dbg("spawns")) ?? {};
      const p = spawns[s.walk.spawn];
      if (!p) return `точки ${s.walk.spawn} здесь нет`;
      return travel({ x: p[0], z: p[1], floor: p[2] }, until);
    }
    if (s.wait !== undefined) { await pause(s.wait); return true; }
    return `обходчик не знает шага ${JSON.stringify(s)}`;
  }
  async function waitIn(state, ms = 9000) {
    for (const t0 = Date.now(); Date.now() - t0 < ms; ) {
      if (await isIn(state)) return true;
      await pause(150);
    }
    return false;
  }

  /* ----- the ways of the map as edges ----- */
  const edges = [];
  const sameDo = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const s of states) {
    if (s.present === false) continue;
    // the same way is written twice in the map, as a way out of one state and a way into the other: it is one edge
    // a way that is for the other device only is not a way of this one
    for (const e of s.exit ?? []) {
      if (!e.do || (e.on && e.on !== dev) || edges.some((x) => x.from === s.id && x.to === e.to && sameDo(x.do, e.do))) continue;
      edges.push({ from: s.id, to: e.to, how: e.how, do: e.do, shortcut: !!e.shortcut, side: "exit", tested: null });
    }
    for (const e of s.enter ?? []) {
      if (!e.do || (e.on && e.on !== dev) || edges.some((x) => x.from === e.from && x.to === s.id && sameDo(x.do, e.do))) continue;
      edges.push({ from: e.from, to: s.id, how: e.how, do: e.do, shortcut: !!e.shortcut, side: "enter", tested: null });
    }
  }
  const matches = (pattern, id) => pattern === id || pattern === "*" || (pattern.endsWith("*") && id.startsWith(pattern.slice(0, -1)));
  const costOf = (e) => (e.shortcut || e.from.endsWith("*") ? 60 : e.do.some((d) => d.door || d.walk) ? 12 : 2);
  /** the place of the walk the hero was in last: the game brings it back there ("continue", "into the game", "continue" of the pause), and the map calls that place `walk.last` */
  let lastPlace = null;
  const LAST = "walk.last";
  const targetOf = (e) => (e.to === LAST ? (lastPlace ?? map.game.firstPlace ?? null) : e.to);
  /** the cheapest list of edges from one state to another; the ways a player would not take on foot (a jump by the map) cost more, so the doors are walked */
  function pathTo(from, to) {
    const best = new Map([[from, { cost: 0, path: [] }]]);
    const open = [from];
    while (open.length) {
      open.sort((a, b) => best.get(a).cost - best.get(b).cost);
      const at = open.shift();
      if (at === to) return best.get(at).path;
      for (const e of edges) {
        if (!matches(e.from, at) || e.tested === false) continue;
        // "back" is known only for the state the page is in now
        const next = e.to === "back" ? (at === cur ? before : null) : targetOf(e);
        if (!next || byId.get(next)?.present === false) continue;
        const cost = best.get(at).cost + costOf(e);
        if (!best.has(next) || best.get(next).cost > cost) {
          best.set(next, { cost, path: [...best.get(at).path, e] });
          if (!open.includes(next)) open.push(next);
        }
      }
    }
    return null;
  }
  const costTo = (from, to) => {
    const path = pathTo(from, to);
    return path ? path.reduce((sum, e) => sum + costOf(e), 0) : Infinity;
  };

  let cur = null;
  let before = null;
  const visited = new Set();
  /** which state the page is in when the crawler has lost it: the most particular of those whose `is` holds */
  async function whereAmI() {
    const ORDER = ["action", "menu", "mode", "place", "screen"];
    const list = [];
    for (const s of states) if (s.present !== false && !s.transient && (await isIn(s))) list.push(s);
    list.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
    return list[0]?.id ?? null;
  }
  async function take(e) {
    const from = cur;
    const target = e.to === "back" ? before : targetOf(e);
    const ctx = {};
    const t0 = Date.now();
    await mark();
    let why = true;
    for (const s of e.do) {
      why = await step(s, ctx);
      if (why !== true) break;
    }
    const f = await frames();
    const to = byId.get(target);
    // the walk is brought behind a loading screen: it is waited for longer than a menu is
    if (why === true && to && !(await waitIn(to, e.to === LAST || e.shortcut ? 20000 : 9000))) why = `действие сделано, но состояние «${to.title}» не наступило (игра говорит: ${(await gameState()) ?? "ничего"})`;
    await mover.stop();
    const walked = e.do.some((d) => d.door || d.walk);
    if (why === true) {
      if (e.tested === null) { e.tested = true; e.testedFrom = from; }
      if (process.env.CRAWL_LOG) log(`${dev}:   ${from} → ${target} («${e.how}») ${((Date.now() - t0) / 1000).toFixed(1)} с`);
      if (walked && f.n > 20) measures.push(`${dev} | путь ${from} → ${target} | ${((Date.now() - t0) / 1000).toFixed(1)} с | кадр в среднем ${f.mean} мс, 95% до ${f.p95} мс, худший ${f.worst} мс`);
      if (ctx.scrolled) row(from, dev, `«${e.how}»: кнопку пришлось прокручивать в панели`);
      before = from;
      cur = target;
      if (byId.get(cur)?.kind === "place") lastPlace = cur;
      return true;
    }
    e.tested = false;
    e.why = why;
    await fail(`${from}-to-${target}`);
    log(`${dev}: путь ${from} → ${target} («${e.how}») не пройден: ${why}`);
    cur = (await whereAmI()) ?? cur;
    if (byId.get(cur)?.kind === "place") lastPlace = cur;
    return why;
  }
  async function goState(id) {
    if (cur === id) return true;
    for (let tries = 0; tries < 3; tries++) {
      const path = pathTo(cur, id);
      if (!path) return `нет пути из «${cur}»`;
      let ok = true;
      for (const e of path) {
        if (!matches(e.from, cur)) { ok = false; break; }
        if ((await take(e)) !== true) { ok = false; break; }
      }
      if (ok && cur === id) return true;
    }
    return `не дошёл из «${cur}»`;
  }

  /* ----- what is checked in a state ----- */
  const placeFrames = new Map();
  let firstWalk = true;
  let wallTests = 0;
  let thingTests = 0;
  /** the views the camera showed in each place (behind the hero, in its head), for the report */
  const cameraSeen = [];
  /** the places the point of return was asked in, and where it was wrong */
  const safeSeen = [];
  const safeBad = [];
  const objects = { tried: 0, ok: 0, bad: [] };
  let controlsShot = false;
  let firstHint = null;
  let sampledRooms = 0;
  let jumps = 0;
  /** what was underfoot where the hero came into the places, and how light each place was by night */
  const surfacesSeen = new Set();
  const nightPlaces = [];
  /** by night a place where fewer points of the screen than this are not dark, in percent, is a place where the way is not seen */
  const NIGHT_LIT_LEAST = 8;

  /* ----- T3a: the view of the castle (a state of the map with `view`): the camera of an editor, the two sides, the rooms, the glow of what is chosen ----- */
  const viewDone = new Set();
  const viewOf = () => dbg("view");
  const orbitGap = (a, b) => (!a || !b ? null : { yaw: Math.abs(a.yaw - b.yaw), pitch: Math.abs(a.pitch - b.pitch), far: Math.abs(a.distance - b.distance) / Math.max(1, a.distance), at: Math.hypot(a.target[0] - b.target[0], a.target[1] - b.target[1], a.target[2] - b.target[2]) });
  /** a drag on the picture of the view: `turn` is the left button or one finger, `shift` the right button or two fingers side by side */
  async function dragView(kind, dx, dy) {
    const b = await box("canvas");
    if (!b) return false;
    const x0 = b.x, y0 = b.y, steps = 6;
    if (device.mobile) {
      await touch("touchStart", 5, x0, y0);
      if (kind === "shift") await touch("touchStart", 6, x0 + 60, y0);
      for (let n = 1; n <= steps; n++) {
        await touch("touchMove", 5, x0 + (dx * n) / steps, y0 + (dy * n) / steps);
        if (kind === "shift") await touch("touchMove", 6, x0 + 60 + (dx * n) / steps, y0 + (dy * n) / steps);
        await pause(25);
      }
      if (kind === "shift") await touch("touchEnd", 6);
      await touch("touchEnd", 5);
    } else {
      const button = kind === "shift" ? "right" : "left", buttons = kind === "shift" ? 2 : 1;
      await mouse("mouseMoved", x0, y0);
      await mouse("mousePressed", x0, y0, { button, buttons, clickCount: 1 });
      for (let n = 1; n <= steps; n++) { await mouse("mouseMoved", x0 + (dx * n) / steps, y0 + (dy * n) / steps, { button, buttons }); await pause(25); }
      await mouse("mouseReleased", x0 + dx, y0 + dy, { button, clickCount: 1 });
    }
    await pause(200);
    return true;
  }
  /** nearer or farther: the wheel on a computer, two fingers brought apart or together on a phone */
  async function zoomView(nearer) {
    const b = await box("canvas");
    if (!b) return false;
    if (device.mobile) {
      const from = nearer ? 40 : 110, to = nearer ? 110 : 40;
      await touch("touchStart", 5, b.x - from, b.y);
      await touch("touchStart", 6, b.x + from, b.y);
      for (let n = 1; n <= 6; n++) { const d = from + ((to - from) * n) / 6; await touch("touchMove", 5, b.x - d, b.y); await touch("touchMove", 6, b.x + d, b.y); await pause(25); }
      await touch("touchEnd", 6);
      await touch("touchEnd", 5);
    } else {
      await mouse("mouseMoved", b.x, b.y);
      for (let n = 0; n < 3; n++) { await mouse("mouseWheel", b.x, b.y, { deltaX: 0, deltaY: nearer ? -120 : 120 }); await pause(40); }
    }
    await pause(200);
    return true;
  }
  /** the camera of the view answers the hands: what did not move it is named */
  async function handsOfView() {
    const dead = [];
    const tried = [];
    const moves = async (name, act, test) => {
      const a = ((await viewOf()) ?? {}).camera?.orbit;
      await act();
      const g = orbitGap(a, ((await viewOf()) ?? {}).camera?.orbit);
      tried.push(name);
      if (!g || !test(g)) dead.push(name);
    };
    await moves(device.mobile ? "один палец вращает" : "левая кнопка вращает", () => dragView("turn", 90, 30), (g) => g.yaw > 0.05 && g.at < 0.01);
    await moves(device.mobile ? "два пальца двигают" : "правая кнопка двигает", () => dragView("shift", 70, 20), (g) => g.at > 0.5);
    await moves(device.mobile ? "щипок приближает" : "колесо приближает", () => zoomView(true), (g) => g.far > 0.03);
    await moves(device.mobile ? "щипок отдаляет" : "колесо отдаляет", () => zoomView(false), (g) => g.far > 0.03);
    if (!device.mobile) {
      const keyMoves = async (name, code) => moves(name, async () => { await hold(new Set([code])); await pause(350); await hold(new Set()); await pause(150); }, (g) => g.at > 0.3);
      await keyMoves("клавиша D двигает", "KeyD");
      await keyMoves("стрелка вверх двигает", "ArrowUp");
      russian = true;
      await keyMoves("клавиша A при русской раскладке двигает", "KeyA");
      russian = false;
      await moves("клавиша Q вращает", async () => { await tapKey("KeyQ"); await pause(150); }, (g) => g.yaw > 0.05);
    }
    return { dead, tried };
  }
  /** every button of the view that is on the screen: whole within the window, and on a phone a finger wide; and how much of the window the picture has */
  async function buttonsOfView() {
    return ev(`(() => { const list = [...document.querySelectorAll('[data-slot="stage-world"] button, [data-slot="side"] button')].map((el) => { const r = el.getBoundingClientRect(); let page = el.parentElement; while (page && !["auto", "scroll"].includes(getComputedStyle(page).overflowY) && !["auto", "scroll"].includes(getComputedStyle(page).overflowX)) page = page.parentElement; return { name: el.getAttribute("data-castle") || el.getAttribute("data-tool") || el.getAttribute("data-part") || (el.textContent || "").trim().slice(0, 16), w: Math.round(r.width), h: Math.round(r.height), shown: r.width > 0 && r.height > 0, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, scrolls: !!page && (page.scrollHeight > page.clientHeight || page.scrollWidth > page.clientWidth) }; }).filter((b) => b.shown); const c = document.querySelector('[data-slot="stage-world"] canvas'); const r = c ? c.getBoundingClientRect() : { width: 0, height: 0 }; return { list, share: Math.round((r.width * r.height) / (innerWidth * innerHeight) * 100), picture: Math.round(r.width) + "×" + Math.round(r.height) }; })()`);
  }
  async function checkView(s) {
    if (!hasDbg("view") || viewDone.has(s.view)) return;
    viewDone.add(s.view);
    const first = await viewOf();
    if (!first) { point("N10", dev, ABSENT, "страница не отдаёт вид обзора (debug.view)"); return; }
    // the buttons of the view on this screen
    const b = await buttonsOfView();
    const cut = b.list.filter((x) => !x.inside && !x.scrolls).map((x) => x.name);
    const small = b.list.filter((x) => x.w < 44 || x.h < 44).map((x) => `${x.name} ${x.w}×${x.h}`);
    row(s.id, dev, `картинка ${b.picture}, ${b.share}% окна; кнопок обзора ${b.list.length}${cut.length ? `; за краем экрана: ${cut.join(", ")}` : ""}${small.length ? `; меньше 44 точек: ${small.join(", ")}` : ""}${cut.length + small.length === 0 ? ", все целиком и не меньше 44 точек" : ""}`);
    if (cut.length || small.length || b.share < 45) { await fail(`${s.id}-view-buttons`); finding(device.mobile ? "стоп" : "мешает", `${s.title}, ${device.name}`, "картинка занимает основную часть экрана, кнопки обзора видны целиком и не меньше 44 точек", `картинка ${b.share}% окна${cut.length ? `; за краем: ${cut.join(", ")}` : ""}${small.length ? `; мелкие: ${small.join(", ")}` : ""}`, "открыть обзор замка", "I8, D4; T3a"); }

    if (s.view === "outside") {
      // N13: the view opens on the castle from outside, the camera clear of the blocks, the castle in the frame
      const open = first.side === "outside" && !first.blocked && first.framed <= 1.02 && first.seen > 0.1;
      point("N13", dev, open ? PASS : FAIL, `при входе: вид ${first.side === "outside" ? "снаружи" : `внутри (${first.room})`}, камера ${first.blocked ? "внутри блока" : "вне блоков"}, замок ${first.framed <= 1.02 ? "целиком в кадре" : `выходит за кадр (${first.framed.toFixed(2)})`}, видно ${Math.round(first.seen * 100)}% меток замка`);
      if (!open) await fail(`${s.id}-view-open`);
      const home = first.camera?.orbit;
      // N10: the camera is moved by the hands, and the button brings the whole castle back
      const hands = await handsOfView();
      const free = ((await viewOf()) ?? {}).camera?.mode === "free";
      let back = false;
      if (hasUi("camera.reset") && (await press("camera.reset")).ok) {
        await pause(1900);
        const v = await viewOf();
        const g = orbitGap(home, v?.camera?.orbit);
        back = !!g && g.far < 0.03 && g.at < 1 && !v.blocked && v.framed <= 1.02;
      }
      point("N10", dev, hands.dead.length === 0 && free && back ? PASS : FAIL, `${hands.dead.length ? `не действует: ${hands.dead.join(", ")}` : `камера двигается: ${hands.tried.join(", ")}`}; кнопка «Вид» ${back ? "возвращает общий вид" : "общий вид не вернула"}`);
      if (hands.dead.length || !back) await fail(`${s.id}-view-camera`);

      // N12: a room pressed on the plan glows for a little while; the view stays outside and the camera is not taken while the part is in sight
      const wasOpen = (await gameState()) ?? "";
      const planShut = !wasOpen.endsWith(".plan");
      if (planShut) await press("map.toggle");
      const before = ((await viewOf()) ?? {}).camera?.orbit;
      const pressedRoom = await press("map.room", "throne");
      let up = null;
      for (const t0 = Date.now(); Date.now() - t0 < 1500 && !up; ) { const v = await viewOf(); if (v?.glow?.level > 0.5) up = v; else await pause(60); }
      if (up) await shoot(`${dev}/view-glow.jpg`);
      const stays = !!up && up.side === "outside" && !((await gameState()) ?? "").endsWith(".room");
      const kept = orbitGap(before, up?.camera?.orbit);
      let gone = false;
      for (const t0 = Date.now(); Date.now() - t0 < 4000 && !gone; ) { const v = await viewOf(); gone = !!v && v.glow.level === 0 && v.glow.parts.length === 0; if (!gone) await pause(120); }
      // a part of the castle pressed in the picture is chosen the same way
      const c = await box("canvas");
      let picked = null;
      if (c) {
        if (device.mobile) { await touch("touchStart", 5, c.x, c.y + c.h * 0.1); await pause(40); await touch("touchEnd", 5); }
        else { await mouse("mouseMoved", c.x, c.y + c.h * 0.1); await mouse("mousePressed", c.x, c.y + c.h * 0.1, { button: "left", buttons: 1, clickCount: 1 }); await mouse("mouseReleased", c.x, c.y + c.h * 0.1, { button: "left", clickCount: 1 }); }
        await pause(300);
        picked = ((await viewOf()) ?? {}).glow?.parts ?? [];
      }
      // a part that is out of sight: the camera is turned away by hand first, and the choice brings the part back into the picture
      await dragView("shift", device.mobile ? 150 : 260, 0);
      await dragView("shift", device.mobile ? 150 : 260, 0);
      await zoomView(true);
      await press("map.room", "kitchen");
      let led = false;
      for (const t0 = Date.now(); Date.now() - t0 < 900 && !led; ) { led = ((await viewOf()) ?? {}).camera?.mode === "led"; if (!led) await pause(50); }
      await pause(1700);
      const after = await viewOf();
      const n12 = pressedRoom.ok && stays && gone && (picked ?? []).length > 0 && !!kept && kept.at < 0.01 && kept.far < 0.01 && !after?.blocked;
      point("N12", dev, n12 ? PASS : FAIL, `комната на плане: ${up ? `часть ${up.glow.parts.join(", ")} подсвечена` : "подсветки нет"}, вид ${stays ? "остался снаружи" : "сменился"}, камера ${kept && kept.at < 0.01 && kept.far < 0.01 ? "на месте (часть была в кадре)" : "сдвинута"}; подсветка ${gone ? "погасла сама" : "не погасла за 4 с"}; нажатие на замок в кадре выбрало: ${(picked ?? []).join(", ") || "ничего"}; часть вне кадра: камера ${led ? "довернулась сама" : "осталась (часть сочтена видимой)"}, ${after?.blocked ? "встала внутри блока" : "вне блоков"}`);
      if (!n12) await fail(`${s.id}-view-glow`);
      if (hasUi("camera.reset")) { await press("camera.reset"); await pause(1500); }
      if (planShut) await press("map.toggle");
      return;
    }

    // inside: N11 the rooms are gone through, every open one, by the strip; the camera is the same; a shut room is shut
    const hands = await handsOfView();
    if (hasUi("camera.reset")) { await press("camera.reset"); await pause(1200); }
    const chips = async () => ev(`(() => [...document.querySelectorAll(${JSON.stringify(`${map.ui["overview.rooms"]} li`)})].map((li) => ({ room: li.getAttribute("data-room"), state: li.getAttribute("data-state"), off: !!li.querySelector("button")?.disabled, here: !!li.querySelector('[aria-current="true"]') })))()`);
    const onPlan = await ev(`(() => [...document.querySelectorAll('[data-slot="castle-map"] li[data-room]')].map((li) => li.getAttribute("data-room") + ":" + li.getAttribute("data-state")).sort())()`);
    const list = await chips();
    const sameAsPlan = JSON.stringify(list.map((x) => `${x.room}:${x.state}`).sort()) === JSON.stringify(onPlan);
    const open = list.filter((x) => x.state === "open").map((x) => x.room);
    const shut = list.filter((x) => x.state === "locked");
    const seenRooms = [];
    const wrong = [];
    for (let n = 0; n < open.length; n++) {
      let v = null;
      for (const t0 = Date.now(); Date.now() - t0 < 6000; ) { v = await viewOf(); const here = (await chips()).find((x) => x.here)?.room; if (v && v.side === "inside" && v.room === here) break; await pause(150); }
      const here = (await chips()).find((x) => x.here)?.room;
      if (!v || v.room !== here) wrong.push(`лента говорит ${here}, на экране ${v?.room ?? "ничего"}`);
      else seenRooms.push(v.room);
      if (n < 2) { await pause(500); await shoot(`${dev}/view-inside-${v?.room ?? n}.jpg`); }
      if (n < open.length - 1 && !(await press("overview.room.next")).ok) { wrong.push("кнопка «следующая» не нажалась"); break; }
    }
    const all = new Set(seenRooms).size === open.length && wrong.length === 0;
    // the one before, and a room by its name
    let byName = true;
    if (open.length > 1) {
      await press("overview.room.prev");
      await pause(400);
      const want = open[0];
      byName = (await press("overview.room", want)).ok;
      for (const t0 = Date.now(); Date.now() - t0 < 5000; ) { if (((await viewOf()) ?? {}).room === want) break; await pause(150); }
      byName = byName && ((await viewOf()) ?? {}).room === want;
    }
    const shutFine = shut.every((x) => x.off);
    point("N11", dev, first.side === "inside" && hands.dead.length === 0 && all && byName && sameAsPlan ? PASS : FAIL, `вид внутри: комната ${first.room}; ${hands.dead.length ? `камера не слушается: ${hands.dead.join(", ")}` : "камера двигается так же"}; лента комнат ${sameAsPlan ? "та же, что на плане" : "расходится с планом"}; открытых ${open.length}, пройдено «следующей» ${new Set(seenRooms).size}: ${seenRooms.join(", ")}${wrong.length ? `; ${wrong.join("; ")}` : ""}; по имени ${byName ? "переключается" : "не переключается"}; закрытых в этой записи ${shut.length}${shut.length ? (shutFine ? ", не нажимаются" : ", НАЖИМАЮТСЯ") : ""}`);
    if (!(all && byName && sameAsPlan && shutFine)) await fail(`${s.id}-view-rooms`);
  }

  async function checkState(s) {
    await pause(300);
    await shoot(`${dev}/${s.id}.jpg`);
    // the controls the map names for the state: each is on the screen
    const lacking = [];
    const gone = [];
    for (const c of s.controls ?? []) {
      const name = map.controls?.[c]?.[dev];
      if (name === undefined) continue;
      if (!hasUi(name)) gone.push(c);
      else if (!(await vis(name))) lacking.push(c);
    }
    const shown = (s.controls ?? []).filter((c) => !gone.includes(c) && !lacking.includes(c));
    row(s.id, dev, `управление на экране: ${[shown.length ? `есть ${shown.join(", ")}` : "", lacking.length ? `не видно ${lacking.join(", ")}` : "", gone.length ? `${ABSENT} ${gone.join(", ")}` : ""].filter(Boolean).join("; ") || "в карте не названо"}`);
    if (lacking.length && !controlsShot) {
      controlsShot = true;
      await fail(`${s.id}-controls`);
    }

    if (s.kind === "place") await checkPlace(s);
    if (s.view) await checkView(s);

    // a screen of the game itself: every button of it is on the screen whole (or its page scrolls to it), and on a phone is a finger wide
    if (hasUi("game") && (await vis("game")) && s.kind !== "place" && s.kind !== "action") {
      const buttons = await ev(`(() => [...document.querySelectorAll(${JSON.stringify(`${map.ui.game} button, ${map.ui.game} input`)})].map((el) => { const r = el.getBoundingClientRect(); let page = el.parentElement; while (page && getComputedStyle(page).overflowY !== "auto") page = page.parentElement; return { name: el.getAttribute("data-game") || el.getAttribute("data-setting") || el.getAttribute("data-part") || el.tagName, w: Math.round(r.width), h: Math.round(r.height), shown: r.width > 0 && r.height > 0, inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, scrolls: !!page && page.scrollHeight > page.clientHeight }; }).filter((b) => b.shown))()`);
      const cut = buttons.filter((b) => !b.inside && !b.scrolls).map((b) => b.name);
      const scrolled = buttons.filter((b) => !b.inside && b.scrolls).map((b) => b.name);
      const small = device.mobile ? buttons.filter((b) => b.w < 44 || b.h < 44).map((b) => `${b.name} ${b.w}×${b.h}`) : [];
      row(s.id, dev, `кнопок на экране игры ${buttons.length}${cut.length ? `; за краем экрана и не достать: ${cut.join(", ")}` : ""}${scrolled.length ? `; за краем страницы меню, достаются прокруткой: ${scrolled.join(", ")}` : ""}${small.length ? `; меньше 44 точек: ${small.join(", ")}` : ""}${cut.length + scrolled.length + small.length === 0 ? ", все целиком на экране" : ""}`);
      if (cut.length || small.length) await fail(`${s.id}-buttons`);
    }
    // the list of the controls (U6): the keys are shown by their Latin letters, a phone is shown no key
    if (hasUi("controls.list") && (await vis("controls.list"))) {
      const list = await ev(`(() => [...document.querySelectorAll(${JSON.stringify(`${map.ui["controls.list"]} [data-action]`)})].map((r) => ({ id: r.getAttribute("data-action"), keys: [...r.querySelectorAll("kbd")].map((k) => k.textContent.trim()), text: r.textContent.trim().length })))()`);
      const keys = list.flatMap((r) => r.keys);
      const alien = keys.filter((k) => !/^[A-Za-z0-9↑↓←→]+$/.test(k));
      const fine = list.length > 0 && list.every((r) => r.text > 0) && (device.mobile ? keys.length === 0 : keys.length > 0 && alien.length === 0);
      point("U6", dev, fine ? PASS : FAIL, fine ? `действий в списке ${list.length}: ${list.map((r) => r.id).join(", ")}${device.mobile ? "; клавиш телефону не показывают" : `; клавиши: ${keys.join(" ")}`}` : list.length === 0 ? "список пуст" : device.mobile ? `телефону показаны клавиши: ${keys.join(" ")}` : `клавиши названы не латинскими буквами: ${alien.join(" ")}`);
    }

    // Esc: a way out of every state (I1), or the pause
    const viaEsc = (s.exit ?? []).some((e) => (e.do ?? []).some((d) => d.key === "Escape"));
    if (!viaEsc && !device.mobile) {
      const was = await whereAmI();
      await tapKey("Escape");
      await pause(350);
      const paused = hasUi("pause") && (await vis("pause"));
      if (paused) {
        row(s.id, dev, "Esc: открывает паузу");
        if (hasUi("pause.resume")) await press("pause.resume");
      } else {
        const now = await whereAmI();
        row(s.id, dev, now === was ? "Esc: ничего не делает" : `Esc: переводит в «${byId.get(now)?.title ?? now}», не в паузу`);
        cur = now ?? cur;
      }
    } else if (viaEsc) row(s.id, dev, "Esc: есть в выходах");
    if ((s.exit ?? []).length === 0) row(s.id, dev, "выходов в карте нет (I1)");
  }

  async function checkPlace(s) {
    const h0 = await hero();
    if (!h0) return;
    // the first hint of the walk goes at the first press: it is read before anything is pressed
    if (firstWalk) firstHint = await box("walk.hint");
    // the look dragged: the control "look", and the frames while the picture turns
    await mark();
    await drag(device.mobile ? 120 : 180, 0, 24, 40);
    await drag(device.mobile ? -120 : -180, 0, 24, 40);
    const f = await frames();
    const h1 = await hero();
    placeFrames.set(s.id, f);
    measures.push(`${dev} | место ${s.id} | поворот взгляда на месте | кадр в среднем ${f.mean} мс, 95% до ${f.p95} мс, худший ${f.worst} мс | вызовов рисования ${f.draws}`);
    // C4, C7: the camera is inside the place and the picture shows the hero, where one comes in and with the look turned a quarter at a time all the way round (the camera swings behind the hero into every wall near it)
    if (hasDbg("cameraInside") && hasDbg("camera")) {
      const bad = [];
      const modes = new Set();
      const quarter = Math.round(Math.PI / 2 / (await lookPerPixel()));
      for (let turn = 0; turn < 4; turn++) {
        await pause(350);
        const cam = await dbg("camera");
        if (cam) modes.add(cam.mode);
        if (cam && (cam.inside === false || cam.sees === false)) bad.push(`поворот ${turn}: ${cam.inside === false ? "камера в стене или за ней" : `героя закрывает ${cam.hiddenBy}`}`);
        if (cam && cam.mode === "third" && cam.heroShown === false) bad.push(`поворот ${turn}: герой не нарисован`);
        await drag(device.mobile ? Math.min(quarter, 300) : quarter, 0, 12, 20);
        if (device.mobile && quarter > 300) await drag(quarter - 300, 0, 6, 20);
      }
      cameraSeen.push(`${s.id}: ${[...modes].join("+")}`);
      point("C4", dev, bad.length ? FAIL : PASS, bad.length ? `${s.id}: ${bad.join("; ")}` : "");
      if (bad.length) await fail(`${s.id}-camera`);
    }
    // M7: the point the hero would be put back at is known in this place, is in it and can be stood on
    if (hasDbg("safe")) {
      const safe = await dbg("safe");
      safeSeen.push(s.id);
      if (!safe || !h1 || safe.place !== h1.place || safe.standable !== true) safeBad.push(`${s.id}: точка возврата ${JSON.stringify(safe)}`);
    }
    // C8: no button of the view that does not change the view lies over the walk
    if (hasUi("camera.tools")) point("C8", dev, (await vis("camera.tools")) ? FAIL : PASS, (await vis("camera.tools")) ? `в ${s.id} поверх прогулки видны кнопки камеры облёта («Вид», «?»)` : "");
    // the light of the place and what is underfoot where the hero came in: by night a place that is all dark is a finding (the acceptance's way 10)
    if (hasDbg("time") && h1) {
      const t = await dbg("time");
      const l = await luma();
      const under = hasDbg("surface") ? await dbg("surface", h1.place, h1.x, h1.z, h1.floor) : null;
      if (under) surfacesSeen.add(under);
      if (t && l) {
        measures.push(`${dev} | место ${s.id} | свет | число ночи ${t.night.toFixed(2)}, средняя яркость экрана ${l.mean} из 255, не тёмных точек ${l.lit}%${under ? ` | под ногой у входа: ${under}` : ""}`);
        if (NIGHT) {
          nightPlaces.push({ id: s.id, night: t.night, mean: l.mean, lit: l.lit });
          row(s.id, dev, `ночью (число ночи ${t.night.toFixed(2)}): не тёмных точек экрана ${l.lit}%`);
          if (l.lit < NIGHT_LIT_LEAST) { await fail(`${s.id}-dark`); finding("мешает", `${s.title}, ночь, ${device.name}`, "ночью видно, куда идти", `экран почти весь тёмный: не тёмных точек ${l.lit}%`, "поставить «Ночь», снять галочку и войти в это место", "W2, I3; путь 10 приёмки; T6"); }
        }
      }
    }
    if (firstWalk) {
      firstWalk = false;
      await checkMoving(s, h0, h1);
    }
    const doors = (await dbg("doors")) ?? [];
    // a wall stops the hero: in a room with one door, forward from where one comes in (the door is behind)
    if (h1 && s.room && doors.length === 1 && s.id !== map.game.dragonPlace && !device.mobile && wallTests < 2) {
      wallTests++;
      await drag(12, 0, 2, 20);
      let last = await hero(), quiet = 0;
      for (const t0 = Date.now(); Date.now() - t0 < 6000 && quiet < 5; ) {
        await mover.set(1, 0);
        await pause(120);
        const h = await hero();
        quiet = Math.hypot(h.x - last.x, h.z - last.z) < 0.01 ? quiet + 1 : 0;
        last = h;
      }
      await mover.stop();
      // the hero slides along what stops it, so it need not stand still; what is held is that it is still on the floor of the room, joined by a way to the door
      const back = await dbg("route", h1.x, h1.z, h1.floor, 4);
      const ok = last.place === h1.place && !!back;
      point("M6", dev, ok ? PASS : FAIL, ok ? "после ходьбы в стену герой остаётся на проходимом полу комнаты (от него есть путь к двери)" : `в ${s.id} после ходьбы в стену от героя нет пути к двери (${last.x.toFixed(1)}, ${last.z.toFixed(1)})`);
      if (!ok) await fail(`${s.id}-wall`);
      // against the wall at an angle of some forty degrees the hero slides along it and does not stand
      // (where the wall meets a thing the hero stands in a corner, and only one of the two ways along the wall is open: both are tried)
      const slideBy = async (turn) => {
        await drag(Math.round(turn / (await lookPerPixel())), 0, 8, 20);
        const a = await hero();
        await mover.set(1, 0);
        await pause(1500);
        await mover.stop();
        const b2 = await hero();
        return a && b2 ? Math.hypot(b2.x - a.x, b2.z - a.z) : 0;
      };
      let slid = await slideBy(0.7);
      if (slid <= 1) slid = Math.max(slid, await slideBy(-1.4));
      point("M6", dev, slid > 1 ? PASS : FAIL, slid > 1 ? `вдоль стены под углом около 40° герой скользит (${slid.toFixed(1)} блока за 1,5 с)` : `в ${s.id} у стены под углом около 40° герой встал (прошёл ${slid.toFixed(2)} блока за 1,5 с)`);
    }
    // a thing of the room stops the hero: straight at the chest or the first seat, it does not come into it and stays on ground that leads back
    const things = [...((await dbg("chests")) ?? []), ...((await dbg("seats")) ?? [])];
    if (h1 && s.room && things.length > 0 && !device.mobile && thingTests < 3) {
      thingTests++;
      const t = things[0];
      const from = await hero();
      if (from) {
        for (const t0 = Date.now(); Date.now() - t0 < 4000; ) {
          const h = await hero();
          const dx = t.at[0] - h.x, dz = t.at[2] - h.z, d = Math.hypot(dx, dz) || 1;
          await mover.set((dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw)) / d, (-dx * Math.cos(h.yaw) + dz * Math.sin(h.yaw)) / d);
          await pause(100);
        }
        await mover.stop();
        const end = await hero();
        const way = await dbg("route", h1.x, h1.z, h1.floor, 4);
        const near = Math.hypot(end.x - t.at[0], end.z - t.at[2]);
        const ok = end.place === h1.place && !!way && near > 0.3;
        point("M6", dev, ok ? PASS : FAIL, ok ? `в ${s.id} герой упёрся в предмет ${t.id} и не вошёл в него (остался в ${near.toFixed(1)} блока от середины)` : `в ${s.id} герой вошёл в предмет ${t.id} (до середины ${near.toFixed(2)}) или потерял путь назад`);
        if (!ok) await fail(`${s.id}-thing`);
      }
    }
    // the dragon stops the hero: straight at the nearest of its bodies, the hero stays outside every one of them
    if (h1 && s.id === map.game.dragonPlace && hasDbg("dragon") && !device.mobile) {
      const bodies = (await dbg("dragon")) ?? [];
      if (bodies.length === 0) point("M6", dev, SKIP, "дракона в гнезде нет");
      else {
        const gap = (h, c) => {
          const bx = c.b[0] - c.a[0], bz = c.b[2] - c.a[2], len = bx * bx + bz * bz;
          const k = len > 0 ? Math.max(0, Math.min(1, ((h.x - c.a[0]) * bx + (h.z - c.a[2]) * bz) / len)) : 0;
          return Math.hypot(h.x - (c.a[0] + bx * k), h.z - (c.a[2] + bz * k)) - c.radius;
        };
        const low = bodies.filter((c) => Math.min(c.a[1], c.b[1]) - c.radius < 1.7);
        let worst = Infinity;
        for (const t0 = Date.now(); Date.now() - t0 < 9000 && left() > 60000; ) {
          const h = await hero();
          const now = (await dbg("dragon")) ?? low;
          const stand = now.filter((c) => Math.min(c.a[1], c.b[1]) - c.radius < 1.7);
          const c = stand.slice().sort((p, q) => gap(h, p) - gap(h, q))[0];
          if (!c) break;
          worst = Math.min(worst, ...stand.map((x) => gap(h, x)));
          const tx = (c.a[0] + c.b[0]) / 2, tz = (c.a[2] + c.b[2]) / 2;
          const dx = tx - h.x, dz = tz - h.z, d = Math.hypot(dx, dz) || 1;
          await mover.set((dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw)) / d, (-dx * Math.cos(h.yaw) + dz * Math.sin(h.yaw)) / d);
          await pause(100);
        }
        await mover.stop();
        // the middle of the hero keeps its radius (0.3) from every body; a tenth is left for the dragon's own breath between two askings
        const ok = worst > 0.2;
        point("M6", dev, worst === Infinity ? SKIP : ok ? PASS : FAIL, worst === Infinity ? "до дракона не дошёл" : ok ? `в гнезде герой упёрся в дракона и не вошёл в него (ближе всего ${(worst).toFixed(2)} блока от тела при радиусе героя 0,3)` : `в гнезде герой вошёл в тело дракона на ${(-worst).toFixed(2)} блока`);
        if (!ok) await fail("nest-dragon");
        await shoot(`${dev}/dragon-near.jpg`);
        await travel({ x: h1.x, z: h1.z, floor: h1.floor });
      }
    }
    await checkObjects(s);
  }

  /* ----- the game's own screens: the pause, the settings ----- */
  const inPause = (g) => typeof g === "string" && g.startsWith("pause");
  const inWalk = (g) => g === "walk" || g === "action";
  /** opens the pause as a player of the device does: Escape on a computer, the button in the corner on a phone */
  const openPause = async () => {
    if (inPause(await gameState())) return true;
    if (device.mobile) { if (!(await press("pause.button")).ok) return false; }
    else await tapKey("Escape");
    return waitGame(inPause, 3000);
  };
  const resume = async () => (await press("pause.resume")).ok && (await waitGame(inWalk, 3000));
  /** whether the hero goes when it is led forward for a moment */
  const walks = async (least = 0.2) => {
    const a = await hero();
    await mover.set(1, 0);
    await pause(300);
    await mover.stop();
    const z = await hero();
    return !!a && !!z && Math.hypot(z.x - a.x, z.z - a.z) > least;
  };
  /** sets a slider of the settings as a player does, by pressing its track where the value is; the answer is the value the game has after it */
  async function setSlider(name, key, value) {
    await ev(`__crawl.reveal(${JSON.stringify(name)}, null)`);
    await pause(120);
    const range = await ev(`(() => { const el = __crawl.q(${JSON.stringify(name)}); return el ? { min: Number(el.min), max: Number(el.max) } : null; })()`);
    if (!range) return null;
    let frac = (value - range.min) / (range.max - range.min);
    let got = null;
    for (let n = 0; n < 6; n++) {
      const b = await box(name);
      if (!b || !b.shown) return null;
      // the thumb is as wide as a finger's tip: the track it runs on is that much shorter than the element
      const THUMB = 26;
      const x = b.x - b.w / 2 + THUMB / 2 + Math.max(0, Math.min(1, frac)) * (b.w - THUMB);
      if (device.mobile) { await touch("touchStart", 9, x, b.y); await pause(40); await touch("touchEnd", 9); }
      else { await mouse("mouseMoved", x, b.y); await mouse("mousePressed", x, b.y, { button: "left", clickCount: 1 }); await mouse("mouseReleased", x, b.y, { button: "left", clickCount: 1 }); }
      await pause(200);
      got = ((await dbg("settings")) ?? {})[key];
      if (typeof got !== "number" || Math.abs(got - value) < 1e-6) break;
      frac += (value - got) / (range.max - range.min);
    }
    return got;
  }

  /** U3, U4: the pause is opened and left ten times with the hero still led after each; a hidden tab and a mouse let go open it by themselves */
  async function checkPausing() {
    if (!hasUi("pause")) { point("U3", dev, ABSENT); point("U4", dev, ABSENT); return; }
    let why = "";
    const said0 = (await dbg("events")) ?? {};
    for (let n = 0; n < 10 && !why; n++) {
      if (!(await openPause())) { why = `пауза не открылась на ${n + 1}-й раз`; break; }
      if (n === 0) {
        // under the pause the world stands: the hero is not moved by the keys or the circle
        if (await walks(0.05)) { why = "под паузой герой идёт"; break; }
      }
      // on a computer every second time the pause is left by Escape, else by "continue"
      if (!device.mobile && n % 2) { await tapKey("Escape"); if (!(await waitGame(inWalk, 3000))) why = `Esc не вернул из паузы в прогулку на ${n + 1}-й раз`; }
      else if (!(await resume())) why = `«Продолжить» не вернуло в прогулку на ${n + 1}-й раз`;
      // the button that was just pressed has the focus: the hero must go all the same
      if (!why && !(await walks())) { why = `после паузы герой не идёт (${n + 1}-й раз)`; keysLost++; }
    }
    const said1 = (await dbg("events")) ?? {};
    const opened = (said1["pause.open"] ?? 0) - (said0["pause.open"] ?? 0);
    const pressed = (said1["menu.press"] ?? 0) - (said0["menu.press"] ?? 0);
    if (!why && hasDbg("events") && (opened < 10 || pressed < 1)) why = `события шины не пришли: пауза открыта ${opened} из 10, нажатий меню ${pressed}`;
    const how = device.mobile ? "кнопка паузы и «Продолжить»" : "Esc и «Продолжить» (через раз выход по Esc)";
    point("U3", dev, why ? FAIL : PASS, why || `${how} десять раз подряд, герой после каждого раза идёт; под паузой герой стоит; события шины: пауза открыта ${opened} раз, нажатий меню ${pressed}`);
    if (why) { await fail("U3"); if (inPause(await gameState())) await resume(); }
    // U4: a tab that is hidden
    await ev(`(() => { Object.defineProperty(document, "visibilityState", { get: () => "hidden", configurable: true }); Object.defineProperty(document, "hidden", { get: () => true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); return 1; })()`);
    const hiddenPause = await waitGame(inPause, 2000);
    await ev(`(() => { delete document.visibilityState; delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); return 1; })()`);
    if (hiddenPause) await resume();
    // and a mouse that was taken and is let go (only when the browser of the crawl gave the mouse)
    let letGo = null;
    if (!device.mobile && (await dbg("locked"))) {
      await ev(`(document.exitPointerLock(), 1)`);
      letGo = await waitGame(inPause, 2000);
      if (letGo) await resume();
    }
    const fine = hiddenPause && letGo !== false;
    point("U4", dev, fine ? PASS : FAIL, `скрытая вкладка: ${hiddenPause ? "пауза открылась" : "паузу не открыла"}${device.mobile ? "" : `; мышь отпущена: ${letGo === null ? "не проверено (браузер обходчика мышь не захватил)" : letGo ? "пауза открылась" : "паузу не открыла"}`}`);
  }

  /** C6: the setting of the sensitivity changes how far the same move of the mouse or the finger turns the look, and the value to begin with brings the turn back */
  async function checkSensitivity() {
    const key = map.game.sensitivity?.setting;
    if (!hasUi("settings.sensitivity") || !hasDbg("settings") || !key) { point("C6", dev, ABSENT); return; }
    const first = map.game.sensitivity.default;
    const turnBy = async (px) => {
      const a = await hero();
      await drag(px, 0, 10, 25);
      await pause(150);
      const b = await hero();
      await drag(-px, 0, 10, 25);
      await pause(150);
      return a && b ? Math.abs(b.yaw - a.yaw) : 0;
    };
    const base = await turnBy(100);
    let high = null, fast = 0, again = 0, back = null;
    if (await openPause()) {
      high = await setSlider("settings.sensitivity", key, first * 1.8);
      await shoot(`${dev}/settings-changed.jpg`);
      await resume();
      fast = await turnBy(100);
      if (await openPause()) { back = await setSlider("settings.sensitivity", key, first); await resume(); }
      again = await turnBy(100);
    }
    const ok = typeof high === "number" && high > first * 1.3 && base > 0.05 && fast > base * 1.3 && back === first && Math.abs(again - base) < base * 0.2;
    point("C6", dev, ok ? PASS : FAIL, `ползунок с ${first} на ${high}: тот же сдвиг в 100 точек поворачивает на ${fast.toFixed(2)} вместо ${base.toFixed(2)} рад; обратно на ${back}: ${again.toFixed(2)} рад`);
    if (!ok) await fail("C6");
  }

  /** U7: the whole screen from the settings and by its key; a browser of the crawl that cannot fill a screen leaves the point not checked */
  async function checkFullscreen() {
    if (!hasUi("settings.fullscreen") || !hasDbg("settings")) { point("U7", dev, ABSENT); return; }
    const value = async () => ((await dbg("settings")) ?? {}).fullscreen === true;
    if (!(await openPause())) { point("U7", dev, FAIL, "пауза не открылась"); return; }
    const shown = await vis("settings.fullscreen");
    const a = await value();
    if (shown) await press("settings.fullscreen");
    await pause(700);
    const bySwitch = (await value()) !== a;
    if (bySwitch) { await press("settings.fullscreen"); await pause(700); }
    const b = await value();
    await tapKey("KeyG");
    await pause(700);
    const byKey = (await value()) !== b;
    if (byKey) { await tapKey("KeyG"); await pause(700); }
    await resume();
    const can = await ev(`document.fullscreenEnabled === true`);
    const s = !shown ? FAIL : bySwitch && byKey ? PASS : bySwitch || byKey ? FAIL : SKIP;
    point("U7", dev, s, !shown ? "переключателя «Полный экран» в настройках не видно" : s === PASS ? "переключатель в настройках и клавиша G раскрывают игру во весь экран и возвращают обратно" : s === SKIP ? `переключатель и клавиша G есть; браузер обходчика во весь экран не раскрылся (fullscreenEnabled: ${can}), проверить в настоящем браузере` : `переключатель: ${bySwitch ? "действует" : "не действует"}; клавиша G: ${byKey ? "действует" : "не действует"}`);
  }

  /** the points of the baseline that are about going and looking, once, where the walk begins */
  async function checkMoving(s, h0, h1) {
    const mid = await (async () => { await drag(device.mobile ? 100 : 150, 0, 10, 25); return hero(); })();
    const looks = mid && h0 && Math.abs(mid.yaw - h0.yaw) > 0.1;
    await drag(device.mobile ? -100 : -150, 0, 10, 25);
    if (device.mobile) {
      const stick = await box("walk.stick");
      const left = !!stick && stick.shown && stick.x < device.width / 2 && stick.inView;
      const a = await hero();
      await mover.set(1, 0);
      await pause(700);
      await mover.stop();
      const b = await hero();
      const moved = a && b && Math.hypot(b.x - a.x, b.z - a.z) > 0.5;
      point("D1", dev, left && moved && looks ? PASS : FAIL, left && moved && looks ? "" : `круг слева: ${left ? "есть" : "нет"}; идёт: ${moved ? "да" : "нет"}; взгляд пальцем: ${looks ? "да" : "нет"}`);
      if (!(left && moved && looks)) await fail("D1");
      if (h0) await travel({ x: h0.x, z: h0.z, floor: h0.floor });
      for (const id of ["M1", "M2", "C1", "U7"]) point(id, dev, NA, "клавиатура и мышь");
      point("C3", dev, NA, "на телефоне вид меняет настройка «Камера» (клавиши нет); настройку меняет проверка настроек");
      // M3 on a phone: the circle pushed to its very edge runs
      {
        const stick = await box("walk.stick");
        const pace = async (share) => {
          const p0 = await hero();
          await touch("touchStart", 1, stick.x, stick.y);
          await touch("touchMove", 1, stick.x, stick.y - (stick.w / 2) * share);
          await pause(700);
          const p1 = await hero();
          await touch("touchEnd", 1);
          await pause(150);
          return p0 && p1 ? Math.hypot(p1.x - p0.x, p1.z - p0.z) : 0;
        };
        if (!stick || !stick.shown) point("M3", dev, FAIL, "круга движения на экране нет");
        else {
          const slow = await pace(0.6);
          const fast = await pace(1);
          point("M3", dev, slow > 0.3 && fast / slow >= 1.4 ? PASS : FAIL, `круг наполовину: ${(slow / 0.7).toFixed(1)} блока в секунду, до края: ${(fast / 0.7).toFixed(1)}`);
        }
        if (h0) await travel({ x: h0.x, z: h0.z, floor: h0.floor });
      }
      // M4 on a phone: the button of the jump
      if (!hasUi("touch.jump") || !hasDbg("heroHeight")) point("M4", dev, ABSENT, "кнопки прыжка нет");
      else {
        const jb = await box("touch.jump");
        let top = 0;
        if (jb && jb.shown) {
          await touch("touchStart", 7, jb.x, jb.y);
          for (let n = 0; n < 14; n++) { top = Math.max(top, (await dbg("heroHeight")) ?? 0); await pause(40); }
          await touch("touchEnd", 7);
          await pause(500);
        }
        const big = jb && jb.w >= 44 && jb.h >= 44 && jb.x > device.width / 2 && jb.y > device.height / 2;
        point("M4", dev, top > 0.8 && big ? PASS : FAIL, jb ? `кнопка «Прыжок» ${jb.w}×${jb.h} справа внизу; герой поднялся на ${top.toFixed(1)} блока` : "кнопки прыжка на экране нет");
      }
      // C5 on a phone: two fingers brought together bring the camera nearer, and apart take it back
      if (!hasDbg("camera")) point("C5", dev, ABSENT, "debug.camera нет");
      else {
        const sb = await box("walk.surface");
        const cx = sb.x + sb.w * 0.2, cy = sb.y - sb.h * 0.15;
        const pinch = async (from, to) => {
          await touch("touchStart", 5, cx - from, cy);
          await touch("touchStart", 6, cx + from, cy);
          for (let n = 1; n <= 8; n++) { await touch("touchMove", 5, cx - (from + ((to - from) * n) / 8), cy); await touch("touchMove", 6, cx + (from + ((to - from) * n) / 8), cy); await pause(25); }
          await touch("touchEnd", 5);
          await touch("touchEnd", 6);
          await pause(400);
        };
        const a0 = await dbg("camera");
        await pinch(110, 40);
        const a1 = await dbg("camera");
        await pinch(40, 110);
        const a2 = await dbg("camera");
        const ok = a0 && a1 && a2 && a1.asked < a0.asked - 0.3 && a2.asked > a1.asked + 0.3;
        point("C5", dev, ok ? PASS : FAIL, a0 && a1 && a2 ? `расстояние камеры: ${a0.asked.toFixed(1)}, после сведения пальцев ${a1.asked.toFixed(1)}, после разведения ${a2.asked.toFixed(1)}` : "debug.camera не ответил");
      }
      point("N7", dev, NA, "граница мира от устройства не зависит, проверена на компьютере");
      point("M6", dev, NA, "стены от устройства не зависят, проверено на компьютере");
      // the pause on a phone is its own button
      await checkPausing();
      await checkSensitivity();
      const small = [];
      let any = false;
      for (const name of ["touch.act", "touch.jump", "touch.pause"]) {
        if (!hasUi(name)) { small.push(`${name}: ${ABSENT}`); continue; }
        any = true;
        const b2 = await box(name);
        if (!b2 || !b2.shown || !b2.inView) small.push(`${name}: на экране нет`);
        else if (b2.w < 44 || b2.h < 44) small.push(`${name}: ${b2.w}×${b2.h}`);
      }
      point("D2", dev, small.length === 0 ? PASS : any ? FAIL : ABSENT, small.join("; "));
      const hint = firstHint;
      if (hint && hint.shown) {
        const keysNamed = /клавиш|мыш/i.test(hint.text) || (hintText !== null && hint.text === hintText);
        point("D5", dev, keysNamed ? FAIL : PASS, keysNamed ? "подсказка на телефоне говорит о клавишах" : "первая подсказка говорит о круге и пальце; подсказок действия у предметов в сборке нет (X4)");
      } else point("D5", dev, hasUi("prompt") ? SKIP : ABSENT, "подсказки на экране не было");
      // back to where the checks began (the checks of the pause led the hero on), so the state of the map is the one the tour thinks it is in
      if (h0) await travel({ x: h0.x, z: h0.z, floor: h0.floor });
      return;
    }
    hintText = firstHint?.text ?? hintText;
    point("D1", dev, NA);
    point("D2", dev, NA);
    point("D5", dev, NA);
    // M1, M2: each key moves the hero; the same keys by their place with a Russian layout
    const tryKeys = async (codes) => {
      const dead = [];
      for (const code of codes) {
        const a = await hero();
        await hold(new Set([code]));
        await pause(350);
        await hold(new Set());
        const b = await hero();
        if (!(a && b && Math.hypot(b.x - a.x, b.z - a.z) > 0.3)) dead.push(code);
      }
      return dead;
    };
    await ensureKeys();
    const dead = await tryKeys(["KeyW", "KeyS", "KeyA", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
    point("M1", dev, dead.length ? FAIL : PASS, dead.length ? `не идут: ${dead.join(", ")}` : "");
    russian = true;
    const deadRu = await tryKeys(["KeyW", "KeyS", "KeyA", "KeyD"]);
    // the whole tour of the computer goes on with the Russian layout from here (the acceptance's way 8): the keys are pressed by their places, the letters the browser is told are Russian
    point("M2", dev, deadRu.length ? FAIL : PASS, deadRu.length ? `при русской раскладке не идут: ${deadRu.join(", ")}` : "все места дальше обходчик проходит при русской раскладке (браузеру называются русские буквы, клавиши нажимаются по месту)");
    // M3: Shift runs
    const speed = async (codes) => {
      const a = await hero();
      await hold(new Set(codes));
      await pause(700);
      const b = await hero();
      await hold(new Set());
      return a && b ? Math.hypot(b.x - a.x, b.z - a.z) : 0;
    };
    const walk = await speed(["KeyS"]);
    const run = await speed(["ShiftLeft", "KeyW"]);
    point("M3", dev, walk > 0.3 && run / walk >= 1.4 ? PASS : FAIL, walk > 0.3 && run / walk >= 1.4 ? `шагом ${(walk / 0.7).toFixed(1)} блока в секунду, бегом ${(run / 0.7).toFixed(1)}` : `с Shift скорость та же (шагом ${walk.toFixed(2)}, с Shift ${run.toFixed(2)} блока за 0,7 с)`);
    // M4: the space bar jumps
    if (!hasDbg("heroHeight")) point("M4", dev, ABSENT, "пробел не прыгает (в сборке он встаёт с сиденья); debug.heroHeight нет");
    else {
      const e0 = (await dbg("events")) ?? {};
      await tapKey("Space");
      let top = 0;
      for (let n = 0; n < 16; n++) { top = Math.max(top, (await dbg("heroHeight")) ?? 0); await pause(40); }
      await pause(300);
      const down = (await dbg("heroHeight")) === 0;
      const e1 = (await dbg("events")) ?? {};
      // the key held: the hero jumps again as it lands
      await hold(new Set(["Space"]));
      await pause(1700);
      await hold(new Set());
      await pause(700);
      const e2 = (await dbg("events")) ?? {};
      const said = (e1.jump ?? 0) - (e0.jump ?? 0) === 1 && (e1.land ?? 0) - (e0.land ?? 0) === 1;
      const again = (e2.jump ?? 0) - (e1.jump ?? 0);
      const ok = top > 0.8 && top < 1.5 && down && said && again >= 2;
      point("M4", dev, ok ? PASS : FAIL, ok ? `пробел поднимает героя на ${top.toFixed(1)} блока (замер по кадрам обходчика), он приземляется; события jump и land приходят; при удержании пробела прыжков за 1,7 с: ${again}` : `высота ${top.toFixed(2)}, приземлился: ${down ? "да" : "нет"}, события jump и land на один прыжок: ${said ? "да" : "нет"}, прыжков при удержании: ${again}`);
    }
    // C1: the mouse turns the camera with no button held, the cursor is hidden
    const c0 = await hero();
    const b = await box("walk.surface");
    if (b) { await mouse("mouseMoved", b.x - 60, b.y); for (let n = 1; n <= 6; n++) { await mouse("mouseMoved", b.x - 60 + n * 20, b.y); await pause(20); } }
    const c1 = await hero();
    const locked = await ev(`!!document.pointerLockElement`);
    const free = c0 && c1 && Math.abs(c1.yaw - c0.yaw) > 0.05;
    // a browser with no screen may have no mouse to give at all: it says so itself when it is asked, and then the point cannot be checked here
    const asked = locked ? "ok" : ((await tab.send("Runtime.evaluate", { expression: `document.body.requestPointerLock().then(() => (document.exitPointerLock(), "ok"), (e) => e.name)`, awaitPromise: true, userGesture: true, returnByValue: true })).result?.result?.value ?? "?");
    const cannot = asked === "WrongDocumentError" || asked === "NotSupportedError";
    if (cannot) point("C1", dev, SKIP, `браузер обходчика мышь не захватывает (${asked}): захват и скрытый курсор проверить в настоящем браузере. Игра просит захват по нажатию «Играть», «Продолжить» и по нажатию на картинку; без захвата взгляд работает с зажатой кнопкой: ${looks ? "да" : "нет"}`);
    else point("C1", dev, free && locked ? PASS : FAIL, free && locked ? "мышь захвачена, курсор скрыт, камера поворачивается без кнопки" : `без кнопки мышь камеру ${free ? "поворачивает" : "не поворачивает"}, курсор ${locked ? "захвачен" : "не захвачен и виден"}; взгляд с зажатой кнопкой: ${looks ? "работает" : "не работает"}`);
    // C3, C5: the view and the wheel
    if (!hasDbg("camera")) { point("C3", dev, ABSENT, "вид один, от первого лица; клавиши V и debug.camera нет"); point("C5", dev, ABSENT, "debug.camera нет; колёсико в прогулке ничего не делает"); }
    else {
      const v0 = await dbg("camera");
      await tapKey("KeyV");
      await pause(300);
      const v1 = await dbg("camera");
      // the key and the setting are one value: after the key the setting "camera" says the other view, and the hero is drawn only from behind
      const set1 = ((await dbg("settings")) ?? {}).camera;
      const flipped = !!v0 && !!v1 && v0.mode === "third" && v1.mode === "first" && v0.heroShown === true && v1.heroShown === false && set1 === "first";
      await tapKey("KeyV");
      await pause(300);
      const v2 = await dbg("camera");
      const back = !!v2 && v2.mode === "third" && ((await dbg("settings")) ?? {}).camera === "third";
      // whatever happened, the tour goes on from behind the hero
      if (v2 && v2.wanted !== "third") { await tapKey("KeyV"); await pause(300); }
      point("C3", dev, flipped && back ? PASS : FAIL, flipped && back ? "V меняет вид на вид от первого лица и обратно; настройка «Камера» показывает то же значение; героя видно только сзади" : `до V: ${JSON.stringify(v0)}; после V: ${JSON.stringify(v1)}, настройка ${set1}; после второго V: ${JSON.stringify(v2)}`);
      const w0 = await dbg("camera");
      if (b) await mouse("mouseWheel", b.x, b.y, { deltaX: 0, deltaY: 240 });
      await pause(900);
      const w1 = await dbg("camera");
      if (b) for (let n = 0; n < 12; n++) await mouse("mouseWheel", b.x, b.y, { deltaX: 0, deltaY: -240 });
      await pause(900);
      const w2 = await dbg("camera");
      if (b) for (let n = 0; n < 12; n++) await mouse("mouseWheel", b.x, b.y, { deltaX: 0, deltaY: 240 });
      await pause(300);
      const w3 = await dbg("camera");
      // back to the distance the tour began with
      if (b && w0 && w3) for (let n = Math.round(Math.abs(w0.asked - w3.asked) / 0.75); n > 0; n--) await mouse("mouseWheel", b.x, b.y, { deltaX: 0, deltaY: w0.asked < w3.asked ? -120 : 120 });
      await pause(900);
      const okWheel = !!w0 && !!w1 && !!w2 && !!w3 && w1.distance > w0.distance + 0.3 && w2.asked < w0.asked - 1 && w2.asked >= 2 && w3.asked > w0.asked + 1 && w3.asked <= 12;
      point("C5", dev, okWheel ? PASS : FAIL, w0 && w1 && w2 && w3 ? `колёсико от себя и к себе: камера с ${w0.distance.toFixed(1)} отошла на ${w1.distance.toFixed(1)}; ближе ${w2.asked.toFixed(1)} и дальше ${w3.asked.toFixed(1)} блока не идёт` : "debug.camera не ответил");
    }
    // U3, U4: the pause; C6: the sensitivity of the look; U7: the whole screen
    await checkPausing();
    await checkSensitivity();
    await checkFullscreen();
    // N7: the edge of the world is soft: the hero is stopped and does not go into nothing
    const at = await hero();
    const edge = map.game.edge;
    if (at && edge && s.id === edge.from) {
      const reached = await travel({ x: edge.x, z: edge.z, floor: at.floor });
      const there = await hero();
      let last = there, quiet = 0;
      for (const t0 = Date.now(); Date.now() - t0 < 6000 && quiet < 5; ) {
        const yaw = last.yaw;
        const dx = edge.out[0], dz = edge.out[1];
        await mover.set(dx * Math.sin(yaw) + dz * Math.cos(yaw), -dx * Math.cos(yaw) + dz * Math.sin(yaw));
        await pause(120);
        const h = await hero();
        quiet = Math.hypot(h.x - last.x, h.z - last.z) < 0.01 ? quiet + 1 : 0;
        last = h;
      }
      await mover.stop();
      const inside = last.x >= edge.bounds[0] && last.x <= edge.bounds[1] && last.z >= edge.bounds[2] && last.z <= edge.bounds[3];
      const home = await dbg("route", at.x, at.z, at.floor, 4);
      point("N7", dev, quiet >= 5 && inside && home ? PASS : FAIL, quiet >= 5 && inside && home ? "у края мира герой останавливается (невидимая граница)" : `край мира: ${reached === true ? "" : `${reached}; `}герой в ${last.x.toFixed(1)}, ${last.z.toFixed(1)}`);
      await shoot(`${dev}/edge-of-world.jpg`);
    }
    // back to where the checks began, so the state of the map is the one the tour thinks it is in
    if (h0) await travel({ x: h0.x, z: h0.z, floor: h0.floor });
  }

  /** every thing the map names in the place: reached on foot, acted on, left; the way of acting is the map's (`interaction`) */
  async function checkObjects(s) {
    const list = s.objects ?? [];
    const live = { seat: (await dbg("seats")) ?? [], chest: (await dbg("chests")) ?? [] };
    // several states of the map may be parts of one place of the game (the village, the wood and the castle's yard): what the place holds is held against all of them
    const whole = states.filter((x) => (x.room ?? x.place) === (s.room ?? s.place)).flatMap((x) => x.objects ?? []);
    const known = new Set(whole.map((o) => `${o.kind}:${o.id}`));
    const extra = [...live.seat.map((x) => `seat:${x.id} (${x.at[0].toFixed(1)}, ${x.at[2].toFixed(1)})`), ...live.chest.map((x) => `chest:${x.id}`)].filter((k) => !known.has(k.split(" ")[0]));
    if (extra.length) row(s.id, dev, `в игре есть, в карте нет: ${extra.join(", ")}`);
    if (list.length === 0) return;
    const order = [...list.filter((o) => o.kind === "chest"), ...list.filter((o) => o.kind !== "chest")];
    // without CRAWL_OBJECTS=all: the chest and the first seat of a room; on the phone in the first two rooms that have objects (the walk and the buttons are the same in the rest)
    if (!full && device.mobile && sampledRooms >= 2) {
      row(s.id, dev, `предметы: на телефоне выборочно, здесь не пробовал (в карте ${list.length})`);
      return;
    }
    sampledRooms++;
    // of the seats, the one that stands nearest the chest (or the hero): the shortest way that still tries a seat
    const from = live.chest[0]?.at ?? [(await hero()).x, 0, (await hero()).z];
    const gap = (o) => { const p = live.seat.find((x) => x.id === o.id)?.at; return p ? Math.hypot(p[0] - from[0], p[2] - from[2]) : Infinity; };
    const nearSeat = order.filter((o) => o.kind === "seat" && gap(o) < Infinity).sort((a, b) => gap(a) - gap(b)).slice(0, 1);
    const sample = full ? order : [...order.filter((o) => o.kind === "chest").slice(0, 1), ...nearSeat];
    const said = [];
    for (const o of sample) {
      if (left() < 60000) { said.push(`${o.id}: ${SKIP} (время)`); continue; }
      const how = map.interaction?.[o.kind];
      objects.tried++;
      if (!how) { objects.bad.push(`${s.id} ${o.id}: ${ABSENT} (в карте нет способа для «${o.kind}»)`); said.push(`${o.id}: ${ABSENT}`); continue; }
      // the list is asked again: what a chest gives comes after it is opened
      const same = (await dbg(o.kind === "chest" ? "chests" : "seats")) ?? [];
      const now = same.find((x) => x.id === o.id);
      if (!now) { objects.bad.push(`${s.id} ${o.id}: предмета в игре нет`); said.push(`${o.id}: в игре нет`); continue; }
      // the button acts on the nearest thing of the kind: the place to stand is one from which this thing is the nearest
      const nearest = (x, z) => same.every((q) => q.id === o.id || Math.hypot(q.at[0] - x, q.at[2] - z) > Math.hypot(now.at[0] - x, now.at[2] - z) + 0.3);
      let goal = null;
      // a thing may stand on a dais: the floor beside it is tried at the thing's own height and a few steps above it
      for (const up of [0, 0.5, 1, 1.5, 2]) {
        for (const r of how.rings ?? [1.2, 1.6, 2, 2.5]) {
          for (let a = 0; a < 12 && !goal; a++) {
            const x = now.at[0] + Math.cos((a * Math.PI) / 6) * r, z = now.at[2] + Math.sin((a * Math.PI) / 6) * r;
            if (nearest(x, z) && (await dbg("route", x, z, now.at[1] + up, 4))) goal = { x, z, floor: now.at[1] + up };
          }
          if (goal) break;
        }
        if (goal) break;
      }
      const came = goal ? await travel(goal) : "к предмету нет пути по полу";
      if (came !== true) { objects.bad.push(`${s.id} ${o.id}: не дойти (${came})`); said.push(`${o.id}: не дойти`); await fail(`${s.id}-${o.id}-reach`); continue; }
      // the hero turns to the thing, as one who looks at it
      const h = await hero();
      const want = Math.atan2(now.at[0] - h.x, now.at[2] - h.z);
      const turn = ((want - h.yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
      // and looks at it, down or up, as one who is about to touch it: the middle of the thing from where the eyes are
      const perPixel = await lookPerPixel();
      const px = Math.round(-turn / perPixel);
      const lookAt = Math.atan2(now.at[1] + (map.game.objectMiddle ?? 0.5) - (h.floor + (map.game.eye ?? 1.6)), Math.max(0.3, Math.hypot(now.at[0] - h.x, now.at[2] - h.z)));
      const py = Math.round((h.pitch - lookAt) / perPixel);
      if (Math.abs(px) >= 10 || Math.abs(py) >= 10) await drag(px, py, Math.max(4, Math.ceil(Math.max(Math.abs(px), Math.abs(py)) / 40)), 20);
      if (hasDbg("target")) {
        const t = await dbg("target");
        point("X1", dev, t === o.id || t?.id === o.id ? PASS : FAIL, t === o.id || t?.id === o.id ? "" : `${s.id}: смотрю на ${o.id}, цель ${JSON.stringify(t)}`);
      }
      if (hasUi("prompt")) {
        const p = await box("prompt");
        const fine = !!p && p.shown && p.inView && p.text.length > 0;
        point("X4", dev, fine ? PASS : FAIL, fine ? "" : `${s.id} ${o.id}: подсказки действия нет`);
      }
      const sounds0 = await dbg("sounds");
      let why = true;
      const ctx = {};
      for (const d of how.act) { why = await step(d, ctx); if (why !== true) break; }
      await pause(500);
      const expr = (how.active ?? "false").split("{id}").join(o.id).split("{place}").join(h.place);
      const active = why === true && (await ev(`__crawl.is(${JSON.stringify(expr)})`));
      if (hasDbg("sounds")) {
        const sounds1 = await dbg("sounds");
        point("X8", dev, sounds1 > sounds0 ? PASS : FAIL, sounds1 > sounds0 ? "" : `${s.id} ${o.id}: действие без звука`);
      }
      if (!active) {
        objects.bad.push(`${s.id} ${o.id}: «${o.verb}» не сработало${why === true ? "" : ` (${why})`}`);
        said.push(`${o.id}: не сработало`);
        await fail(`${s.id}-${o.id}-act`);
        continue;
      }
      if (ctx.scrolled) said.push(`${o.id}: кнопка действия была за краем панели`);
      if (o.kind === "seat" && byId.get("action.sit") && !visited.has("action.sit")) {
        visited.add("action.sit");
        await shoot(`${dev}/action.sit.jpg`);
        await checkSitting();
      } else if (o.kind === "seat" && objects.ok < 3) await shoot(`${dev}/seat-${s.id}-${o.id}.jpg`);
      if (o.kind === "chest") {
        if (hasUi("opened.notice")) {
          const n = await box("opened.notice");
          const told = !!n && n.shown && n.text.length > 0;
          point("U10", dev, told && n.inView ? PASS : FAIL, told && n.inView ? `сообщение стоит поверх картинки игры: «${n.text}»` : told ? "сообщение есть, но за краем экрана: его не видно" : `${s.id}: сундук открыт, сообщения нет`);
        } else point("U10", dev, ABSENT);
        await shoot(`${dev}/chest-${s.id}.jpg`);
      }
      let leftOk = true;
      if (how.leave) {
        let w2 = true;
        for (const d of how.leave) { w2 = await step(d, {}); if (w2 !== true) break; }
        await pause(400);
        leftOk = w2 === true && (await ev(`__crawl.is(${JSON.stringify((how.left ?? "true").split("{id}").join(o.id))})`));
        if (!leftOk) { objects.bad.push(`${s.id} ${o.id}: из действия не выйти`); await fail(`${s.id}-${o.id}-leave`); await tapKey("Escape"); }
        // after the way out the hero stands where it can walk away
        const door = Object.values((await dbg("spawns")) ?? {})[0];
        if (leftOk && door && !(await dbg("route", door[0], door[1], door[2], 8))) {
          row(s.id, dev, `${o.id}: после выхода из действия от героя нет пути к двери`);
          await fail(`${s.id}-${o.id}-stuck-after`);
        }
      }
      if (leftOk) objects.ok++;
      said.push(`${o.id}: ${leftOk ? "действует" : "не выйти"}`);
      if (!device.mobile) await drag(12, 0, 2, 20);
    }
    const good = said.filter((x) => x.endsWith("действует")).length;
    row(s.id, dev, `предметы: ${good} из ${sample.length} действуют${full ? "" : ` (выборочно, в карте ${list.length})`}${good < sample.length ? `: ${said.filter((x) => !x.endsWith("действует")).join("; ")}` : ""}`);
  }

  /** the hero sits: the ways out of the action (X6), and whether the keys come back after a button of the panel was pressed */
  async function checkSitting() {
    if (device.mobile) {
      point("X3", dev, NA, "клавиатура");
      const b = await box("walk.stand");
      point("X6", dev, b && b.shown && b.inView ? PASS : FAIL, b && b.shown && b.inView ? "кнопка «Встать» на экране" : "кнопки выхода из действия на экране нет");
      return;
    }
    // the hero sits. Escape goes one step back from the action: the hero stands up, and no pause is opened
    await tapKey("Escape");
    await pause(400);
    let byEsc = (await hero())?.sitting === null;
    const afterEsc = await gameState();
    let escNote = "";
    if (inPause(afterEsc)) {
      // the browser let the mouse go on Escape and the pause came instead: said as it is, and the hero is stood up by the key of action
      escNote = " (Esc отпустил захваченную мышь и открыл паузу)";
      byEsc = false;
      await resume();
    }
    // the same key that sat the hero down sits it again and stands it up
    if (!(await hero())?.sitting) { await tapKey("KeyF"); await pause(450); }
    const again = (await hero())?.sitting ?? null;
    await tapKey("KeyF");
    await pause(400);
    const byF = !!again && (await hero())?.sitting === null;
    point("X6", dev, byF && byEsc ? PASS : FAIL, byF && byEsc ? "из сидения выходят и F, и Esc; Esc при этом паузу не открывает" : `из сидения: F ${byF ? "выходит" : "не выходит"}, Esc ${byEsc ? "выходит" : "не выходит"}${escNote}`);
    // X3: one key F for the action: beside a seat, looking at it, F sits (the seats and the chests; the other kinds of things are X9)
    point("X3", dev, again ? PASS : ABSENT, again ? "F садится и встаёт, открывает сундук; для остальных видов предметов действия нет (X9)" : "клавиша F не сажает; действие только кнопкой на экране или нажатием на предмет");
    // the hero is seated again, as the one who called this left it
    if (!(await hero())?.sitting) { for (const d of map.interaction.seat.act) await step(d, {}); await pause(450); }
  }

  /* ----- the tour ----- */
  async function visit(id) {
    const s = byId.get(id);
    visited.add(id);
    const at = await hero();
    log(`${dev}: ${id}${at ? ` (герой ${at.x.toFixed(1)}, ${at.z.toFixed(1)}, пол ${at.floor})` : ""}`);
    await checkState(s);
    if (cur !== id) {
      const back = await goState(id);
      if (back !== true) return;
    }
    if (s.reload && !reloaded) await reloadHere(s);
    if (UNTIL && UNTIL === id) { stopTour = true; return; }
    // in a short run that begins at a named state (CRAWL_START) the states of its own kind are gone to before the others, so the run stays about them
    const near = (e) => (START && byId.get(targetOf(e))?.kind === byId.get(START)?.kind ? 0 : 1);
    for (const e of edges.filter((x) => matches(x.from, id) && !x.shortcut && x.to !== "back").sort((a, b) => (START ? near(a) - near(b) : 0))) {
      if (stopTour || left() < 45000) return;
      const target = targetOf(e);
      const to = byId.get(target);
      if (!to || to.present === false || visited.has(target)) continue;
      if (cur !== id && (await goState(id)) !== true) return;
      if ((await take(e)) !== true) continue;
      await visit(target);
    }
  }
  let stopTour = false;
  let reloaded = false;
  /** the page is reloaded in the middle of the way: the place, the turn and the settings come back (I9) */
  async function reloadHere(s) {
    reloaded = true;
    // a setting is changed before the reload, so that "the same after it" is not the value every page begins with
    const key = map.game.sensitivity?.setting;
    let changed = null;
    if (hasUi("settings.sensitivity") && key && (await openPause())) {
      changed = await setSlider("settings.sensitivity", key, map.game.sensitivity.default * 1.5);
      await resume();
    }
    // the hero is turned a little and stands a moment, as a player who looks round before leaving
    await drag(device.mobile ? 60 : 90, 0, 6, 25);
    await pause(400);
    const a = await hero();
    const settings0 = await dbg("settings");
    await mover.stop();
    await tab.send("Page.reload");
    await pause(1200);
    for (const t0 = Date.now(); Date.now() - t0 < 12000; ) {
      if (await ev(`document.readyState === "complete" && typeof __crawl === "object" && !!document.querySelector("[data-slot]")`)) break;
      await pause(200);
    }
    // a start screen stands in the way: "continue" is pressed, as a player does, and the walk is waited for
    let offered = "ничего";
    for (const t0 = Date.now(); Date.now() - t0 < 12000 && offered === "ничего"; ) {
      for (const name of ["start.continue", "start.play"]) if (offered === "ничего" && hasUi(name) && (await vis(name))) { offered = name === "start.continue" ? "«Продолжить»" : "«Играть» (сохранения игра не увидела)"; await shoot(`${dev}/start-after-reload.jpg`); await press(name); }
      if (offered === "ничего") await pause(200);
    }
    await waitGame(inWalk, 20000);
    await pause(500);
    const b = await hero();
    const same = !!a && !!b && a.place === b.place && Math.hypot(a.x - b.x, a.z - b.z) < 1.5 && Math.abs(a.yaw - b.yaw) < 0.3;
    const now = await whereAmI();
    point("S1", dev, same ? PASS : FAIL, same ? `после обновления страницы стартовый экран предлагает ${offered}; одно нажатие, и герой там же (${b.place} ${b.x.toFixed(1)}, ${b.z.toFixed(1)}) с тем же поворотом` : `после обновления страницы в «${s.title}» (${a ? `${a.place} ${a.x.toFixed(1)}, ${a.z.toFixed(1)}, поворот ${a.yaw.toFixed(2)}` : "?"}) стартовый экран предлагает ${offered}, игрок оказывается в «${byId.get(now)?.title ?? now ?? "неизвестно где"}»${b ? ` (${b.place} ${b.x.toFixed(1)}, ${b.z.toFixed(1)}, поворот ${b.yaw.toFixed(2)})` : ""}`);
    if (!hasDbg("settings")) point("S2", dev, ABSENT, "настроек в сборке нет");
    else {
      const settings1 = await dbg("settings");
      const kept = JSON.stringify(settings0) === JSON.stringify(settings1) && (changed === null || (settings1 ?? {})[key] === changed);
      const moved = changed !== null && changed !== map.game.sensitivity.default;
      point("S2", dev, kept && moved ? PASS : kept ? SKIP : FAIL, kept ? (moved ? `чувствительность, выставленная на ${changed}, после обновления страницы та же` : "настройку перед обновлением изменить не удалось") : `до обновления ${JSON.stringify(settings0)}, после ${JSON.stringify(settings1)}`);
      // the value every page begins with is put back, so the rest of the crawl turns the look as it counts
      if (moved && (await openPause())) { await setSlider("settings.sensitivity", key, map.game.sensitivity.default); await resume(); }
    }
    if (!same) await fail(`reload-${s.id}`);
    cur = now ?? cur;
    row(s.id, dev, `обновление страницы: ${same ? "место и поворот те же" : `игрок попал в «${byId.get(now)?.title ?? now}»`}`);
    if (cur !== s.id) {
      // back to the place, by any way the game has (a jump by the map counts here: the way on foot was walked already)
      for (const e of edges) if (e.shortcut) e.cheap = true;
      const back = await goStateCheap(s.id);
      if (back !== true) log(`${dev}: после обновления не вернулся в ${s.id}: ${back}`);
    }
  }
  async function goStateCheap(id) {
    const path = (() => {
      const best = new Map([[cur, []]]);
      const open = [cur];
      while (open.length) {
        const at = open.shift();
        if (at === id) return best.get(at);
        for (const e of edges) {
          const next = targetOf(e);
          if (!matches(e.from, at) || e.to === "back" || !next || e.tested === false || best.has(next)) continue;
          best.set(next, [...best.get(at), e]);
          open.push(next);
        }
      }
      return null;
    })();
    if (!path) return "нет пути";
    for (const e of path) if ((await take(e)) !== true) return e.why ?? "не пройден";
    return true;
  }

  /* ----- the run of the device ----- */
  const root = states.find((s) => s.root);
  // U2: what is on the page from the first moment to the picture: a loading screen, never an empty page
  await tab.send("Page.navigate", { url: `${site}${map.game.page}` });
  // a page is not empty when it shows words, a picture, or the mark that stands until the app is brought (three squares with no words: the language is not known yet)
  const seen = [];
  for (const t0 = Date.now(); Date.now() - t0 < 12000; ) {
    let now = null;
    try {
      now = await ev(`(() => { const w = document.querySelector('[data-slot="stage-world"]'); const C = window.__crawl; return { doc: document.readyState, here: location.protocol.startsWith("http"), stage: !!w, canvas: !!(w && w.querySelector("canvas")), loading: !!C && C.has("loading") && C.vis("loading"), screen: !!C && C.has("loading.screen") && C.vis("loading.screen"), boot: !!C && C.has("boot") && C.vis("boot"), start: !!C && ((C.has("start.play") && C.vis("start.play")) || (C.has("start.continue") && C.vis("start.continue"))), text: document.body ? document.body.innerText.trim().length : 0 }; })()`);
    } catch { /* the page is between two documents */ }
    if (now) seen.push(now);
    if ((now?.canvas || now?.start) && seen.length > 6) break;
    await pause(60);
  }
  // the tab stands on its empty first page until the server has answered: that wait is not the game's page, and is not counted as an empty one
  const blank = seen.filter((x) => x.here && x.text === 0 && !x.canvas && !x.boot).length;
  const sawLoading = seen.some((x) => x.loading || x.screen);
  const sawScreen = seen.some((x) => x.screen);
  const sawBoot = seen.some((x) => x.boot);
  await pause(800);
  setup.gpu ||= (await ev(`(() => { try { const c = document.createElement("canvas"); const g = c.getContext("webgl2"); const e = g.getExtension("WEBGL_debug_renderer_info"); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : "неизвестно"; } catch (err) { return "нет WebGL2"; } })()`)) ?? "";
  // U1: the start screen with "play"; and from it one press brings the walk
  const startShown = hasUi("start.play") && (await vis("start.play"));
  if (startShown) await shoot(`${dev}/first-start.jpg`);
  // the same when the walk is entered: is the place of the picture ever empty (neither the picture nor a loading screen on it)
  let emptyWalk = 0, walkSamples = 0, cover = 0, onePress = false, firstLock = null;
  if (startShown) {
    const t0 = Date.now();
    await press("start.play");
    for (; Date.now() - t0 < 20000; ) {
      const now = await ev(`(() => { const w = document.querySelector('[data-slot="stage-world"]'); const C = window.__crawl; return { canvas: !!(w && w.querySelector("canvas")), loading: (C.has("loading") && C.vis("loading")) || (C.has("loading.screen") && C.vis("loading.screen")), hero: !!C.hero(), state: C.dbg("state") }; })()`);
      walkSamples++;
      if (now.loading) cover++;
      if (!now.canvas && !now.loading) emptyWalk++;
      if (now.hero && now.state === "walk" && walkSamples > 8) { onePress = true; break; }
      await pause(40);
    }
    measures.push(`${dev} | от нажатия «Играть» до прогулки | ${((Date.now() - t0) / 1000).toFixed(1)} с | экран загрузки стоял ${cover} из ${walkSamples} замеров`);
    firstLock = hasDbg("locked") ? await dbg("locked") : null;
    await pause(400);
    await shoot(`${dev}/first-walk.jpg`);
  }
  point("U1", dev, hasUi("start.play") ? (startShown && onePress ? PASS : FAIL) : ABSENT, hasUi("start.play") ? (startShown ? (onePress ? `стартовый экран с «Играть»; одно нажатие приводит в прогулку${device.mobile ? "" : `; мышь после нажатия ${firstLock ? "захвачена" : "не захвачена (браузер обходчика её не дал)"}`}` : "после нажатия «Играть» прогулка не началась за 20 с") : "кнопки «Играть» на экране нет") : "страница сразу открывает облёт замка с панелью");
  const u2 = sawScreen && blank <= 2 && emptyWalk === 0 ? PASS : sawLoading || sawBoot || blank > 2 || emptyWalk > 0 ? FAIL : ABSENT;
  point("U2", dev, u2, `экран загрузки игры ${sawScreen ? "показывается" : "не показался"}; до него ${blank > 2 ? `страница пуста (${blank} замеров из ${seen.length})` : sawBoot ? "стоит знак загрузки сайта (три квадрата)" : "страница не пуста"}; при входе в прогулку место картинки ${emptyWalk > 0 ? `на время пустое (${emptyWalk} замеров из ${walkSamples})` : "не пустует"}`);
  const loadingState = states.find((s) => s.transient);
  if (loadingState) row(loadingState.id, dev, sawLoading ? "показывается сам, пока грузится игра; уходит сам" : "за время загрузки ни разу не показался");

  // the crawl by night: the time is put to the night and stopped in the settings, as a player does it, before the tour; the settings are kept, so every page of the tour opens by night
  if (NIGHT) {
    let set = false;
    if (hasUi("settings.time.night") && hasUi("settings.cycle") && hasDbg("time") && inWalk(await gameState()) && (await openPause())) {
      if (((await dbg("settings")) ?? {}).cycle === true) await press("settings.cycle");
      await press("settings.time.night");
      await pause(2800);
      const t = await dbg("time");
      set = !!t && t.night > 0.98 && t.cycle === false;
      await resume();
    }
    measures.push(`${dev} | ночной прогон | ${set ? "в настройках поставлена «Ночь», галочка «Смена дня и ночи» снята: весь обход идёт ночью" : "ночь в настройках поставить не удалось: обход идёт как днём"}`);
    if (!set) finding("стоп", `настройки, ${device.name}`, "«Ночь» и снятая галочка держат ночь", "ночь поставить не удалось", "пауза, настройки, «Ночь», снять галочку", "W1; путь 10 приёмки; T6");
  }

  // the tour begins at the root state, by its address
  await step({ goto: root.address, wait: 2500 });
  cur = root.id;
  if (!(await isIn(root))) { row(root.id, dev, "по адресу состояние не наступило"); await fail(`${root.id}-enter`); }
  // the check of the layout instead of the tour: every state is come to by the shortest way of the map and looked at by castle-layout.mjs
  if (LAYOUT) {
    for (const e of edges) if (e.shortcut) e.cheap = true;
    await layoutTour({ tab, ev, dev, device, map, states, isIn, go: async (id) => (cur === id ? true : goStateCheap(id)), log, left, out: OUT });
    await mover.stop();
    await tab.close();
    return;
  }
  // CRAWL_START=<state id>: the tour begins at that state, come to by the nearest way from the root (for the one who writes a task about it)
  if (START && byId.get(START) && START !== root.id) {
    visited.add(root.id);
    const went = await goState(START);
    if (went === true) await visit(START);
    else log(`${dev}: до ${START} не дошёл: ${went}`);
  } else await visit(root.id);
  // the ways that the tour did not take: each is taken once, from the nearest state it leaves
  const tried = new Set();
  for (;;) {
    if (stopTour || left() < 40000) break;
    // the nearest of the ways not yet taken
    let pick = null;
    for (const e of edges) {
      if (e.tested !== null || tried.has(e)) continue;
      // on the phone, in the whole crawl, two of the jumps by the map are taken (each is the same button of the same plan)
      if (e.shortcut && device.mobile && !full && jumps >= 2) continue;
      const to = byId.get(targetOf(e));
      if (e.to !== "back" && (!to || to.present === false)) continue;
      const fromId = e.from.endsWith("*") ? (matches(e.from, cur) ? cur : [...visited].find((v) => matches(e.from, v))) : e.from;
      if (!fromId || byId.get(fromId)?.present === false) continue;
      // of two ways as near, the one on foot is taken before a button of the panel or a jump: the button would take the crawler away from the ways on foot that are left
      const cost = costTo(cur, fromId) + (e.shortcut ? 8 : e.from.endsWith("*") ? 4 : 0);
      if (cost < Infinity && (!pick || cost < pick.cost)) pick = { e, fromId, cost };
    }
    if (!pick) break;
    tried.add(pick.e);
    if (pick.e.shortcut) jumps++;
    if ((await goState(pick.fromId)) !== true) continue;
    if (pick.e.to === "back" && !before) continue;
    await take(pick.e);
    if (pick.e.tested && !visited.has(cur) && byId.get(cur)) await visit(cur);
  }

  /* ----- the lines of the states ----- */
  for (const s of states) {
    if (s.present === false) { row(s.id, dev, ABSENT); continue; }
    if (s.transient) continue;
    if (!visited.has(s.id)) { row(s.id, dev, `не дошёл${left() < 45000 ? " (время)" : ""}`); continue; }
    const into = edges.filter((e) => e.to === s.id);
    const out = edges.filter((e) => matches(e.from, s.id));
    const tell = (list) => {
      // a way that leaves every state of a kind (a button of the panel) is taken once, from one of them, and said so
      const own = list.filter((e) => !e.from.endsWith("*") || e.testedFrom === s.id), shared = list.filter((e) => !own.includes(e));
      const ok = own.filter((e) => e.tested === true).length, bad = own.filter((e) => e.tested === false), none = own.filter((e) => e.tested === null).length;
      const common = shared.length ? ` и ${shared.length} общих (из любого места прогулки: пауза; пройдены из другого состояния: ${shared.filter((e) => e.tested === true).length})` : "";
      return `${ok} из ${own.length}${bad.length ? `, не пройдено: ${bad.map((e) => `«${e.how}» (${e.why})`).join("; ")}` : ""}${none ? `, не пробовал: ${none}` : ""}${common}`;
    };
    if (!rows.get(s.id)?.[dev]) row(s.id, dev, "");
    if (into.length + out.length === 0) rows.get(s.id)[dev].unshift("вход и выход проверены на предметах (X6, X9)");
    else rows.get(s.id)[dev].unshift(`входы пройдены: ${s.root ? "по адресу и " : ""}${tell(into)}`, `выходы пройдены: ${tell(out)}`);
  }

  /* ----- the points of the baseline that are told from the whole tour ----- */
  const places = states.filter((s) => s.kind === "place" && s.present !== false);
  const rooms = places.filter((s) => s.room);
  const doorIn = (s) => edges.filter((e) => e.to === s.id && e.do.some((d) => d.door));
  const doorOut = (s) => edges.filter((e) => e.from === s.id && e.do.some((d) => d.door));
  const noIn = rooms.filter((s) => !doorIn(s).some((e) => e.tested === true));
  const noOut = rooms.filter((s) => !doorOut(s).some((e) => e.tested === true) || doorOut(s).some((e) => e.tested === false));
  const all = !stopTour && left() >= 40000;
  point("N1", dev, noIn.length ? (all ? FAIL : SKIP) : PASS, noIn.length ? `дверью не вошёл: ${noIn.map((s) => s.title).join(", ")}` : "в каждую комнату обходчик вошёл через дверь ходьбой");
  point("N2", dev, noOut.length ? (all ? FAIL : SKIP) : PASS, noOut.length ? `дверью не вышел: ${noOut.map((s) => s.title).join(", ")}` : "из каждой комнаты обходчик вышел через дверь ходьбой");
  const nest = byId.get(map.game.dragonPlace);
  point("N3", dev, nest && doorIn(nest).some((e) => e.tested === true) ? PASS : all ? FAIL : SKIP, nest && doorIn(nest).some((e) => e.tested === true) ? "обходчик входит через дверь на галерее вестибюля; виден ли вход игроку, решает линза" : "на площадку дракона обходчик не вошёл");
  const outward = edges.filter((e) => (map.game.wayOut ?? []).some((w) => w[0] === e.from && w[1] === e.to && e.do));
  point("N4", dev, outward.length && outward.every((e) => e.tested === true) ? PASS : all ? FAIL : SKIP, outward.every((e) => e.tested === true) ? "из замка наружу, через лес к деревне ходьбой; на экран деревни ведёт пункт «Выйти в деревню» в паузе" : `не пройдено: ${outward.filter((e) => e.tested !== true).map((e) => `${e.from} → ${e.to}`).join(", ")}`);
  const modes = states.filter((s) => s.kind === "mode" && s.present !== false);
  const badModes = [];
  for (const s of modes) {
    const outs = edges.filter((e) => matches(e.from, s.id) && e.tested === true);
    const esc = outs.some((e) => e.do.some((d) => d.key === "Escape"));
    const lacks = [...(outs.length < 2 ? [`выход один`] : []), ...(esc ? [] : ["Esc не выходит"]), ...(s.switch_rooms === false ? ["комнаты не переключаются"] : []), ...(s.dead_end ? [s.dead_end] : [])];
    if (lacks.length) badModes.push(`${s.id}: ${lacks.join(", ")}`);
  }
  point("N5", dev, modes.length === 0 ? ABSENT : badModes.length ? FAIL : PASS, badModes.join("; "));
  point("M5", dev, climbed ? PASS : all ? FAIL : SKIP, climbed ? "лестница вестибюля пройдена ходьбой, без прыжка" : "на лестницу обходчик не поднялся");
  {
    // M7: the point the hero is put back at is known, is in the place the hero is in and can be stood on; the putting back itself (a fall out of the ground, a pocket) is held by the checks without a browser (src/castle/walk/hero.test.ts), as the crawler never moves the hero by a command
    const ok = safeSeen.length > 0 && safeBad.length === 0;
    point("M7", dev, hasDbg("safe") ? (safeSeen.length === 0 ? SKIP : ok ? PASS : FAIL) : ABSENT, hasDbg("safe") ? (ok ? `точка возврата есть в каждом из ${safeSeen.length} мест, она в месте героя и на ней можно стоять; сам возврат (падение за мир, зажатое место) проверяют тесты без браузера (src/castle/walk/hero.test.ts)` : safeBad.join("; ")) : "возврата в безопасную точку нет (debug.safe)");
    if (cameraSeen.length) row("walk.village", dev, `вид камеры по местам: ${cameraSeen.join(", ")}`);
  }
  if (!points.get("M6")?.[dev]) point("M6", dev, SKIP);
  for (const id of ["C4"]) if (!points.get(id)?.[dev]) point(id, dev, device.mobile && !hasDbg("cameraInside") ? ABSENT : ABSENT, "камера от первого лица, debug.cameraInside нет");
  point("C6", dev, hasUi("settings.sensitivity") ? SKIP : ABSENT);
  if (!points.get("X1")?.[dev]) point("X1", dev, hasDbg("target") ? SKIP : ABSENT, hasDbg("target") ? "" : "цели взгляда нет: рамка появляется под указателем мыши (debug.target нет)");
  if (!points.get("X3")?.[dev]) point("X3", dev, SKIP);
  if (!points.get("X4")?.[dev]) point("X4", dev, hasUi("prompt") ? SKIP : ABSENT, hasUi("prompt") ? "" : "подсказки с клавишей F у предмета нет; есть кнопки «Сесть», «Открыть» в панели");
  if (!points.get("X6")?.[dev]) point("X6", dev, SKIP);
  if (!points.get("X8")?.[dev]) point("X8", dev, hasDbg("sounds") ? SKIP : ABSENT, hasDbg("sounds") ? "" : `счётчика звуков нет (debug.sounds); звуковых контекстов страница создала: ${await ev(`__crawl.audio.made`)}`);
  const kinds = map.game.expectedObjects ?? [];
  const lackKinds = kinds.filter((k) => !map.interaction?.[k.kind]);
  point("X9", dev, objects.tried === 0 ? SKIP : objects.bad.length || lackKinds.length ? FAIL : PASS,
    `действуют ${objects.ok} из ${objects.tried} опробованных${full ? "" : " (выборочно)"}${objects.bad.length ? `; ${objects.bad.slice(0, 6).join("; ")}${objects.bad.length > 6 ? ` и ещё ${objects.bad.length - 6}` : ""}` : ""}${lackKinds.length ? `; в сборке не действуют вовсе: ${lackKinds.map((k) => k.title).join(", ")}` : ""}`);
  for (const [id, name] of [["U5", "settings"], ["U6", "controls.list"]]) point(id, dev, hasUi(name) ? SKIP : ABSENT);
  if (hasUi("settings") && hasDbg("settings") && !stopTour && left() > 25000) {
    // every setting the map names is changed in the menu of the pause, as a player changes it, and the game's own record of the settings changes; then it is put back.
    // a setting of the description that the map has no element for is not in the menu yet (the task that makes it act switches it on)
    const names = Object.keys(map.ui).filter((n) => n.startsWith("settings."));
    const missing = names.filter((n) => !map.ui[n]).map((n) => n.slice("settings.".length));
    const dead = [], alive = [], unsure = [];
    const there = inPause(await gameState()) || (byId.get("menu.pause")?.present !== false && (await goState("menu.pause")) === true);
    if (there) {
      await shoot(`${dev}/settings-all.jpg`);
      for (const name of names.filter((n) => map.ui[n])) {
        const id = name.slice("settings.".length);
        if (!(await vis(name))) {
          // a setting that the device cannot do is not shown to it (the whole screen on a phone that has none)
          if (!(device.mobile && id === "fullscreen")) dead.push(`${id} (в меню не видно)`);
          continue;
        }
        const before = (await dbg("settings")) ?? {};
        const range = await ev(`(() => { const el = __crawl.q(${JSON.stringify(name)}); return el && el.type === "range" ? { min: Number(el.min), max: Number(el.max) } : null; })()`);
        const key = id.split(".")[0];
        // a button of a choice that is chosen already changes nothing when it is pressed, and that is no dead button: another button of the same choice is pressed first, and this one
        // must bring the value back
        const option = id.includes(".") ? id.slice(key.length + 1) : null;
        const sibling = option !== null && before[key] === option ? names.find((n) => n !== name && n.startsWith(`settings.${key}.`) && map.ui[n]) : null;
        if (sibling) { await press(sibling); await pause(300); }
        const from = sibling ? ((await dbg("settings")) ?? {}) : before;
        if (range) await setSlider(name, key, before[key] > (range.min + range.max) / 2 ? range.min + (range.max - range.min) * 0.2 : range.min + (range.max - range.min) * 0.8);
        else await press(name);
        await pause(600);
        const after = (await dbg("settings")) ?? {};
        if (JSON.stringify(after) !== JSON.stringify(from) && (option === null || after[key] === option)) {
          alive.push(id);
          if (range) await setSlider(name, key, before[key]);
          else if (typeof before[key] === "boolean") await press(name);
          // a choice is put back to the option it had
          else if (option !== null && before[key] !== option && map.ui[`settings.${key}.${before[key]}`]) await press(`settings.${key}.${before[key]}`);
          await pause(400);
        } else if (id === "fullscreen" && !(await ev(`document.fullscreenEnabled === true`))) unsure.push(id);
        else if (id === "fullscreen" && points.get("U7")?.[dev]?.s === SKIP) unsure.push(id);
        else dead.push(id);
      }
    }
    point("U5", dev, !there ? SKIP : dead.length || missing.length ? FAIL : PASS,
      !there ? "до паузы обходчик не дошёл" : `меняют запись настроек игры: ${alive.join(", ") || "ни одна"}${dead.length ? `; ничего не меняют: ${dead.join(", ")}` : ""}${unsure.length ? `; не проверить в браузере обходчика: ${unsure.join(", ")}` : ""}${missing.length ? `; в меню ещё нет (их включают задачи T2, T6, T8): ${missing.join(", ")}` : ""}`);
    if (there && inPause(await gameState())) { await resume(); cur = (await whereAmI()) ?? cur; }
  }
  if (!points.get("U8")?.[dev]) point("U8", dev, hasUi("place.name") ? SKIP : ABSENT, hasUi("place.name") ? "" : "названия места на экране нет");
  if (!points.get("U10")?.[dev]) point("U10", dev, hasUi("opened.notice") ? SKIP : ABSENT);
  point("S3", dev, PASS, "");
  const foreign = await ev(`performance.getEntriesByType("resource").map((r) => r.name).filter((n) => !n.startsWith(location.origin) && !n.startsWith("data:") && !n.startsWith("blob:"))`);
  if (foreign.length) point("S3", dev, FAIL, `страница обращалась наружу: ${foreign.slice(0, 3).join(", ")}`);
  else points.get("S3")[dev].note = "за обход страница не обращалась никуда, кроме своего адреса; запись лежит в localStorage";
  if (!points.get("S1")?.[dev]) point("S1", dev, SKIP);
  if (!points.get("S2")?.[dev]) point("S2", dev, hasDbg("settings") ? SKIP : ABSENT, hasDbg("settings") ? "" : "настроек в сборке нет");
  if (device.mobile) {
    if (!points.get("D1")?.[dev]) point("D1", dev, SKIP);
    if (!hasUi("rotate")) point("D3", dev, ABSENT, "в книжной ориентации просьбы повернуть нет");
    else {
      await tab.send("Emulation.setDeviceMetricsOverride", { width: device.height, height: device.width, deviceScaleFactor: 1, mobile: true });
      await pause(500);
      const asks = await vis("rotate");
      await shoot(`${dev}/portrait.jpg`);
      await tab.send("Emulation.setDeviceMetricsOverride", { width: device.width, height: device.height, deviceScaleFactor: 1, mobile: true });
      point("D3", dev, asks ? PASS : FAIL, asks ? "" : "в книжной ориентации просьбы повернуть нет");
    }
  } else {
    point("D3", dev, NA);
  }
  /** the walk, come back to from wherever the tour ended (the checks of the time and the sound are made in it and in its pause) */
  const toWalk = async () => {
    if (inPause(await gameState())) await resume();
    if (inWalk(await gameState())) return true;
    const place = lastPlace ?? map.game.firstPlace;
    return !!place && (await goState(place)) === true && inWalk(await gameState());
  };
  const hideTab = () => ev(`(() => { Object.defineProperty(document, "visibilityState", { get: () => "hidden", configurable: true }); Object.defineProperty(document, "hidden", { get: () => true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); return 1; })()`);
  const showTab = () => ev(`(() => { delete document.visibilityState; delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); return 1; })()`);

  /* ----- W1: the time of day. it goes by itself with the tick, stands under a pause and without the tick, and the buttons bring the day and the night smoothly ----- */
  const timeUi = hasDbg("time") && hasDbg("daylight") && hasUi("settings.time.night") && hasUi("settings.time.day") && hasUi("settings.cycle");
  if (!timeUi) point("W1", dev, ABSENT, "время суток само не идёт; ночь включает только кнопка во взрослом виде страницы");
  else if (NIGHT) point("W1", dev, SKIP, "ночной прогон: время поставлено на ночь и стоит; настройки времени проверяет дневной прогон");
  else if (left() < 45000 || !(await toWalk())) point("W1", dev, SKIP, "на проверку времени суток не хватило времени обхода или обходчик не вернулся в прогулку");
  else {
    const bad = [];
    let lightChange = "";
    const NEAR = 0.02;
    const time = () => dbg("time");
    const gone = (a, b) => ((b.phase - a.phase) % 1 + 1) % 1;
    // with the tick the time goes by itself while the hero is led, at the pace of the round
    const w0 = await time();
    await pause(1500);
    const w1 = await time();
    const pace = gone(w0, w1) * w0.cycleSeconds;
    if (!w0.cycle) bad.push("галочка «Смена дня и ночи» в начале снята");
    else if (!(w0.running && pace > 0.7 && pace < 4)) bad.push(`с галочкой время в прогулке не идёт своим ходом (за 1,5 с прошло ${pace.toFixed(2)} с игрового круга)`);
    // under the pause it stands
    if (!(await openPause())) bad.push("пауза не открылась");
    else {
      const p0 = await time();
      await pause(1000);
      const p1 = await time();
      if (p0.running || p1.phase !== p0.phase) bad.push("на паузе время идёт");
      // "night": what is shown goes there over a couple of seconds, not at once
      const a = await dbg("daylight");
      const lumaDay = await luma();
      await press("settings.time.night");
      await pause(600);
      const mid = await dbg("daylight");
      await pause(2800);
      const b = await dbg("daylight");
      const lumaNight = await luma();
      await shoot(`${dev}/time-night-menu.jpg`);
      if (!(b > 0.98)) bad.push(`кнопка «Ночь» ночь не приносит (число ночи ${a} → ${b})`);
      else if (!(mid > a + NEAR && mid < b - NEAR)) bad.push(`время суток меняется скачком (число ночи через 0,6 с: ${mid})`);
      // the picture under the menu follows: outside it goes dark; in a room the lamps come up as the daylight goes, so there it is held only that the picture has changed
      const outside = (await hero())?.place === "world";
      const differ = lumaDay && lumaNight ? lumaDay.px.reduce((s, y, i) => s + Math.abs(y - lumaNight.px[i]), 0) / lumaDay.px.length : null;
      if (differ === null) bad.push("снимок экрана для сравнения дня и ночи не прочитан");
      else if (outside && !(lumaNight.mean < lumaDay.mean * 0.9)) bad.push(`картинка под меню ночью не темнее, чем днём (яркость ${lumaDay.mean} → ${lumaNight.mean})`);
      else if (!outside && !(differ > 1.5)) bad.push(`картинка комнаты под меню от смены дня на ночь не изменилась (точки экрана отличаются в среднем на ${differ.toFixed(1)} из 255)`);
      lightChange = `${outside ? "снаружи" : "в комнате"}, точки экрана отличаются в среднем на ${differ === null ? "?" : differ.toFixed(1)} из 255`;
      if (((await dbg("settings")) ?? {}).time !== "night") bad.push("настройка «Время суток» после «Ночь» не night");
      if (hasDbg("saved") && ((await dbg("saved"))?.settings ?? {}).time !== "night") bad.push("выбранное время суток не сохранено");
      // the "?" beside the tick opens its note, and closes it
      if (hasUi("help.cycle")) {
        await press("help.cycle");
        const note = await box("help.cycle.note");
        if (!(note && note.shown && note.text.length > 10)) bad.push("значок «?» у галочки пояснение не открывает");
        else row("menu.pause", dev, `«?» у галочки «Смена дня и ночи» открывает пояснение: «${note.text}»`);
        await press("help.cycle");
      } else bad.push("значка «?» у галочки нет в карте");
      // without the tick the time stands where it was put, in the walk as well
      await press("settings.cycle");
      if (((await dbg("settings")) ?? {}).cycle !== false) bad.push("галочка «Смена дня и ночи» не снимается");
      await resume();
      await pause(500);
      await shoot(`${dev}/time-night.jpg`);
      const s0 = await time();
      await pause(1200);
      const s1 = await time();
      if (s0.running || s1.phase !== s0.phase || !(s1.night > 0.98)) bad.push("без галочки время в прогулке не стоит на выбранной ночи");
      // the tick put back: the time goes on from the point that was chosen
      if (await openPause()) {
        await press("settings.cycle");
        await resume();
        const r0 = await time();
        await pause(1200);
        const r1 = await time();
        if (!(r0.cycle && r0.running && gone(r0, r1) > 0 && gone(s1, r1) < 0.05)) bad.push("с возвращённой галочкой время не идёт дальше от выбранной точки");
      }
      // "day" brings the day back, as smoothly
      if (await openPause()) {
        await press("settings.time.day");
        await pause(600);
        const mid2 = await dbg("daylight");
        await pause(2800);
        const d = await dbg("daylight");
        if (!(d < NEAR)) bad.push(`кнопка «День» день не возвращает (число ночи ${d})`);
        else if (!(mid2 > d + NEAR && mid2 < 1 - NEAR)) bad.push(`к дню время переходит скачком (число ночи через 0,6 с: ${mid2})`);
        await resume();
        await pause(400);
        await shoot(`${dev}/time-day.jpg`);
      }
      measures.push(`${dev} | время суток | круг ${w0.cycleSeconds} с; «Ночь»: число ночи ${a} → ${mid} (0,6 с) → ${b}; яркость экрана под меню днём ${lumaDay?.mean ?? "?"}, ночью ${lumaNight?.mean ?? "?"} (${lightChange})`);
    }
    point("W1", dev, bad.length ? FAIL : PASS, bad.length ? bad.join("; ") : "с галочкой время идёт само (в прогулке), на паузе и без галочки стоит; «Ночь» и «День» переводят время плавно за пару секунд, картинка под меню меняется (снаружи темнеет, в комнате загораются огни); выбор сохраняется; полный круг суток за время обхода не проходится, его держит тест правил (src/game/daytime.test.ts)");
    if (bad.length) await fail("W1");
    cur = (await whereAmI()) ?? cur;
  }

  /* ----- A1–A5: the sound, by the counter of the sounds (the browser of the crawl is mute) ----- */
  if (!hasDbg("soundCounts")) for (const id of ["A1", "A2", "A3", "A4", "A5"]) point(id, dev, ABSENT, "звука в сборке нет");
  else {
    const counts = async () => (await dbg("soundCounts")) ?? { called: {}, played: {}, silent: {}, context: "none" };
    const sum = (o) => Object.values(o ?? {}).reduce((x, y) => x + y, 0);
    // the counters of the whole crawl, over every opening of the page
    const whole = (await ev(`__crawl.totals()`)) ?? {};
    const end = { ...(await counts()), called: whole.called ?? {}, played: whole.played ?? {}, silent: whole.silent ?? {} };
    const said = whole.events ?? {};
    // a browser with no sound at all: nothing was ever played (the page the crawl ended on may have no game, and so no sound of its own, though the crawl heard it before)
    const noSound = end.context === "none" && sum(end.played) === 0;
    measures.push(`${dev} | звуки за обход | сыграно: ${Object.entries(end.played).map(([k, v]) => `${k} ${v}`).join(", ") || "ничего"} | спрошено: ${Object.entries(end.called).map(([k, v]) => `${k} ${v}`).join(", ") || "ничего"} | событий шины: шаг ${said.step ?? 0}, прыжок ${said.jump ?? 0}, приземление ${said.land ?? 0}, дверь ${said.door ?? 0}, сундук ${said.chest ?? 0}, действие ${said.action ?? 0} | промолчало: ${Object.entries(end.silent).map(([k, v]) => `${k} ${v}`).join(", ") || "ничего"} | звук браузера: ${end.context} | под ногой у входов: ${[...surfacesSeen].join(", ") || "не спрошено"}`);
    // A1: the steps. the walk says them on the bus (the task of the hero); until it does, the point is not checked
    const stepKinds = Object.keys(end.played).filter((n) => n.startsWith("step."));
    if (!(said.step > 0)) point("A1", dev, SKIP, `шина ещё не слышала ни одного шага (событие step отправляет прогулка, T2); таблица и четыре звука есть, под ногой у входов по данным комнат: ${[...surfacesSeen].join(", ") || "не спрошено"}`);
    else if (noSound) point("A1", dev, SKIP, "браузер обходчика звук не дал");
    else {
      const need = all ? Math.min(3, Math.max(1, surfacesSeen.size)) : 1;
      point("A1", dev, stepKinds.length >= need ? PASS : FAIL, `шагов сказано ${said.step}; сыграны: ${stepKinds.map((k) => `${k} ${end.played[k]}`).join(", ") || "ни одного"}; поверхностей под ногой у входов: ${[...surfacesSeen].join(", ")}`);
    }
    // A2: the door, the chest, sitting down and standing up, each when the tour did it
    const did = [["door", said.door > 0, "door.open"], ["chest", said.chest > 0, "chest.open"], ["сесть", said.action > 0, "sit"], ["встать", said.action > 1, "stand"]];
    const mute2 = did.filter(([, was, name]) => was && !(end.played[name] > 0)).map(([title]) => title);
    const tried2 = did.filter(([, was]) => was).map(([title, , name]) => `${title} ${end.played[name] ?? 0}`);
    point("A2", dev, noSound ? SKIP : mute2.length ? FAIL : tried2.length === did.length ? PASS : all ? FAIL : SKIP,
      noSound ? "браузер обходчика звук не дал" : mute2.length ? `действие было, звука нет: ${mute2.join(", ")}` : `сыграно: ${tried2.join(", ") || "обход ни двери, ни сундука, ни сиденья не трогал"}${tried2.length === did.length ? "" : "; остальное обход не делал"}`);
    // A3, A4, A5: in the pause, by pressing the items of its menu
    if (!hasUi("pause.controls") || !hasUi("pause.settings") || !hasUi("settings.effects")) for (const id of ["A3", "A4", "A5"]) point(id, dev, ABSENT, "ползунка «Громкость эффектов» или пунктов паузы нет в карте");
    else if (left() < 30000 || !(await toWalk()) || !(await openPause())) for (const id of ["A3", "A4", "A5"]) point(id, dev, SKIP, "на проверку не хватило времени обхода или пауза не открылась");
    else {
      const pressItem = async (name) => { const c0 = await counts(); await press(name); await pause(150); const c1 = await counts(); return { c0, c1, played: sum(c1.played) - sum(c0.played), press: (c1.played["menu.press"] ?? 0) - (c0.played["menu.press"] ?? 0), hover: (c1.called["menu.hover"] ?? 0) - (c0.called["menu.hover"] ?? 0) }; };
      // A3: an item of the menu sounds when it is pressed (and, with a mouse, when the pointer comes over it); under the pause the world is silent and the menu is not
      const m = await pressItem("pause.controls");
      const a3 = m.press > 0 && (device.mobile || m.hover > 0) && m.c1.world === false;
      point("A3", dev, noSound && m.c1.context === "none" ? SKIP : a3 ? PASS : FAIL, `нажатие пункта паузы: звук нажатия ${m.press > 0 ? "сыгран" : "не сыгран"}${device.mobile ? "" : `, звук наведения ${m.hover > 0 ? "спрошен" : "не спрошен"}`}; звуки мира под паузой ${m.c1.world === false ? "выключены" : "не выключены"}`);
      // A4: the slider at zero silences everything at once, and back it sounds again
      await press("pause.settings");
      const was = ((await dbg("settings")) ?? {}).effects;
      const zero = await setSlider("settings.effects", "effects", 0);
      const z = await pressItem("pause.controls");
      await press("pause.settings");
      const back = await setSlider("settings.effects", "effects", was);
      const l = await pressItem("pause.controls");
      const a4 = zero === 0 && z.played === 0 && (z.c1.silent.volume ?? 0) > (z.c0.silent.volume ?? 0) && back === was && l.played > 0;
      point("A4", dev, a4 ? PASS : FAIL, `ползунок на ${zero}: нажатие пункта меню ${z.played === 0 ? "без звука" : "со звуком"}; обратно на ${back}: ${l.played > 0 ? "звук есть" : "звука нет"}`);
      // A5: a hidden tab is silent, and sounds again when it is shown
      await hideTab();
      await pause(500);
      const h = await pressItem("pause.settings");
      await showTab();
      await pause(500);
      const v = await pressItem("pause.controls");
      const a5 = h.played === 0 && (h.c1.silent.hidden ?? 0) > (h.c0.silent.hidden ?? 0) && v.played > 0;
      point("A5", dev, a5 ? PASS : FAIL, `скрытая вкладка: нажатие пункта меню ${h.played === 0 ? "без звука" : "со звуком"}, звук браузера ${h.c1.context}; вкладка снова видна: ${v.played > 0 ? "звук есть" : "звука нет"}, звук браузера ${v.c1.context}`);
      await press("pause.settings");
      await resume();
      const w = await counts();
      if (w.world !== true) point("A5", dev, FAIL, "после паузы звуки мира не включились");
      cur = (await whereAmI()) ?? cur;
    }
  }
  const measured = places.filter((s) => placeFrames.has(s.id));
  point("P1", dev, measured.length === places.length ? PASS : all ? FAIL : SKIP, measured.length === places.length ? "обходчик померил время кадра в каждом месте (см. замеры); на машине замера кадр упирается в частоту экрана, сравнивать стоит число вызовов рисования; сама игра время кадра не меряет" : `померено мест: ${measured.length} из ${places.length}`);
  point("P2", dev, hasUi("settings.quality.low") ? SKIP : ABSENT);
  point("P3", dev, hasUi("quality.offer") ? SKIP : ABSENT);
  if (hasUi("settings.quality.low") && hasUi("settings.quality.high") && hasDbg("quality")) {
    await press("settings.quality.low");
    await mark();
    await drag(160, 0, 24, 40);
    const low = await frames();
    await press("settings.quality.high");
    await mark();
    await drag(-160, 0, 24, 40);
    const high = await frames();
    measures.push(`${dev} | качество | низкое: кадр ${low.mean} мс, вызовов ${low.draws} | высокое: кадр ${high.mean} мс, вызовов ${high.draws}`);
    point("P2", dev, low.draws < high.draws || low.mean < high.mean * 0.9 ? PASS : FAIL, "");
  }
  /* ----- T3a, N13 and N6: the view of the castle is come into anew with other records of the castle (an early step, a middle one, one whose last item is a chest in a room): whatever the
     record holds, the view opens on the castle from outside, the camera clear of the blocks, the castle in the frame; and the rooms that are shut are shut ----- */
  if (hasDbg("view") && hasUi("start.overview") && (map.game.viewSeeds ?? []).length > 0 && left() > 70000) {
    await mover.stop();
    // the record is put in before the page's own code reads it, on every new document, from the tab's own store (the page writes its own record back when it is left)
    await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { try { const s = sessionStorage.getItem("__crawl_castle"); if (!s) return; const k = JSON.parse(localStorage.getItem("kids_state") || "{}"); k.progress = { ...(k.progress || {}), castle: JSON.parse(s) }; localStorage.setItem("kids_state", JSON.stringify(k)); } catch (e) { /* no storage */ } })()` });
    const intoView = async (castle) => {
      await ev(`sessionStorage.setItem("__crawl_castle", ${JSON.stringify(JSON.stringify(castle))})`);
      await step({ goto: map.game.page, wait: 1000 });
      for (const t0 = Date.now(); Date.now() - t0 < 12000; ) { if (await vis("start.overview")) break; await pause(200); }
      if (!(await press("start.overview")).ok) return false;
      return waitGame((g) => g === "overview", 9000);
    };
    const told = [];
    let fine = true;
    let n = 0;
    for (const s of map.game.viewSeeds) {
      n++;
      if (left() < 35000) { told.push(`«${s.name}»: не хватило времени`); break; }
      let v = null;
      if (await intoView(s.castle)) {
        for (const t0 = Date.now(); Date.now() - t0 < 8000; ) { v = await viewOf(); if (v?.camera?.pose) break; await pause(200); }
        // the old fault took the camera into a room a moment after the record had been read: the view is looked at after that moment has passed
        await pause(2200);
        v = await viewOf();
      }
      const game = await gameState();
      const ok = !!v && game === "overview" && v.side === "outside" && !v.blocked && v.framed <= 1.02 && v.seen > 0.1;
      fine = fine && ok;
      told.push(`«${s.name}»: ${ok ? "снаружи, камера вне блоков, замок в кадре" : !v ? "вид не открылся" : `вид ${v.side === "outside" ? "снаружи" : `внутри (${v.room})`}, игра «${game}», камера ${v.blocked ? "внутри блока" : "вне блоков"}, кадр ${v.framed.toFixed(2)}, видно ${Math.round(v.seen * 100)}%`}`);
      await shoot(`${ok ? dev : "fail"}/${ok ? "" : `${dev}-`}view-seed-${n}.jpg`);
      // the rooms that are shut in this record: seen shut in the strip, and not gone into
      if (ok && s.locked && (await press("overview.inside")).ok) {
        await pause(1500);
        const chips = await ev(`(() => [...document.querySelectorAll(${JSON.stringify(`${map.ui["overview.rooms"]} li`)})].map((li) => ({ room: li.getAttribute("data-room"), state: li.getAttribute("data-state"), off: !!li.querySelector("button")?.disabled })))()`);
        const shut = chips.filter((x) => x.state === "locked");
        const was = ((await viewOf()) ?? {}).room;
        const tries = [];
        for (const x of shut) tries.push((await press("overview.room", x.room)).ok);
        await pause(400);
        const now = ((await viewOf()) ?? {}).room;
        const shutFine = JSON.stringify(shut.map((x) => x.room).sort()) === JSON.stringify([...s.locked].sort()) && shut.every((x) => x.off) && tries.every((t) => !t) && now === was;
        await shoot(`${dev}/view-locked.jpg`);
        row("mode.inside", dev, `закрытые комнаты (запись «${s.name}»): ${shut.map((x) => x.room).join(", ") || "нет"}; ${shutFine ? "показаны закрытыми, не нажимаются, комната на экране не сменилась" : "НЕ ТАК: ждали закрытыми " + s.locked.join(", ")}`);
        if (!shutFine) { await fail("view-locked"); finding("стоп", `обзор замка, вид внутри, ${device.name}`, "закрытая комната показана закрытой и не открывается", `закрытыми показаны ${shut.map((x) => x.room).join(", ") || "никакие"}, нажались: ${tries.filter(Boolean).length}`, `запись замка «${s.name}», обзор, «Внутри»`, "N6; T3a"); }
      }
    }
    point("N13", dev, fine ? PASS : FAIL, `вход в обзор с другими записями замка: ${told.join("; ")}`);
    // the record of the crawl is put back
    await ev(`sessionStorage.setItem("__crawl_castle", ${JSON.stringify(JSON.stringify(seed))})`);
    await step({ goto: map.game.page, wait: 800 });
  }
  if (partial.length) finding(device.mobile ? "стоп" : "мешает", `${device.name} ${device.width}×${device.height}`, "кнопки видны целиком и нажимаются", `видны не целиком, нажать можно только по краю: ${partial.join(", ")}`, "открыть /castle на узком альбомном экране и искать названные кнопки (обзор замка, панель)", "I3, I8, D4; пути T3 и T7");
  if (keysLost > 0) finding("мешает", `прогулка, ${device.name}: после кнопки «Продолжить» в паузе`, "герой продолжает идти от клавиш или круга", "после нажатия кнопки управление потеряно", "в прогулке открыть паузу, нажать «Продолжить» и идти вперёд", "I5, U3; путь T1");
  const lines = [...new Set(tab.lines)];
  if (lines.length) measures.push(`${dev} | консоль страницы | ${lines.length} разных строк; первые: ${lines.slice(0, 3).join(" ¦ ")}`);
  await mover.stop();
  await tab.close();
}

/* ---------- the report ---------- */
function baselineRows() {
  if (!existsSync(BASELINE_FILE)) return [];
  const out = [];
  for (const line of readFileSync(BASELINE_FILE, "utf8").split("\n")) {
    const m = line.match(/^\|\s*([A-Z]\d+)\s*\|\s*(.+?)\s*\|\s*(С|Л|В)\s*\|/);
    if (m) out.push({ id: m[1], title: m[2], by: m[3] });
  }
  return out;
}

function writeReport(note = "") {
  const names = Object.fromEntries(DEVICES.map((d) => [d.id, d.name]));
  const out = [];
  out.push("ОТЧЁТ ОБХОДЧИКА ЗАМКА (scripts/browser/castle-crawl.mjs, карта docs/KIDS-CASTLE-STATES.json)");
  out.push(`Устройства: ${DEVICES.map((d) => `${d.name} ${d.width}×${d.height}`).join(", ")}.${note ? ` ${note}` : ""}`);
  out.push("");
  out.push("== СОСТОЯНИЯ (строка на состояние и устройство) ==");
  for (const s of states) {
    const r = rows.get(s.id) ?? {};
    for (const d of DEVICES) out.push(`${s.id} «${s.title}» | ${names[d.id]} | ${(r[d.id] ?? [s.present === false ? ABSENT : "не дошёл"]).filter(Boolean).join(" | ")}`);
  }
  out.push("");
  out.push("== ЭТАЛОН, пункты с проверкой «С» ==");
  const tally = { [PASS]: [], [FAIL]: [], [ABSENT]: [], [SKIP]: [] };
  for (const b of baselineRows().filter((x) => x.by === "С")) {
    const p = points.get(b.id) ?? {};
    const each = DEVICES.map((d) => p[d.id] ?? { s: SKIP, note: "в обходчике нет проверки этого пункта" });
    const live = each.filter((x) => x.s !== NA);
    const worst = live.sort((a, c) => RANK[c.s] - RANK[a.s])[0]?.s ?? SKIP;
    tally[worst].push(b.id);
    // a note that both devices give is written once
    const said = each.map((x) => x?.note ?? "").filter(Boolean);
    const notes = said.length > 1 && new Set(said).size === 1 ? [said[0]] : [...new Set(DEVICES.map((d, i) => (each[i]?.note ? `${names[d.id]}: ${each[i].note}` : "")).filter(Boolean))];
    out.push(`${b.id} ${worst} | ${b.title} | ${DEVICES.map((d) => `${names[d.id]}: ${(p[d.id] ?? { s: SKIP }).s}`).join(", ")}${notes.length ? ` | ${notes.join(" ¦ ")}` : ""}`);
  }
  out.push("");
  out.push(`Итог по эталону «С»: ${PASS} ${tally[PASS].length} (${tally[PASS].join(" ")}); ${FAIL} ${tally[FAIL].length} (${tally[FAIL].join(" ")}); ${ABSENT} ${tally[ABSENT].length} (${tally[ABSENT].join(" ")}); ${SKIP} ${tally[SKIP].length} (${tally[SKIP].join(" ")})`);
  const present = states.filter((s) => s.present !== false).length;
  out.push(`Состояний в карте: ${states.length}; есть в сборке: ${present}; нет: ${states.length - present}`);
  if (findings.length) {
    out.push("");
    out.push("== НАХОДКИ ОБХОДЧИКА ==");
    out.push(...findings);
  }
  const stable = out.join("\n");
  out.push("");
  out.push("== ЗАМЕРЫ (меняются от запуска к запуску; время кадра относительное) ==");
  out.push(`На чём мерено: ${setup.browser}; видеокарта по словам браузера: ${setup.gpu || "неизвестно"}. ${setup.server}. Для машины владельца эти числа не истина: сравнивать места между собой и запуски «до» и «после».`);
  out.push(...measures.filter((m) => m.startsWith("desktop")), ...measures.filter((m) => !m.startsWith("desktop")));
  out.push(`Весь обход: ${((Date.now() - started) / 1000).toFixed(0)} с`);
  out.push("");
  out.push("== СНИМКИ ЭТОГО ЗАПУСКА ==");
  out.push(...[...new Set(shots)].sort());
  // the part that does not change from run to run is held against the run before: a report that is not the same twice is not a finding yet (lesson 38)
  let same = "прошлого отчёта нет";
  if (existsSync(REPORT)) {
    const was = readFileSync(REPORT, "utf8").split("\n\n== ЗАМЕРЫ")[0];
    const a = was.split("\n"), b = stable.split("\n");
    const differ = b.filter((l) => !a.includes(l));
    same = differ.length === 0 && a.length === b.length ? "совпадает с прошлым запуском строка в строку" : `отличается от прошлого запуска в ${Math.max(differ.length, Math.abs(a.length - b.length))} строках:\n${differ.slice(0, 12).join("\n")}`;
  }
  out.push("");
  out.push(`== ПОВТОРЯЕМОСТЬ ==\nЧасть до замеров ${same}`);
  writeFileSync(REPORT, out.join("\n") + "\n");
  return { tally, same };
}

let finished = false;
async function finish(code, note) {
  if (finished) return;
  finished = true;
  let told = null;
  try {
    // the check of the layout writes a report of its own and leaves the report of the crawl as it was
    if (LAYOUT) for (const line of writeLayoutReport({ map, out: OUT, devices: DEVICES, setup, started, note, tag: TAG })) console.log(line);
    else told = writeReport(note);
  } catch (err) {
    console.error(`отчёт не записан: ${err.message}`);
  }
  await stopMine();
  if (told) {
    console.log(`отчёт: shots/crawl/report.txt`);
    console.log(`эталон «С»: ${PASS} ${told.tally[PASS].length}, ${FAIL} ${told.tally[FAIL].length}, ${ABSENT} ${told.tally[ABSENT].length}, ${SKIP} ${told.tally[SKIP].length}`);
    console.log(`повторяемость: ${told.same.split("\n")[0]}`);
  }
  process.exit(code);
}
setTimeout(() => void finish(1, "ОБХОД ОБОРВАН ПО ОБЩЕМУ ПРЕДЕЛУ ВРЕМЕНИ: строки ниже неполны."), TOTAL + 5000);
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => void finish(1, `ОБХОД ОСТАНОВЛЕН (${sig}).`));

try {
  await startServer();
  await startBrowser();
  // the two devices are walked at once, each in a tab of its own. the record of the game is kept by the address of the site, so each tab opens the same server by an address of its own
  // (localhost and its number) and neither sees what the other keeps. when the second address does not answer, the devices go one after the other.
  const apart = DEVICES.length > 1 && (await answers(SECOND_SITE));
  DEVICES.forEach((d, n) => (d.site = apart && n > 0 ? SECOND_SITE : SITE));
  // in the whole crawl a sample of the objects is tried (the chest and one seat of a room); CRAWL_OBJECTS=all with one device tries every object the map names
  const one = async (device) => {
    try {
      await runDevice(device, map.game.seed, process.env.CRAWL_OBJECTS === "all");
    } catch (err) {
      console.error(err);
      broke.push(`${device.name}: обход упал (${String(err?.message ?? err).slice(0, 160)})`);
    }
  };
  if (apart) await Promise.all(DEVICES.map(one));
  else for (const device of DEVICES) await one(device);
  await finish(broke.length ? 1 : 0, broke.join("; "));
} catch (err) {
  console.error(err);
  await finish(1, `ОБХОД УПАЛ: ${String(err?.message ?? err).slice(0, 200)}`);
}
