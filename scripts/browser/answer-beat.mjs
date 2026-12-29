// the beat of an answer (src/lib/answerBeat.ts; .local/tasks/answer-beat.md, items 3 and 6): a house walked by the chain "a wrong answer, the dragon chips, a right answer mends,
// a right answer builds", and at each of the three last presses 12 shots 150 ms apart with what the page shows at that moment (the example over the picture, the button marked,
// what the child is told, the blocks off), and the time from the press to the first frame in which anything of the answer's doing is seen.
//   node scripts/browser/answer-beat.mjs            the sheet shots/answer-beat/own-chain.png (844x390, en) and the measure shots/answer-beat/own-chain.json
// HOUSE=multiplication/a SEED=31 LANG_UI=en by default. starts the headless shell by the common rules (browser.mjs) on CDP_PORT (9402 when not given) and stops it; needs the dev
// server on :1273. out: shots/answer-beat/
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";
import { answersOf, READ_STEP, startScript } from "./walk.mjs";

const PORT = Number(process.env.CDP_PORT) || 9402;
const SITE = "http://localhost:1273";
const OUT = new URL("../../shots/answer-beat/", import.meta.url).pathname;
mkdirSync(`${OUT}frames/`, { recursive: true });
const HOUSE = process.env.HOUSE ?? "multiplication/a";
const [TOPIC, WHICH] = HOUSE.split("/");
const LANG = process.env.LANG_UI ?? "en";
const PAGE = `/topics/${TOPIC}/house/${WHICH}?seed=${Number(process.env.SEED ?? 31)}`;
const ROUTE = `${TOPIC}/house-${WHICH}`;
const FRAMES = 12;
const EVERY = 150;
/** the least time from a press to the first frame of what the answer does (the beat is 900 ms after a right answer, 700 after a wrong one) */
const LEAST = { right: 850, wrong: 650 };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const stopAll = setTimeout(() => {
  console.error("RED answer-beat: gave up after 4 minutes");
  process.exit(1);
}, 240000);
stopAll.unref?.();

let red = 0;
const say = (ok, text) => {
  if (!ok) red++;
  console.log(`${ok ? "ok " : "RED"} ${text}`);
};

/** what the page shows now: the example over the picture, the buttons with their marks, what the child is told, whether "next" is there, the blocks the dragon has off */
const LOOK = `(() => {
  const m = window.__dragonHouse?.marks?.();
  return {
    entry: document.querySelector('[data-part="entry"]')?.textContent ?? "",
    buttons: [...document.querySelectorAll("[data-choice]")].map((b) => b.dataset.choice + (b.dataset.state ? ":" + b.dataset.state : "")).join(" "),
    marked: [...document.querySelectorAll("[data-choice][data-state]")].map((b) => b.dataset.choice + " " + b.dataset.state).join(", "),
    told: document.querySelector('[data-slot="task"] [data-slot="verdict"]')?.textContent ?? "",
    next: !!document.querySelector('[data-slot="task"] [data-task="next"]'),
    off: m ? m.off.length : -1,
    target: m ? m.target : -1,
    dragon: window.__dragonHouse?.state?.() ?? "none",
  };
})()`;

/** presses the button of `value` and, frame by frame for 2.4 s, keeps the moments at which what the page shows changed (the time is from the press) */
const pressAndWatch = (value) => `(() => {
  const b = [...document.querySelectorAll("[data-choice]")].find((el) => el.dataset.choice === ${JSON.stringify(String(value))});
  if (!b) return "none";
  const look = () => ${LOOK};
  const sign = (s) => JSON.stringify([s.entry, s.buttons, s.told, s.next, s.off, s.target]);
  const w = (window.__ab = { t0: performance.now(), before: look(), rows: [] });
  let last = sign(w.before);
  b.click();
  const tick = () => {
    const now = performance.now() - w.t0;
    const s = look();
    const g = sign(s);
    if (g !== last) { last = g; w.rows.push({ at: Math.round(now), ...s }); }
    if (now < 2400) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return "ok";
})()`;

