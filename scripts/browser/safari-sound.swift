// how late the steps are heard in the WebKit of this macOS itself (the one Safari runs on), with nothing kept after it. needs the dev server on :1273.
//   swift scripts/browser/safari-sound.swift scripts/browser/safari-sound.cjs [nohum] [old] [again]      (again: the page is loaded again after and the kept game is continued)
// as in Safari, the page may sound only after a press: the presses are real events of the mouse and the keys given to the view, and no script is run from outside (such a script counts as a
// press). the page drives itself and asks for presses by messages. first a new game, then the page is loaded again and the kept game is continued.
// its window is all but clear, takes no press and no focus; the sound is 54 dB softer than the game's. it ends by itself within 80 s.
import AppKit
import WebKit

setvbuf(stdout, nil, _IOLBF, 0)
let source = try! String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8)
let from = source.range(of: "const HOOK = `")!.upperBound
let hook = String(source[from...].prefix(upTo: source[from...].range(of: "`;")!.lowerBound))
let noHum = CommandLine.arguments.contains("nohum")
let size = NSSize(width: 1440, height: 860)

let run = """
(async () => {
  const say = (o) => webkit.messageHandlers.drive.postMessage(o);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const m = window.__late;
  const resume = AudioContext.prototype.resume;
  const resumes = [];
  AudioContext.prototype.resume = function () {
    const one = [Math.round(performance.now()), null, this.state];
    resumes.push(one);
    // "old": the game as it was before 30.12.2026, which woke only a sound that was "suspended", never an "interrupted" one
    if (window.__old && this.state !== "suspended") return new Promise(() => {});
    const p = resume.call(this);
    p.then(() => (one[1] = Math.round(performance.now())), () => (one[1] = "refused"));
    return p;
  };
  const press = async (id) => {
    const b = document.querySelector(`[data-game="${id}"]`);
    if (!b) return false;
    const r = b.getBoundingClientRect();
    say({ click: [r.x + r.width / 2, r.y + r.height / 2] });
    await wait(150);
    return true;
  };
  // "all": the castle is built whole, as in a game played long (a new game has none of it)
  if (window.__all && !sessionStorage.getItem("all")) {
    while (document.readyState !== "complete") await wait(50);
    const { storeCastle } = await import(location.origin + "/src/lib/castle.ts");
    const { previewState } = await import(location.origin + "/src/castle/state/preview.ts");
    storeCastle(previewState("all"));
    sessionStorage.setItem("all", "1");
    return location.reload();
  }
  if (window.__make) {
    // how long the outside of the castle takes to make, step by step (with "all"), on the page of the menu
    await wait(6000);
    const from = (p) => import(location.origin + p);
    const [{ createOuterCastle }, { castleOf }, masonry, trim, pieces, { createSite }] = await Promise.all([from("/src/castle/outer/castle/castle.ts"), from("/src/castle/outer/castle/assemble.ts"), from("/src/look/masonry.ts"), from("/src/look/castleTrim.ts"), from("/src/look/pieces.ts"),from("/src/castle/outer/site/site.ts")]);
    const { previewState } = await from("/src/castle/state/preview.ts");
    const state = previewState("all");
    const parts = [...state.built, ...state.annexes];
    const time = (f) => { const t = performance.now(); const r = f(); return [Math.round(performance.now() - t), r]; };
    const F = masonry.Faces.prototype;
    let shape = 0, quads = 0;
    for (const name of ["geometry", "farIndex"]) { const real = F[name]; F[name] = function (...a) { if (name === "geometry") quads += this.count; const t = performance.now(); const r = real.apply(this, a); shape += performance.now() - t; return r; }; }
    for (let n = 0; n < 3; n++) {
      shape = quads = 0;
      const [plan, castle] = time(() => castleOf());
      const [made, guest] = time(() => createOuterCastle(castle));
      const [laid] = time(() => guest.setBuilt(parts, false));
      const [site, place] = time(() => createSite());
      const [built] = time(() => place.setBuilt(parts, false));
      const solid = new masonry.Faces(), panes = new masonry.Faces();
      const [towers] = time(() => castle.plan.towers.forEach((t) => masonry.layTower(solid, panes, { ...t, roof: t.roof && { colour: 0x4d9be6, spire: t.roof.spire } })));
      const ofTowers = solid.count;
      const [whole, g] = time(() => solid.geometry());
      const [cut] = time(() => pieces.piecesNearAndFar(g, solid.farIndex(), 12, null, { far: 16, near: 14 }, 6));
      const shine = new masonry.Faces(), t = { solid: new masonry.Faces(), shine: () => shine, pane: shine };
      const domes = castle.plan.trims.filter((x) => x.kind === "dome");
      const [dome] = time(() => domes.forEach((d) => trim.layDome(t, d.at, d.wide / 2, d.high, 0x4d9be6)));
      const kinds = {};
      for (const x of castle.plan.trims) kinds[x.kind] = (kinds[x.kind] ?? 0) + 1;
      say({ log: `make ${n + 1}: ` + JSON.stringify({ plan, made, laid, shapeWithin: Math.round(shape), quads, site, siteBuilt: built, towersAlone: { lay: towers, quads: ofTowers, shape: whole, cut }, domes: { n: domes.length, lay: dome, quads: t.solid.count }, kinds }) });
      await wait(400);
    }
    say({ done: true });
    return;
  }
  const leg = Number(sessionStorage.getItem("leg") ?? 0) + 1;
  sessionStorage.setItem("leg", String(leg));
  let first = leg === 1 ? "start.play" : "start.continue";
  for (let t = 0; t < 200 && !document.querySelector(`[data-game="${first}"]`); t++) await wait(100);
  if (window.__all && document.querySelector('[data-game="start.continue"]')) first = "start.continue";
  await wait(1500);
  const pressed = Math.round(performance.now());
  await press(first);
  for (let t = 0; t < 200; t++) {
    const s = String(window.__game?.state?.() ?? "");
    const phase = window.__walk?.where?.()?.phase;
    if (s.startsWith("walk") && phase === "walk") break;
    if (s.startsWith("pause") && phase === "walk") { await press("start.continue"); await wait(300); }
    await wait(50);
  }
  const entered = performance.now();
  say({ log: `--- ${leg === 1 ? "new game" : "continued after a reload"}: pressed ${pressed}, state ${window.__game?.state?.()} at ${Math.round(performance.now())}` });
  if (window.__cost) {
    // what a frame costs: the work of the page and, waited for, of the graphics card; then the same with each kind of stuff not drawn
    const c = window.__cost;
    const mid = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)] ?? NaN;
    const take = async (ms) => { c.js = []; c.all = []; c.gaps = []; c.kinds = new Map(); c.drawn = 0; await wait(ms); return { js: +mid(c.js).toFixed(1), all: +mid(c.all).toFixed(1), gap: +mid(c.gaps).toFixed(1), worst: Math.round(Math.max(...c.gaps)), frames: c.gaps.length }; };
    if (window.__tour) {
      // the pauses since "play" was pressed, then place after place: just come to it, and walking and turning in it
      const pauses = (from) => m.frames.filter((f) => f[0] >= from && f[1] > 60).map((f) => [Math.round(f[0] - from), Math.round(f[1])]);
      await wait(5000);
      say({ log: `pauses since play (when it ended, how long; in the walk after ${Math.round(entered - pressed)}): ` + JSON.stringify(pauses(pressed)) });
      if (window.__enter) {
        for (const f of m.frames.filter((f) => f[0] >= pressed && f[1] > 150)) {
          const by = {};
          for (const [t, took, name] of c.gl) if (t >= f[0] - f[1] && t < f[0]) { by[name] = by[name] ?? [0, 0]; by[name][0]++; by[name][1] += took; }
          say({ log: `pause of ${Math.round(f[1])} ms, over at ${Math.round(f[0] - pressed)}: ` + JSON.stringify(Object.fromEntries(Object.entries(by).sort((a, b) => b[1][1] - a[1][1]).slice(0, 8).map(([k, v]) => [k, [v[0], Math.round(v[1])]]))) });
        }
        say({ done: true });
        return;
      }
      const { TY } = await import(location.origin + "/src/castle/outer/castle/data.ts");
      for (const [name, x, z, yaw, inCourt] of window.__tour) {
        const came = performance.now();
        const stood = window.__walk.put(x, z, yaw, -0.05, inCourt ? TY : 0);
        await wait(2500);
        const p = pauses(came);
        c.sync = false;
        say({ key: 13, down: true });
        const from = performance.now();
        const spin = setInterval(() => window.__walk.turn(yaw + Math.sin((performance.now() - from) / 700) * 0.9, -0.05), 16);
        const free = await take(3500);
        c.sync = true;
        const waited = await take(2000);
        clearInterval(spin);
        say({ key: 13, down: false });
        const n = document.querySelector("canvas").__info();
        say({ log: `${name} ${stood ? "" : "NOT STOOD "}` + JSON.stringify({ pauses: p, walking: free, card: waited.all, js: waited.js, calls: n.calls, triangles: n.triangles, programs: n.programs, shade: n.shade }) });
      }
      say({ done: true });
      return;
    }
    await wait(4000);
    const info =document.querySelector("canvas").__info?.() ?? {};
    say({ log: "place " + JSON.stringify({ ...window.__walk.where(), ratio: devicePixelRatio, canvas: [...document.querySelectorAll("canvas")].map((k) => [k.width, k.height]), calls: info.calls, triangles: info.triangles, shade: info.shade, programs: info.programs, geometries: info.geometries, textures: info.textures }) });
    say({ log: "free " + JSON.stringify(await take(3000)) });
    c.sync = true;
    say({ log: "waited for the card, standing " + JSON.stringify(await take(3000)) });
    say({ key: 1, down: true });
    say({ log: "waited for the card, walking " + JSON.stringify(await take(3000)) });
    say({ key: 1, down: false });
    await wait(500);
    const base = await take(2000);
    const kinds = [...c.kinds].map(([k, v]) => [k, Math.round(v[0] / c.drawn), Math.round(v[1] / c.drawn)]).sort((a, b) => b[2] - a[2]);
    say({ log: "base " + JSON.stringify(base) });
    for (const [k, calls, tris] of kinds.slice(0, 16)) {
      c.skip = k;
      const r = await take(1100);
      say({ log: `without ${k}: ${(base.all - r.all).toFixed(1)} ms saved; ${calls} calls, ${tris} triangles` });
    }
    say({ done: true });
    return;
  }
  for (const [rest, code] of [[0, 13], [3, 1], [6, 13]]) {
    await wait(rest * 1000);
    const at = performance.now();
    const was = window.__walk.where();
    let moved = null;
    say({ key: code, down: true });
    const watch = setInterval(() => { const w = window.__walk.where(); if (moved === null && Math.hypot(w.x - was.x, w.z - was.z) > 0.05) moved = Math.round(performance.now() - at); }, 10);
    await wait(2400);
    say({ key: code, down: false });
    clearInterval(watch);
    const frames = m.frames.filter((f) => f[0] >= at);
    say({ log: `rest ${rest} s: ` + JSON.stringify({ key: Math.round((m.keys.find((k) => k[1] >= at)?.[1] ?? NaN) - at), moved, given: m.starts.filter((s) => s[0] >= at).slice(0, 4).map((s) => [Math.round(s[0] - at), s[1], s[2]]), signal: Math.round((m.loud.find((t) => t >= at) ?? NaN) - at), behind: Math.max(...m.behind.filter((b) => b[0] >= at).map((b) => b[1])), frames: frames.length, longest: Math.round(Math.max(...frames.map((f) => f[1]))), contexts: m.contexts.map((c) => [c.ctx.state, c.ctx.currentTime.toFixed(2), c.ctx.outputLatency, c.states.map((s) => [s[0], Math.round(s[1])])]), resumes: resumes.slice(0, 6), silent: window.__ambience.soundCounts().silent }) });
  }
  if (leg === 1 && window.__again) location.reload(); else say({ done: true });
})().catch((e) => webkit.messageHandlers.drive.postMessage({ log: "RED " + e, done: true }));
"""

