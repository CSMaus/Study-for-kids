// the page of the card battle prototype (.local/battle/show.html through the dev server), 844×390:
// the table at the start, a card looked at closely, a strike laid and flying, a miss and a hit on the shield.
// every move is made by real pointer events.
//   CDP_PORT=9442 node scripts/browser/battle-proto.mjs [out dir]
import { mkdirSync, writeFileSync } from "node:fs";
import { launchBrowser } from "./browser.mjs";

const PORT = Number(process.env.CDP_PORT || 9442);
const URL_OF = "http://localhost:1273/@fs/Users/kseni/Documents/GitHub/Study-for-kids/.local/battle/show.html";
const [outDir = "shots/battle"] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(outDir, { recursive: true });
const b = await launchBrowser({ port: PORT });
try {
  const page = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let n = 0;
  const wait = new Map();
  const errors = [];
  ws.addEventListener("message", (e) => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  });
  const send = (method, params = {}) => new Promise((r) => { const id = ++n; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.result?.value;
  const shot = async (name) => {
    const s = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(`${outDir}/${name}.png`, Buffer.from(s.result.data, "base64"));
    console.log("shot", `${outDir}/${name}.png`);
  };
  const mouse = (type, [x, y]) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const click = async (p) => { await mouse("mousePressed", p); await mouse("mouseReleased", p); };
  /** a card dragged into a place, in steps */
  const lay = async (v, slot) => {
    const from = await js(`__battle.card(${v})`), to = await js(`__battle.slot(${slot})`);
    await mouse("mousePressed", from);
    for (let i = 1; i <= 6; i++) await mouse("mouseMoved", [from[0] + ((to[0] - from[0]) * i) / 6, from[1] + ((to[1] - from[1]) * i) / 6]);
    await mouse("mouseReleased", to);
  };
  // the turn is over and the new hand has come to rest
  const idle = async () => { for (let i = 0; i < 60 && (await js("__battle.busy()")); i++) await sleep(100); await sleep(700); };
  const open = async (query) => {
    await send("Page.navigate", { url: `${URL_OF}?${query}` });
    for (let i = 0; i < 50 && !(await js("typeof __battle === 'object'")); i++) await sleep(100);
    await sleep(500);
  };
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 2, mobile: false });

  // 1. the table at the start; 2. a card looked at closely
  await open("seed=7");
  console.log("hand:", JSON.stringify(await js("__battle.state().hand")), "round:", JSON.stringify(await js("__battle.state().round")));
  await shot("1-table");
  const hand = await js("__battle.awake()");
  const big = [...hand].sort((x, y) => y - x)[0];
  await click(await js(`__battle.card(${big})`));
  await sleep(380 * big + 700);
  await shot("2-card");
  await click([700, 350]);
  await sleep(200);

  // 3. "build the strike": the two smallest cards, so that the hint of the largest total shows after the blow
  const small = [...hand].sort((x, y) => x - y);
  await lay(small[0], 0);
  await lay(small[1], 1);
  await sleep(600);
  console.log("laid:", small[0], small[1], "total on the page:", await js("document.getElementById('roll').closest('.res').textContent.length"), "button off:", await js("document.getElementById('go').disabled"));
  await click(await js("__battle.go()"));
  await sleep(480);
  await shot("3-strike");
  for (let i = 0; i < 40 && !(await js("document.getElementById('hint').classList.contains('on')")); i++) await sleep(50);
  await sleep(300);
  await shot("4-hint");
  await idle();
  console.log("after the strike: boss", await js("__battle.state().bossHp"), "resting", JSON.stringify(await js("__battle.state().resting")));

  // 5. "hit the number": a miss (the cards fly back, the boss moves), then a hit by a way the rules name
  await open("seed=7&stage=2");
  const target = await js("__battle.state().round.target");
  const ways = await js("__battle.ways()");
  console.log("shield:", target, "ways:", JSON.stringify(ways.map((w) => w.key)));
  const cards = await js("__battle.awake()");
  const wrong = cards.flatMap((x) => cards.map((y) => [x, y])).find(([x, y]) => x !== y && x + y !== target);
  await lay(wrong[0], 0);
  await lay(wrong[1], 1);
  await sleep(300);
  await click(await js("__battle.go()"));
  await idle();
  console.log("after the miss: hearts", await js("__battle.state().hearts"), "shields", await js("__battle.state().bossHp"));
  const again = await js("__battle.ways()");
  await lay(again[0].pick[0], 0);
  await lay(again[0].pick[1], 1);
  await sleep(600);
  await click(await js("__battle.go()"));
  await sleep(1150);
  await shot("5-shield");
  await idle();
  console.log("after the hit: found", JSON.stringify(await js("__battle.state().found")), "shields", await js("__battle.state().bossHp"));
  console.log("errors:", errors.length ? errors.join(" | ") : "none");
} finally {
  await b.stop();
}