async function openTab({ width, height, scale, mobile }) {
  const page = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let n = 0;
  const wait = new Map();
  const lines = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) {
      wait.get(m.id)(m);
      wait.delete(m.id);
      return;
    }
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") lines.push(`error: ${m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 200)}`);
    if (m.method === "Runtime.exceptionThrown") lines.push(`exception: ${(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 200)}`);
  });
  const send = (method, params = {}) => new Promise((r) => { const id = ++n; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 300));
    return r.result?.result?.value;
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile });
  if (mobile) await send("Emulation.setTouchEmulationEnabled", { enabled: true });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: startScript(LANG) });
  return {
    send, evaluate, lines,
    goto: async (path, ms) => { await send("Page.navigate", { url: path.startsWith("file:") ? path : `${SITE}${path}` }); await pause(ms); },
    shoot: async (file) => { const s = await send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true }); writeFileSync(file, Buffer.from(s.result.data, "base64")); },
    close: async () => { try { ws.close(); } catch { /* closed below */ } await fetch(`http://127.0.0.1:${PORT}/json/close/${page.id}`).catch(() => {}); },
  };
}

const browser = await launchBrowser({ port: PORT });
try {
  const tab = await openTab({ width: 844, height: 390, scale: 1, mobile: true });
  await tab.goto(PAGE, 2500);
  for (let n = 0; n < 160 && (await tab.evaluate(`window.__dragonHouse?.state?.() ?? "none"`)) !== "lie"; n++) await pause(250);
  say((await tab.evaluate(`window.__dragonHouse?.state?.() ?? "none"`)) === "lie", "дракон лёг");
  const look = async () => JSON.parse(await tab.evaluate(`JSON.stringify(${LOOK})`));
  const rightNow = async () => {
    const answers = await answersOf(tab.evaluate, ROUTE);
    const step = JSON.parse(await tab.evaluate(READ_STEP));
    return answers?.[step.at - 1];
  };
  const wrongNow = async () => {
    const right = await rightNow();
    return tab.evaluate(`[...document.querySelectorAll("[data-choice]")].map((b) => b.dataset.choice).find((c) => c !== ${JSON.stringify(String(right))})`);
  };
  const pressNext = () => tab.evaluate(`(() => { const b = document.querySelector('[data-slot="task"] [data-task="next"]'); if (!b) return "none"; b.click(); return "ok"; })()`);
  /** waits till the blocks off are the page's count and the dragon lies again */
  const settle = async () => {
    for (let n = 0; n < 60; n++) {
      const s = await look();
      if (s.dragon === "lie" && s.off === s.target) break;
      await pause(250);
    }
    await pause(400);
  };

  const sheet = [];
  const measure = [];
  /** a press of the chain: the shots of its 12 frames with what the page showed in each, and what changed when */
  const link = async (name, value, right) => {
    const before = await look();
    const done = await tab.evaluate(pressAndWatch(value));
    const t0 = Date.now();
    say(done === "ok", `${name}: нажато ${value} при примере «${before.entry}»`);
    const frames = [];
    for (let k = 0; k < FRAMES; k++) {
      await pause(Math.max(0, t0 + 40 + k * EVERY - Date.now()));
      const at = Date.now() - t0;
      const s = await look();
      const file = `${OUT}frames/${name}-${String(k + 1).padStart(2, "0")}.png`;
      await tab.shoot(file);
      frames.push({ at, ...s });
      sheet.push({ file, tag: `${name} ${k + 1}/12 · ${at} ms`, line: `«${s.entry}» · button: ${s.marked || "none"} · told: ${s.told ? `“${s.told}”` : "nothing"} · off ${s.off}` });
    }
    await pause(Math.max(0, t0 + 2500 - Date.now()));
    const w = JSON.parse(await tab.evaluate(`JSON.stringify(window.__ab)`));
    // the first frame the button was marked in, and the first frame in which the answer did anything: the example changed, the words came, "next" came, the blocks off changed
    const markedAt = w.rows.find((r) => r.buttons !== w.before.buttons)?.at ?? null;
    // (a right answer writes its number into the entry at the press: that is the mark of the press, not the answer's doing)
    const answered = right ? w.before.entry.replace("?", String(value)) : w.before.entry;
    // (and the words of the answer before are put away at the press: words gone are not the answer's doing either, new words are)
    const doing = w.rows.find((r) => (r.entry !== w.before.entry && r.entry !== answered) || (r.told !== "" && r.told !== w.before.told) ||r.next !== w.before.next || r.off !== w.before.off || r.target !== w.before.target);
    const firstAt = doing?.at ?? null;
    const whileHeld = w.rows.filter((r) => firstAt === null || r.at < firstAt);
    measure.push({ name, value, right, example: w.before.entry, markedAt, firstAt, first: doing ?? null, rows: w.rows, frames });
    console.log(`  ${name}: кнопка отмечена через ${markedAt} мс; первое действие ответа через ${firstAt} мс: ${doing ? JSON.stringify({ entry: doing.entry, told: doing.told, next: doing.next, off: doing.off, target: doing.target }) : "нет"}`);
    say(markedAt !== null && markedAt <= 120, `${name}: кнопка отмечена сразу (${markedAt} мс)`);
    say(firstAt !== null && firstAt >= LEAST[right ? "right" : "wrong"], `${name}: от нажатия до первого кадра действия не меньше ${LEAST[right ? "right" : "wrong"]} мс (${firstAt} мс)`);
    // while the answer is held, what the child is told is what was told before the press, and the example is the one answered (with the number written in when it was right)
    const strayTold = whileHeld.filter((r) => r.told !== "");
    const strayEntry = whileHeld.filter((r) => r.entry !== w.before.entry && !(right && r.entry === w.before.entry.replace("?", String(value))));
    say(strayTold.length === 0 && strayEntry.length === 0, `${name}: пока ответ держится, пример на экране тот, на который отвечали, и новых слов нет (${JSON.stringify([...strayTold, ...strayEntry].slice(0, 2))})`);
    if (right) say(whileHeld.some((r) => r.entry === w.before.entry.replace("?", String(value))), `${name}: пример дописан числом ребёнка («${w.before.entry.replace("?", String(value))}»)`);
    return w;
  };

  // the first part built, so that the dragon has blocks to chip
  await tab.evaluate(pressAndWatch(await rightNow()));
  await pause(2600);
  await pressNext();
  await pause(1800);
  // slips on the second part till the next one chips (the house of multiplication chips at the second slip)
  let chipLink = null;
  for (let n = 1; n <= 6 && !chipLink; n++) {
    const w = await link("1-wrong-chips", await wrongNow(), false);
    await settle();
    if ((await look()).off > 0) chipLink = w;
    else {
      // (no chip yet, the dragon only nudged: the shots of this press are dropped, a later slip is the one)
      sheet.splice(-FRAMES, FRAMES);
      measure.pop();
    }
  }
  say(chipLink !== null && (await look()).off > 0, `после ошибки дракон сколол блоки (${(await look()).off})`);
  const mend = await link("2-right-mends", await rightNow(), true);
  await settle();
  const mended = await look();
  say(mended.off === 0 && !mended.next, `верный ответ починил дом и не построил часть (снято ${mended.off}, «${mended.told}»)`);
  say(mended.entry !== mend.before.entry, `после такта пришёл другой пример («${mend.before.entry}» → «${mended.entry}»)`);
  await link("3-right-builds", await rightNow(), true);
  const built = await look();
  say(built.next, `следующий верный ответ построил часть («${built.told}»)`);

  // no frame shows the words of a right answer by an example that was not the one answered
  for (const m of measure) {
    const answered = m.example.replace("?", String(m.value));
    const stray = m.frames.filter((f) => f.marked.endsWith("right") && f.entry !== answered && f.entry !== m.example);
    say(stray.length === 0, `${m.name}: ни на одном кадре отметка «верно» не стоит рядом с чужим примером (${stray.length})`);
  }
  for (const l of [...new Set(tab.lines)].filter((x) => !x.includes("tanstack-router") && !x.includes("code-split"))) say(false, `консоль: ${l}`);
  writeFileSync(`${OUT}own-chain.json`, JSON.stringify(measure, null, 1));

  // the sheet: the 12 frames of each of the three presses, each with what the page showed in it
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#1d1b2b;color:#fff;font:15px/1.25 sans-serif"><div style="display:grid;grid-template-columns:repeat(4,422px);gap:8px;padding:8px">${sheet.map((f) => `<figure style="margin:0"><img src="file://${f.file}" style="width:422px;display:block"><figcaption><b style="color:#ffe59a">${esc(f.tag)}</b><br>${esc(f.line)}</figcaption></figure>`).join("")}</div></body>`;
  writeFileSync(`${OUT}own-chain.html`, html);
  await tab.send("Emulation.setDeviceMetricsOverride", { width: 1736, height: 900, deviceScaleFactor: 1, mobile: false });
  await tab.goto(`file://${OUT}own-chain.html`, 1500);
  const high = Number(await tab.evaluate(`document.documentElement.scrollHeight`));
  await tab.send("Emulation.setDeviceMetricsOverride", { width: 1736, height: high, deviceScaleFactor: 1, mobile: false });
  await pause(400);
  await tab.shoot(`${OUT}own-chain.png`);
  console.log(`  лист shots/answer-beat/own-chain.png (${sheet.length} кадров), замер shots/answer-beat/own-chain.json`);
  await tab.close();
} catch (err) {
  red++;
  console.error(String(err?.stack ?? err));
} finally {
  await browser.stop();
}
process.exit(red ? 1 : 0);