// "cost": counts the work of every frame and what is drawn in it by the kinds of its stuffs
let costHook = """
(() => {
  const c = (window.__cost = { js: [], all: [], gaps: [], kinds: new Map(), drawn: 0, sync: false, skip: null });
  const G = WebGL2RenderingContext.prototype;
  const names = new WeakMap(), sources = new WeakMap();
  let program = null, gl = null, drew = false, last = 0;
  const { shaderSource, attachShader, useProgram } = G;
  G.shaderSource = function (s, t) { sources.set(s, t); return shaderSource.call(this, s, t); };
  G.attachShader = function (p, s) { names.set(p, (names.get(p) ?? "") + (sources.get(s) ?? "")); return attachShader.call(this, p, s); };
  const usual = /^(modelMatrix|modelViewMatrix|projectionMatrix|viewMatrix|normalMatrix|cameraPosition|isOrthographic|diffuse|emissive|opacity|toneMapping.*|fog.*|receiveShadow|ambientLightColor|lightProbe|map|mapTransform|alphaTest|directional.*|hemisphere.*|point.*|spot.*|morph.*|bone.*|uvTransform|batching.*|instan.*|clipping.*)$/;
  const kindOf = (p) => {
    const s = names.get(p) ?? "";
    if (!s.startsWith("=")) {
      const own = [...new Set([...s.matchAll(/uniform\\s+(?:highp |mediump |lowp )?\\w+\\s+(\\w+)/g)].map((m) => m[1]).filter((n) => !usual.test(n)))].slice(0, 5).join("+");
      const flags = ["USE_INSTANCING ", "USE_MAP ", "USE_COLOR ", "USE_SHADOWMAP ", "ALPHA_TO_COVERAGE", "DOUBLE_SIDED"].filter((d) => s.includes("#define " + d.trim())).map((d) => d.trim().replace("USE_", "")).join(",");
      names.set(p, "=" + (s.match(/#define SHADER_NAME (\\S+)/)?.[1] ?? "?") + " [" + own + "] " + flags);
    }
    return names.get(p);
  };
  G.useProgram = function (p) { program = p; return useProgram.call(this, p); };
  for (const [name, count, many] of [["drawArrays", 2, null], ["drawElements", 1, null], ["drawArraysInstanced", 2, 3], ["drawElementsInstanced", 1, 4], ["drawRangeElements", 3, null]]) {
    const real = G[name];
    G[name] = function (...a) {
      gl = this; drew = true;
      const k = kindOf(program);
      const v = c.kinds.get(k) ?? [0, 0];
      v[0]++; v[1] += (a[count] / 3) * (many ? a[many] : 1);
      c.kinds.set(k, v);
      if (c.skip !== k) return real.apply(this, a);
    };
  }
  // the time within each command to the graphics card, by the stretches between two frames ("enter")
  if (window.__enter) {
    c.gl = [];
    for (const name of Object.getOwnPropertyNames(G)) {
      const d = Object.getOwnPropertyDescriptor(G, name);
      if (typeof d.value !== "function" || name === "constructor") continue;
      const real = d.value;
      G[name] = function (...a) { const t = performance.now(); const r = real.apply(this, a); const took = performance.now() - t; if (took >= 1) c.gl.push([t, took, name]); return r; };
    }
    for (const [who, names] of [[CanvasRenderingContext2D.prototype, ["getImageData", "putImageData", "drawImage"]], [JSON, ["parse", "stringify"]]])
      for (const name of names) { const real = who[name]; who[name] = function (...a) { const t = performance.now(); const r = real.apply(this, a); const took = performance.now() - t; if (took >= 1) c.gl.push([t, took, name]); return r; }; }
  }
  const raf = window.requestAnimationFrame;
  const pixel = new Uint8Array(4);
  window.requestAnimationFrame = (f) => raf.call(window, (t) => {
    drew = false;
    const from = performance.now();
    f(t);
    if (!drew) return;
    const js = performance.now();
    if (c.sync) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    c.js.push(js - from); c.all.push(performance.now() - from); c.drawn++;
    if (last) c.gaps.push(from - last);
    last = from;
  });
})();
"""

