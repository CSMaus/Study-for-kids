// which functions of the game hold the page at the entry into the walk, in the engine of Safari (Playwright's WebKit, no window). needs the dev server on :1273.
//   NODE_PATH=<the node_modules with playwright> node scripts/browser/safari-entry.cjs      (STATE=all|none: what is built; TOP=30 lines)
// every module of src is given to the page with a clock in each function long enough to matter; nothing on the disk is changed. it ends by itself within 90 s.
const { webkit } = require("playwright");
const ts = require("../../node_modules/typescript");

const SITE = process.env.SITE ?? "http://localhost:1273";
const STATE = process.env.STATE ?? "all";
const TOP = Number(process.env.TOP) || 30;
/** a function shorter than this (in signs) is not given a clock: the clock would cost more than it */
const LONG = 260;

function clocked(url, text) {
  const file = ts.createSourceFile("m.js", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const name = url.replace(/^.*\/src\//, "").replace(/\?.*$/, "");
  const put = [];
  const nameOf = (n) => n.name?.text ?? (n.parent && (ts.isVariableDeclaration(n.parent) || ts.isPropertyAssignment(n.parent)) ? n.parent.name.getText(file) : null);
  const walk = (n) => {
    if ((ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isMethodDeclaration(n)) && n.body && ts.isBlock(n.body)) {
      const plain = !n.asteriskToken && !(n.modifiers ?? []).some((m) => m.kind === ts.SyntaxKind.AsyncKeyword);
      const called = nameOf(n);
      if (plain && called && n.body.end - n.body.pos > LONG) {
        put.push([n.body.getStart(file) + 1, `const __c=__in(${JSON.stringify(`${called} ${name}`)});try{`], [n.body.end - 1, "}finally{__out(__c)}"]);
      }
    }
    ts.forEachChild(n, walk);
  };
  walk(file);
  let out = text;
  for (const [at, what] of put.sort((a, b) => b[0] - a[0])) out = out.slice(0, at) + what + out.slice(at);
  return out;
}

const HOOK = `(() => {
  const all = new Map(), stack = [];
  let gaps = [], last = performance.now();
  window.__in = (n) => { const f = [n, performance.now(), 0]; stack.push(f); return f; };
  window.__out = (f) => {
    while (stack.length && stack.pop() !== f);
    const took = performance.now() - f[1];
    if (stack.length) stack[stack.length - 1][2] += took;
    const v = all.get(f[0]) ?? [0, 0, 0];
    v[0]++; v[1] += took - f[2]; v[2] += took;
    all.set(f[0], v);
  };
  const frame = () => { const t = performance.now(); if (t - last > 150) gaps.push([Math.round(t), Math.round(t - last)]); last = t; requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
  // the shaders: when each was asked for, when the engine first said it was ready, and how many meshes and points went to the card
  const G = WebGL2RenderingContext.prototype, DONE = 0x91b1;
  const made = [], known = new Map();
  let sent = 0;
  const link = G.linkProgram, param = G.getProgramParameter, data = G.bufferData;
  G.linkProgram = function (p) { const r = [Math.round(performance.now()), null, ""]; made.push(r); known.set(p, r); const src = (this.getAttachedShaders(p) ?? []).map((s) => this.getShaderSource(s) ?? "").join(""); r[2] = (src.match(/#define SHADER_NAME (.*)/)?.[1] ?? "?") + " " + src.length; return link.call(this, p); };
  G.getProgramParameter = function (p, what) { const v = param.call(this, p, what), r = known.get(p); if (r && r[1] === null && (what !== DONE || v)) r[1] = Math.round(performance.now()); return v; };
  G.bufferData = function (...a) { sent += a[1]?.byteLength ?? 0; return data.apply(this, a); };
  window.__shaders = { reset() { made.length = 0; sent = 0; }, told: () => ({ made, sent }) };
  window.__clocks = { reset() { all.clear(); gaps = []; }, told: () => ({ gaps, all: [...all] }) };
})()`;

(async () => {
  const browser = await webkit.launch({ headless: true });
  const stop = setTimeout(() => { console.log("RED: over the time"); browser.close(); }, 90000);
  try {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 })).newPage();
    page.on("pageerror", (e) => console.log(`[pageerror] ${String(e).slice(0, 300)}`));
    await page.addInitScript(HOOK);
    await page.goto(`${SITE}/castle`, { waitUntil: "load" });
    if (STATE !== "none")
      await page.evaluate(async (state) => {
        const { storeCastle } = await import("/src/lib/castle.ts");
        const { previewState } = await import("/src/castle/state/preview.ts");
        storeCastle(previewState(state));
      }, STATE);
    // PLAIN=1: no clocks, only the pauses; OFF=trims: the castle without its round domes, lanterns, windows and roofs of 29.12.2026 (their blocks are laid as before them)
    const off = (url, text) => {
      // (OFF=dome,gable: without the kinds named; OFF=unseen: all of them are laid and none is shown)
      if (!process.env.OFF || process.env.OFF === "nothing" || !url.includes("/castle/outer/castle/castle.ts")) return text;
      const kinds = JSON.stringify(process.env.OFF.split(","));
      const less =
        process.env.OFF === "unseen"
          ? text.replace("const [stone, panes] = [new Faces(), new Faces()];\n      const shines = shineFaces();", "const [stone, panes] = [new Faces(), new Faces()];\n      const shines = shineFaces(), away = { solid: new Faces(), shine: () => away.solid, pane: new Faces(), glass: new Faces() };").replace(/layTrim\(\{[^}]*\}, t, towers\)/, "layTrim(away, t, towers)")
          : text.replace("const { plan } = castle;", `const plan = { ...castle.plan, trims: castle.plan.trims.filter((t) => !${kinds}.includes("trims") && !${kinds}.includes(t.kind)) };`);
      console.log(less === text ? "RED: the trims were not taken off" : "without the trims of the castle");
      return less;
    };
    if (!process.env.PLAIN || process.env.OFF)
      await page.route(/\/src\/.*\.tsx?(\?.*)?$/, async (route) => {
        const answer = await route.fetch();
        const text = off(route.request().url(), await answer.text());
        await route.fulfill({ response: answer, body: process.env.PLAIN ? text : clocked(route.request().url(), text) });
      });
    await page.reload({ waitUntil: "load" });
    const button = '[data-game="start.continue"], [data-game="start.play"]';
    await page.waitForSelector(button, { timeout: 40000 });
    // the menu has built its own world and stands still (EARLY=1: "play" is pressed as soon as it is there, as an impatient player does)
    if (!process.env.EARLY)
      await page.evaluate(async () => {
        const from = performance.now();
        let last = from, busy = from;
        while (performance.now() - from < 20000 && (performance.now() - from < 5000 || performance.now() - busy < 2500)) {
          await new Promise((done) => requestAnimationFrame(done));
          const t = performance.now();
          if (t - last > 90) busy = t;
          last = t;
        }
      });
    console.log(`the menu, its pauses: ${JSON.stringify((await page.evaluate(() => window.__clocks.told())).gaps)}`);
    await page.evaluate(() => (window.__clocks.reset(), window.__shaders.reset()));
    const pressed = await page.evaluate(() => performance.now());
    await page.locator(button).first().click();
    for (let t = 0, came = false; !came; t++) {
      const now = await page.evaluate(() => [String(window.__game?.state?.() ?? "none"), window.__walk?.where?.()?.phase ?? null]);
      came = now[0].startsWith("walk") && now[1] === "walk";
      // (a page that is not looked at stops the game: it is gone on with)
      if (!came && now[0].startsWith("pause")) await page.evaluate(() => document.querySelector('[data-game="start.continue"]')?.click());
      if (t > 150) throw new Error(`not in the walk: ${JSON.stringify(now)}`);
      if (!came) await page.waitForTimeout(100);
    }
    const inWalk = await page.evaluate(() => performance.now());
    await page.waitForTimeout(3000);
    const told = await page.evaluate(() => window.__clocks.told());
    console.log(`in the walk after ${Math.round(inWalk - pressed)} ms; pauses [end, long]: ${JSON.stringify(told.gaps.map(([t, l]) => [Math.round(t - pressed), l]))}`);
    const shaders = await page.evaluate(() => window.__shaders.told());
    const at = (t) => (t === null ? "never" : Math.round(t - pressed));
    // (in batches: those asked for within 100 ms of one another)
    const batches = [];
    for (const [a, b, n] of shaders.made) {
      const last = batches[batches.length - 1];
      if (last && a - last.to < 100) Object.assign(last, { to: a, ready: Math.max(last.ready ?? 0, b ?? 0), many: last.many + 1 });
      else batches.push({ from: a, to: a, ready: b, many: 1 });
      if (process.env.NAMES) console.log(`  ${at(a)} ${at(b)} ${n}`);
    }
    console.log(`shaders: ${shaders.made.length}, sent to the card ${Math.round(shaders.sent / 1e6)} MB; batches [how many, asked, ready]: ${JSON.stringify(batches.map((x) => [x.many, at(x.from), x.ready ? at(x.ready) : null]))}`);
    // before the castle and in its court: the work of a frame (its median and its worst) and what is drawn
    for (const [name, x, z, floor] of [["before the castle", -14, -30, false], ["in the court", -14, -44.5, true]]) {
      const r = await page.evaluate(async ([x, z, inCourt]) => {
        const { TY } = await import("/src/castle/outer/castle/data.ts");
        const stood = window.__walk.put(x, z, Math.PI, -0.05, inCourt ? TY : 0);
        await new Promise((done) => setTimeout(done, 1500));
        const { frameMeter } = await import("/src/world/frames.ts");
        const meter = frameMeter();
        meter?.reset();
        await new Promise((done) => setTimeout(done, 2500));
        const s = meter?.stats();
        return { stood, frames: s?.frames, gap: Math.round(s?.mean), work: s?.work?.toFixed(1), worst: Math.round(s?.workWorst), calls: s?.calls, triangles: s?.triangles };
      }, [x, z, floor]);
      console.log(`${name}: ${JSON.stringify(r)}`);
    }
    const line = ([n, [times, own, whole]]) => `${String(Math.round(own)).padStart(6)} own ${String(Math.round(whole)).padStart(6)} whole ${String(times).padStart(7)} times  ${n}`;
    console.log(told.all.sort((a, b) => b[1][1] - a[1][1]).slice(0, TOP).map(line).join("\n"));
  } finally {
    clearTimeout(stop);
    await browser.close();
  }
})().catch((e) => {
  console.error(`RED ${String(e?.stack ?? e)}`);
  process.exit(1);
});
