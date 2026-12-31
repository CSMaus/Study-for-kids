// how late the steps of the hero are heard in WebKit (Safari's engine), headless, with a temporary profile. needs the dev server on :1273 (SITE= another).
//   NODE_PATH=<npx cache>/node_modules node scripts/browser/safari-sound.cjs
// for each walk (after so many seconds of rest) it prints, in milliseconds from the press of the key: the first event "step" of the game's bus, the first sound given to the browser, the
// first signal on the way to the output, and how late the browser says its output is; and the longest frame. all of it is played 54 dB softer than the game, so nothing is heard.
const { webkit } = require("playwright");

const SITE = process.env.SITE || "http://localhost:1273";
const RESTS = (process.env.RESTS || "1,3,12").split(",").map(Number);

const HOOK = `(() => {
  const m = (window.__late = { contexts: [], starts: [], loud: [], frames: [], steps: [], keys: [], stalls: [], peaks: [], behind: [] });
  const now = () => performance.now();
  addEventListener("keydown", (e) => { if (!e.repeat) m.keys.push([e.code, now()]); }, true);
  const Real = window.AudioContext;
  const taps = new WeakMap();
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    // without the hum that keeps the output awake (castleSound.ts, HUM), to compare
    if (window.__noHum && to instanceof AudioDestinationNode && this instanceof GainNode && this.gain.value > 0 && this.gain.value < 0.0002) return to;
    const tap = to instanceof AudioDestinationNode ? taps.get(this.context) : null;
    return connect.call(this, tap ? tap.into : to, ...rest);
  };
  window.AudioContext = class extends Real {
    constructor(...a) {
      super(...a);
      const into = this.createGain();
      const soft = this.createGain();
      soft.gain.value = 0.002;
      const meter = this.createAnalyser();
      meter.fftSize = 2048;
      connect.call(into, meter);
      connect.call(into, soft);
      connect.call(soft, this.destination);
      taps.set(this, { into });
      const one = { ctx: this, meter, data: new Float32Array(2048), made: now(), states: [[this.state, now()]] };
      this.addEventListener("statechange", () => one.states.push([this.state, now()]));
      m.contexts.push(one);
    }
  };
  for (const C of [OscillatorNode, AudioBufferSourceNode]) {
    const start = C.prototype.start;
    C.prototype.start = function (at = 0, ...rest) {
      m.starts.push([now(), Math.round((at - this.context.currentTime) * 1000), this.context.state]);
      return start.call(this, at, ...rest);
    };
  }
  let last = now();
  setInterval(() => {
    for (const c of m.contexts) {
      // how far what comes out of the device is behind what the page has laid, in milliseconds
      const out = c.ctx.getOutputTimestamp?.();
      if (out && out.performanceTime > 0 && c.ctx.state === "running") m.behind.push([now(), Math.round(c.ctx.currentTime * 1000 - out.contextTime * 1000 - (now() - out.performanceTime))]);
      // the clock of the sound stood for more than a tenth of a second while it says it runs
      if (c.ctx.currentTime !== c.clock) {
        if (c.moved && now() - c.moved > 100) m.stalls.push([Math.round(c.moved), Math.round(now() - c.moved)]);
        c.clock = c.ctx.currentTime;
        c.moved = now();
      }
      c.meter.getFloatTimeDomainData(c.data);
      let peak = 0;
      for (const v of c.data) peak = Math.max(peak, Math.abs(v));
      m.peaks.push([now(), peak]);
      if (peak > 0.003) m.loud.push(now());
    }
  }, 5);
  const frame = () => { const t = now(); m.frames.push([t, t - last]); last = t; requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
})()`;

(async () => {
  const browser = await webkit.launch({ headless: true });
  const stop = setTimeout(() => { console.log("RED: over the time"); browser.close(); }, 90000);
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    page.on("pageerror", (e) => console.log(`[pageerror] ${String(e).slice(0, 300)}`));
    await page.addInitScript(HOOK);
    await page.goto(`${SITE}/castle`, { waitUntil: "load" });
    await page.waitForSelector('[data-game="start.play"], [data-game="start.continue"]', { timeout: 60000 });
    await page.waitForTimeout(4000);
    await page.evaluate(() => import("/src/game/bus.ts").then((b) => { b.gameBus.on("step", () => window.__late.steps.push(performance.now())); }));
    await page.click('[data-game="start.play"]');
    const state = () => page.evaluate(() => ({ state: window.__game?.state?.() ?? null, where: window.__walk?.where?.() ?? null, page: location.pathname, longest: Math.round(Math.max(...window.__late.frames.map((f) => f[1]))), frames: window.__late.frames.length, buttons: [...document.querySelectorAll("[data-game]")].map((b) => b.getAttribute("data-game")).slice(0, 12) }));
    for (let t = 0; t < 20; t++) {
      const s = await state();
      if (String(s.state).startsWith("walk") && s.where?.phase === "walk") break;
      // a new game opens the editor of the hero first: on into the walk
      if (String(s.state).startsWith("pause") && s.where?.phase === "walk") await page.click('[data-game="start.continue"]', { timeout: 3000 }).catch((e) => console.log(String(e).slice(0, 200)));
      if (t === 19) return console.log(`RED: not in the walk: ${JSON.stringify(s)}`);
      await page.waitForTimeout(1000);
    }
    console.log(`in the walk: ${JSON.stringify(await state())}`);
    for (const rest of RESTS) {
      await page.waitForTimeout(rest * 1000);
      const from = await page.evaluate(() => performance.now());
      await page.keyboard.down("KeyW");
      await page.waitForTimeout(3500);
      await page.keyboard.up("KeyW");
      const r = await page.evaluate((from) => {
        const m = window.__late;
        const key = m.keys.find((k) => k[0] === "KeyW" && k[1] >= from)?.[1] ?? from;
        const after = (list, pick = (v) => v) => list.map(pick).filter((t) => t >= key).map((t) => Math.round(t - key));
        return {
          steps: after(m.steps).slice(0, 5),
          sounds: m.starts.filter((s) => s[0] >= key).slice(0, 5).map((s) => [Math.round(s[0] - key), s[1], s[2]]),
          signal: after(m.loud)[0] ?? null,
          longest: Math.round(Math.max(...m.frames.filter((f) => f[0] >= key).map((f) => f[1]))),
          frames: m.frames.filter((f) => f[0] >= key).length,
          contexts: m.contexts.map((c) => ({ state: c.ctx.state, time: c.ctx.currentTime, base: c.ctx.baseLatency, out: c.ctx.outputLatency, states: c.states.map((s) => [s[0], Math.round(s[1])]) })),
          where: window.__walk.where(),
          counts: window.__ambience?.soundCounts?.(),
        };
      }, from);
      console.log(`rest ${rest} s: ${JSON.stringify({ ...r, counts: { called: r.counts?.called, played: r.counts?.played, silent: r.counts?.silent, work: r.counts?.work } })}`);
    }
  } finally {
    clearTimeout(stop);
    await browser.close();
  }
})().catch((e) => {
  console.error(`RED ${String(e && e.stack ? e.stack : e)}`);
  process.exit(1);
});