final class Drive: NSObject, WKScriptMessageHandler {
  weak var view: WKWebView!
  func mouse(_ type: NSEvent.EventType, _ p: NSPoint) -> NSEvent {
    NSEvent.mouseEvent(with: type, location: p, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: view.window!.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1)!
  }
  func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
    guard let o = message.body as? [String: Any] else { return }
    if let s = o["log"] as? String { print(s) }
    if let c = o["click"] as? [Double] {
      let p = NSPoint(x: c[0], y: size.height - c[1])
      view.mouseDown(with: mouse(.leftMouseDown, p))
      view.mouseUp(with: mouse(.leftMouseUp, p))
    }
    if let code = o["key"] as? Int, let down = o["down"] as? Bool {
      let text = code == 13 ? "w" : "s"
      let e = NSEvent.keyEvent(with: down ? .keyDown : .keyUp, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: view.window!.windowNumber, context: nil, characters: text, charactersIgnoringModifiers: text, isARepeat: false, keyCode: UInt16(code))!
      if down { view.keyDown(with: e) } else { view.keyUp(with: e) }
    }
    if o["done"] != nil { exit(0) }
  }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let config = WKWebViewConfiguration()
config.websiteDataStore = .nonPersistent()
config.mediaTypesRequiringUserActionForPlayback = .audio
let drive = Drive()
config.userContentController.add(drive, name: "drive")
config.userContentController.addUserScript(WKUserScript(source: (noHum ? "window.__noHum = true;" : "") + (CommandLine.arguments.contains("old") ? "window.__old = true;" : "") + (CommandLine.arguments.contains("again") ? "window.__again = true;" : "") + (CommandLine.arguments.contains("make") ? "window.__make = true;" : "") + (CommandLine.arguments.contains("enter") ? "window.__enter = true;" : "") + (CommandLine.arguments.contains("all") ? "window.__all = true;" : "") + (CommandLine.arguments.contains("cost") ? costHook : "") + (CommandLine.arguments.contains("tour") ? "window.__tour = [['meadow', -30, 10, 1.57], ['village', 0, 20, 3.14], ['before the castle', -14, -30, 3.14], ['castle court', -14, -44.5, 3.14, 1], ['west of the castle', -48, -44, 2.6]];" : "") + hook + ";\n" + run, injectionTime: .atDocumentStart, forMainFrameOnly: true))
let frame = NSRect(origin: .zero, size: size)
let view = WKWebView(frame: frame, configuration: config)
drive.view = view
let window = NSWindow(contentRect: frame, styleMask: [.borderless], backing: .buffered, defer: false)
window.contentView = view
window.makeFirstResponder(view)
window.alphaValue = 0.02
window.ignoresMouseEvents = true
window.level = .floating
window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
window.orderFrontRegardless()
// "media": another page of the same browser plays a long file of sound, as a tab with a video does (a tone 66 dB under the loudest, not heard)
let mediaConfig = WKWebViewConfiguration()
mediaConfig.websiteDataStore = .nonPersistent()
mediaConfig.mediaTypesRequiringUserActionForPlayback = []
let media = WKWebView(frame: NSRect(x: 0, y: 0, width: 200, height: 60), configuration: mediaConfig)
if CommandLine.arguments.contains("media") {
  view.addSubview(media)
  media.loadHTMLString("""
  <audio id=a controls></audio><script>
  const n = 48000 * 120, b = new ArrayBuffer(44 + n * 2), d = new DataView(b);
  const s = (at, t) => [...t].forEach((c, i) => d.setUint8(at + i, c.charCodeAt(0)));
  s(0, "RIFF"); d.setUint32(4, 36 + n * 2, true); s(8, "WAVEfmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, 48000, true); d.setUint32(28, 96000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, "data"); d.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) d.setInt16(44 + i * 2, Math.sin(i / 20) * 16, true);
  a.src = URL.createObjectURL(new Blob([b], { type: "audio/wav" })); a.play();
  </script>
  """, baseURL: nil)
}
view.load(URLRequest(url: URL(string: "http://localhost:1273/castle")!))
DispatchQueue.main.asyncAfter(deadline: .now() + 80) { print("RED: over the time"); exit(1) }
app.run()
