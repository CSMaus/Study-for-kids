// the check of the layout of the game screen (docs/story-pack-k2-cas-fix/30-GAME-SCREEN.md, sections 9 and 11), a mode of the crawler castle-crawl.mjs. no tokens:
//   npm run crawl:layout            CRAWL_LAYOUT=1: every state of the map × every size of the window × every language of the game (× every look of the buttons and every set of icons, when the game has those settings)
//   CRAWL_LAYOUT=narrow|wide        a half of the sizes: narrow is the computer up to 820 wide and the phone both ways; wide is the computer from 1024. the report goes to report-layout-<half>.txt
//   CRAWL_STATES=a,b                only these states (for the one who writes a task about a screen); the report goes to report-layout-part.txt
//   CRAWL_LANGS=ru,en               only these languages
//   CRAWL_DEVICE=desktop|phone      one device, as in the crawler
// the crawler brings the page into a state by the ways of the map (the shortest, a jump by the plan of rooms counts); here the window is then made each size in turn with no reload, the language is
// changed with no reload, and the page is asked what does not fit. every finding is of the level "стоп" and has a picture.
// out: shots/crawl/report-layout.txt (a line a state × size × look, the findings, the totals G1–G12), shots/crawl/layout/<state>-<width>.jpg (every state on the narrow and the wide window, for the
// lens lenses/shell.md), shots/crawl/layout/fail/*.jpg (a picture a finding).
// what the check reads from the map (docs/KIDS-CASTLE-STATES.json, the block `layout`): the selector of the game layer and of the picture of the world, the marks of the common components
// (data-ui), the sizes, the languages, the way the language and the look of the buttons are changed. a task changes the map, not this file.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pause } from "./castle-cdp.mjs";

/** "" (the mode is off), "1", "narrow" or "wide" */
export const LAYOUT = (() => {
  const v = process.env.CRAWL_LAYOUT ?? "";
  return v === "" || v === "0" ? "" : v === "narrow" || v === "wide" ? v : "1";
})();
const ONLY_STATES = (process.env.CRAWL_STATES ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const ONLY_LANGS = (process.env.CRAWL_LANGS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const GS = ["G1", "G2", "G3", "G4", "G5", "G6", "G7", "G9", "G12", "X"];
const SHOULD = {
  G1: "мир во всё окно, страница не прокручивается",
  G2: "вне игрового слоя на экране ничего нет: ни шапки сайта, ни ссылок, ни боковых панелей, ни полей вокруг картинки",
  G3: "каждая кнопка, плашка и подпись игрового слоя сделана общим компонентом (признак data-ui)",
  G4: "содержимое кнопки и плашки не шире и не выше её самой, текст не обрезан",
  G5: "подпись пункта колеса лежит внутри листа",
  G6: "каждый потомок панели внутри панели, каждый блок экрана внутри окна",
  G7: "блоки экрана не наезжают друг на друга",
  G9: "самая длинная подпись любого языка игры остаётся в своей кнопке",
  G12: "раздел для взрослых на игровом экране не виден",
  X: "экран ведёт себя как игра, а не как страница (30-GAME-SCREEN.md, раздел 11.4)",
};

/**
 * runs in the page. `L` is the block `layout` of the map plus `safe` (the cut-outs of the screen that are emulated, or null). gives, for every point G, a list of { name, label, what, detail }:
 * `name` and `what` do not change with the size of the window or the language (the same finding at another size is the same line), `detail` holds the numbers.
 */
export function pageCheck(L) {
  const vw = innerWidth, vh = innerHeight, EPS = 1.5, MAX = 40;
  const out = { vw, vh, layer: false, world: false, g: { G1: [], G2: [], G3: [], G4: [], G5: [], G6: [], G7: [], G12: [], X: [] }, more: {}, seen: { buttons: 0, panels: 0, texts: 0, marked: 0, wheel: 0, scrolls: 0, covered: [] } };
  const all = (s, root = document) => { try { return s ? [...root.querySelectorAll(s)] : []; } catch (e) { return []; } };
  const is = (el, s) => { try { return !!s && el.matches(s); } catch (e) { return false; } };
  const near = (el, s) => { try { return s ? el.closest(s) : null; } catch (e) { return null; } };
  const css = (el) => getComputedStyle(el);
  const rect = (el) => el.getBoundingClientRect();
  const short = (t, n = 30) => String(t || "").replace(/\s+/g, " ").trim().slice(0, n);
  const alpha = (c) => {
    if (!c || c === "transparent") return 0;
    if (c.includes("/")) return parseFloat(c.split("/")[1]) || 0;
    const m = c.match(/^rgba\(([^)]+)\)/);
    return m ? parseFloat(m[1].split(",")[3]) || 0 : 1;
  };
  const boxed = (el) => {
    const r = rect(el);
    if (r.width < 2 || r.height < 2) return false;
    if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const s = css(el);
    return s.visibility === "visible" && s.display !== "none";
  };
  const layer = all(L.layer).find(boxed) ?? null;
  const world = all(L.world).find(boxed) ?? null;
  out.layer = !!layer;
  out.world = !!world;
  const scope = layer ?? document.body;
  const surfaces = (L.surfaces ?? []).flatMap((s) => all(s));
  const ignored = (L.ignore ?? []).flatMap((s) => all(s));
  const big = (el) => { const r = rect(el); return r.width >= vw * 0.95 && r.height >= vh * 0.95; };
  const paintsBack = (s) => alpha(s.backgroundColor) > 0.05 || s.backgroundImage !== "none" || (s.backdropFilter && s.backdropFilter !== "none");
  const paintsEdge = (s) => ["Top", "Right", "Bottom", "Left"].some((k) => parseFloat(s[`border${k}Width`]) > 0 && s[`border${k}Style`] !== "none" && alpha(s[`border${k}Color`]) > 0.05) || s.boxShadow !== "none";

  /* ----- the names: the same element has the same name at every size and in every language ----- */
  const own = (el) => {
    for (const k of ["data-game", "data-castle", "data-walk", "data-setting", "data-tool", "data-room"]) {
      const v = el.getAttribute(k);
      if (v !== null) return `${k.slice(5)}=${v}`;
    }
    const slot = el.getAttribute("data-slot"), part = el.getAttribute("data-part");
    return slot || part ? [slot, part].filter(Boolean).join("/") : "";
  };
  const base = (el) => {
    const tag = el.tagName.toLowerCase();
    const mine = own(el);
    if (mine) return `${tag}[${mine}]`;
    const hops = [tag];
    let up = el.parentElement;
    while (up && up !== document.body && !own(up) && hops.length < 4) { hops.unshift(up.tagName.toLowerCase()); up = up.parentElement; }
    return `${up && up !== document.body && own(up) ? `[${own(up)}] ` : ""}${hops.join(">")}`;
  };
  const names = new Map();
  const counts = new Map();
  for (const el of document.body.querySelectorAll("*")) {
    const b = base(el);
    const n = (counts.get(b) ?? 0) + 1;
    counts.set(b, n);
    names.set(el, [b, n]);
  }
  const name = (el) => { const x = names.get(el); return x ? (counts.get(x[0]) > 1 ? `${x[0]}#${x[1]}` : x[0]) : el.tagName.toLowerCase(); };
  const label = (el) => short(el.getAttribute("aria-label") || el.innerText || el.value || el.getAttribute("title") || "");
  const add = (g, el, what, detail = "", other = null) => {
    if (out.g[g].length >= MAX) { out.more[g] = (out.more[g] ?? 0) + 1; return; }
    out.g[g].push({ name: el ? name(el) + (other ? ` и ${name(other)}` : "") : "", label: el ? label(el) + (other ? ` / ${label(other)}` : "") : "", what, detail });
  };

  /* ----- is the element under a cover (a screen or a veil that lies over the whole window and is not its own ancestor)? what is under a cover is not on the screen ----- */
  const covers = (a, el) => a !== el && !a.contains(el) && a !== world && !(world && a.contains(world)) && big(a) && paintsBack(css(a)) && css(a).pointerEvents !== "none" && !surfaces.includes(a);
  const under = (el) => {
    const r = rect(el);
    const x = Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), y = Math.min(vh - 1, Math.max(0, r.top + r.height / 2));
    const hit = document.elementFromPoint(x, y);
    if (!hit || el.contains(hit) || hit.contains(el) || surfaces.includes(hit)) return false;
    for (let a = hit; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
      if (a.contains(el)) break;
      if (covers(a, el)) return true;
      for (const sib of a.parentElement?.children ?? []) if (sib !== a && covers(sib, el) && (sib.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING)) return true;
    }
    return false;
  };
  const onScreen = (el) => boxed(el) && !under(el);
  /** for what stands outside the game layer: is it hidden by the game (the layer or the picture of the world lies over it at its middle and both its ends)? */
  const hiddenByGame = (el) => {
    const r = rect(el);
    const y = Math.min(vh - 1, Math.max(0, r.top + r.height / 2));
    return [0.5, 0.15, 0.85].every((f) => {
      const hit = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width * f)), y);
      return !!hit && !el.contains(hit) && ((layer && layer.contains(hit)) || (world && (hit === world || world.parentElement?.contains(hit))));
    });
  };
  /** the nearest ancestor (below `stop`) that scrolls its content and has something to scroll */
  const scroller = (el, stop) => {
    for (let a = el.parentElement; a && a !== stop && a !== document.body; a = a.parentElement) {
      const s = css(a);
      if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (a.scrollHeight > a.clientHeight + 1 || a.scrollWidth > a.clientWidth + 1)) return a;
    }
    return null;
  };
  /** the nearest ancestor (below `stop`) that cuts its content off */
  const clipper = (el, stop) => {
    for (let a = el.parentElement; a && a !== stop && a !== document.body; a = a.parentElement) {
      const s = css(a);
      if (s.overflowY !== "visible" || s.overflowX !== "visible") return a;
    }
    return null;
  };

  /* ----- what is on the screen ----- */
  const BUTTON = 'button, [role="button"], [role="switch"], a[href], input, select, textarea, summary';
  const mark = L.mark ?? {};
  const anyMark = "[data-ui]";
  const inScope = [...scope.querySelectorAll("*")].filter((el) => el !== world && !(world && el.contains(world)) && !surfaces.includes(el) && !ignored.some((x) => x === el || x.contains(el)));
  const buttons = inScope.filter((el) => (is(el, BUTTON) || is(el, mark.button)) && !(el.parentElement && near(el.parentElement, BUTTON)) && onScreen(el));
  const inButton = (el) => buttons.some((b) => b !== el && b.contains(el));
  const isButton = (el) => buttons.includes(el);
  const holdsText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
  // a plate: an element marked as a panel or a block of the screen, or one that paints a ground or an edge of its own (the build has no marks yet)
  const plates = inScope.filter((el) => {
    if (isButton(el) || inButton(el) || big(el)) return false;
    if (is(el, mark.panel) || is(el, mark.hud) || is(el, mark.wheelItem)) return onScreen(el);
    if (/^(svg|canvas|img|path|g|rect|circle|polygon|line|use|defs|clippath|pattern|text|tspan|ellipse|polyline)$/i.test(el.tagName)) return false;
    const s = css(el);
    if (!(paintsBack(s) || paintsEdge(s))) return false;
    const r = rect(el);
    if (!short(el.innerText) && (r.width < 24 || r.height < 24)) return false;
    return onScreen(el);
  });
  const pictures = inScope.filter((el) => /^(svg|canvas|img)$/i.test(el.tagName) && !inButton(el) && !near(el.parentElement ?? el, "svg") && rect(el).width >= 24 && rect(el).height >= 24 && !big(el) && onScreen(el));
  const texts = inScope.filter((el) => !isButton(el) && !inButton(el) && !near(el, "svg") && holdsText(el) && onScreen(el));
  const blocks = [...new Set([...buttons, ...plates, ...pictures, ...texts])];
  out.seen.buttons = buttons.length;
  out.seen.panels = plates.length;
  out.seen.texts = texts.length;
  out.seen.marked = all(anyMark, scope).length;
  const depth = (el) => { let n = 0; for (let a = el; a; a = a.parentElement) n++; return n; };

  /* ----- G1: the world is the whole window, the page does not scroll ----- */
  if (!world) add("G1", null, "картинки мира на экране нет");
  else {
    const r = rect(world);
    if (r.left > EPS || r.top > EPS || r.right < vw - EPS || r.bottom < vh - EPS) add("G1", world, "мир занимает не всё окно", `картинка ${Math.round(r.width)}×${Math.round(r.height)} от ${Math.round(r.left)},${Math.round(r.top)} в окне ${vw}×${vh}`);
  }
  if (layer) {
    const r = rect(layer);
    if (r.left > EPS || r.top > EPS || r.right < vw - EPS || r.bottom < vh - EPS) add("G1", layer, "игровой слой занимает не всё окно", `слой ${Math.round(r.width)}×${Math.round(r.height)} от ${Math.round(r.left)},${Math.round(r.top)} в окне ${vw}×${vh}`);
  }
  const doc = document.scrollingElement ?? document.documentElement;
  if (doc.scrollHeight > doc.clientHeight + 1) add("G1", null, "страница прокручивается по вертикали", `высота страницы ${doc.scrollHeight} при окне ${doc.clientHeight}`);
  if (doc.scrollWidth > doc.clientWidth + 1) add("G1", null, "страница прокручивается по горизонтали", `ширина страницы ${doc.scrollWidth} при окне ${doc.clientWidth}`);

  /* ----- G2: nothing of the site is on the screen outside the game layer ----- */
  if (!layer) add("G2", null, "игрового слоя нет: экран нарисован страницей сайта");
  const shows = (el) => {
    if (/^(img|svg|canvas|video|input|button|select|textarea|a)$/i.test(el.tagName)) return true;
    const s = css(el);
    return holdsText(el) || ((paintsBack(s) || paintsEdge(s)) && !big(el));
  };
  const outside = [];
  const walk = (el) => {
    for (const child of el.children) {
      if (child === layer || child === world || /^(script|style|link|template|noscript)$/i.test(child.tagName)) continue;
      const holds = (layer && child.contains(layer)) || (world && child.contains(world));
      if (!boxed(child)) continue;
      const r = rect(child);
      if (r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) { if (!holds) continue; }
      if (!holds && shows(child)) {
        if (layer && hiddenByGame(child)) out.seen.covered.push(name(child));
        else outside.push(child);
        continue;
      }
      walk(child);
    }
  };
  walk(document.body);
  // the leaves are told by the block they stand in: a header is one line, not a line a link
  const groups = new Map();
  for (const el of outside) {
    const top = near(el, 'header, nav, aside, footer, [data-slot="topbar"], [data-slot="castle"], [data-slot="side"]') ?? el;
    if (!groups.has(top)) groups.set(top, []);
    groups.get(top).push(el);
  }
  for (const [top, list] of groups) add("G2", top, "на экране вне игрового слоя", `${list.length} элементов: ${[...new Set(list.map(label).filter(Boolean))].slice(0, 6).join(" ¦ ")}`);
  if (layer && world) {
    const r = rect(world);
    const gap = Math.max(r.left, r.top, vw - r.right, vh - r.bottom);
    if (gap > EPS) add("G2", world, "вокруг картинки мира поля", `до ${Math.round(gap)} px`);
  }

  /* ----- G3: the buttons, the plates and the words of the game layer are the common components ----- */
  const looseButtons = buttons.filter((b) => !near(b, mark.button));
  const loosePlates = plates.filter((p) => !near(p, anyMark) && paintsBack(css(p)));
  const topPlates = loosePlates.filter((p) => !loosePlates.some((q) => q !== p && q.contains(p)));
  const looseTexts = texts.filter((t) => !near(t, anyMark) && !loosePlates.some((p) => p.contains(t)));
  if (!layer) {
    // the screen is a page of the site: its buttons are told in one line, G2 has said the rest
    if (looseButtons.length + topPlates.length) add("G3", null, "экран нарисован страницей сайта: её кнопки и плашки без признака общего компонента", `кнопок ${looseButtons.length}, плашек ${topPlates.length}: ${[...new Set(looseButtons.map(label).filter(Boolean))].slice(0, 8).join(" ¦ ")}`);
  } else {
    for (const b of looseButtons) add("G3", b, "кнопка без признака общего компонента");
    for (const p of topPlates) add("G3", p, "плашка без признака общего компонента");
    if (looseTexts.length) add("G3", looseTexts[0], "подпись на экране вне общих компонентов", `${looseTexts.length} подписей: ${looseTexts.slice(0, 5).map(label).join(" ¦ ")}`);
  }

  /* ----- G4: what a button or a plate holds is not wider or taller than it ----- */
  const textRects = (el, direct) => {
    const list = [];
    const it = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = it.nextNode(); n; n = it.nextNode()) {
      if (!n.textContent.trim() || (direct && n.parentElement !== el)) continue;
      const p = n.parentElement;
      if (!p || !boxed(p) || near(p, "svg")) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) if (r.width > 0.5 && r.height > 0.5) list.push(r);
    }
    return list;
  };
  const fits = (el, kind) => {
    const r = rect(el), s = css(el);
    const flat = s.display === "inline";
    if (!flat) {
      const dx = el.scrollWidth - el.clientWidth, dy = el.scrollHeight - el.clientHeight;
      const scrollsY = /(auto|scroll)/.test(s.overflowY);
      // a plate is asked only about its own words here: what its children do is G6
      if (dx > 1 && kind === "кнопка" && !/^(input|select|textarea)$/i.test(el.tagName)) { add("G4", el, `содержимое шире, чем ${kind}`, `на ${dx} px при ширине ${el.clientWidth}`); return; }
      if (dy > 2 && !scrollsY && kind === "кнопка") { add("G4", el, `содержимое выше, чем ${kind}`, `на ${dy} px при высоте ${el.clientHeight}`); return; }
    }
    const rects = textRects(el, kind !== "кнопка");
    const outX = Math.max(0, ...rects.map((t) => Math.max(r.left - t.left, t.right - r.right)));
    const outY = Math.max(0, ...rects.map((t) => Math.max(r.top - t.top, t.bottom - r.bottom)));
    if (outX > EPS) { add("G4", el, `текст выходит за край по ширине (${kind})`, `на ${Math.round(outX)} px`); return; }
    if (outY > 3) { add("G4", el, `текст выходит за край по высоте (${kind})`, `на ${Math.round(outY)} px`); return; }
    // words cut with dots, in the element or in what it holds
    for (const t of [el, ...el.querySelectorAll("*")]) {
      const ts = css(t);
      if (ts.overflowX !== "visible" && t.scrollWidth > t.clientWidth + 1 && holdsText(t) && boxed(t)) { add("G4", el, `текст обрезан (${kind})`, `на ${t.scrollWidth - t.clientWidth} px${ts.textOverflow === "ellipsis" ? ", многоточием" : ""}`); return; }
    }
  };
  for (const b of buttons) fits(b, "кнопка");
  for (const p of plates) fits(p, "плашка");

  /* ----- G5: the words of an item of the wheel lie inside its leaf ----- */
  const wheel = all(mark.wheelItem, scope).filter(onScreen);
  out.seen.wheel = wheel.length;
  for (const w of wheel) {
    const r = rect(w);
    const rects = textRects(w, false);
    const o = Math.max(0, ...rects.map((t) => Math.max(r.left - t.left, t.right - r.right, r.top - t.top, t.bottom - r.bottom)));
    if (o > EPS) add("G5", w, "подпись пункта колеса выходит за лист", `на ${Math.round(o)} px`);
    else for (const t of [w, ...w.querySelectorAll("*")]) if (css(t).overflowX !== "visible" && t.scrollWidth > t.clientWidth + 1 && holdsText(t)) { add("G5", w, "подпись пункта колеса обрезана", `на ${t.scrollWidth - t.clientWidth} px`); break; }
  }

  /* ----- G6: a child of a panel is inside the panel; a block of the screen is inside the window ----- */
  const panels = plates.filter((p) => p.children.length > 0);
  for (const p of panels) {
    const r = rect(p), s = css(p);
    const cutsX = s.overflowX !== "visible", cutsY = s.overflowY !== "visible";
    if (cutsX && p.scrollWidth > p.clientWidth + 1) add("G6", p, /(auto|scroll)/.test(s.overflowX) ? "панель прокручивается по горизонтали" : "содержимое обрезано панелью по ширине", `на ${p.scrollWidth - p.clientWidth} px`);
    if (cutsY && p.scrollHeight > p.clientHeight + 1) {
      if (/(auto|scroll)/.test(s.overflowY)) out.seen.scrolls++;
      else add("G6", p, "содержимое обрезано панелью по высоте", `на ${p.scrollHeight - p.clientHeight} px`);
    }
    if (cutsX && cutsY) continue;
    const stack = [...p.children];
    while (stack.length) {
      const d = stack.shift();
      if (!boxed(d) || css(d).position === "fixed") continue;
      const q = rect(d);
      const o = Math.max(cutsX ? 0 : Math.max(r.left - q.left, q.right - r.right), cutsY ? 0 : Math.max(r.top - q.top, q.bottom - r.bottom));
      if (o > EPS) { add("G6", d, "выходит за свою панель", `на ${Math.round(o)} px из ${name(p)}`); continue; }
      if (plates.includes(d) || css(d).overflowX !== "visible" || css(d).overflowY !== "visible") continue;
      stack.push(...d.children);
    }
  }
  const off = [];
  for (const b of blocks.sort((a, c) => depth(a) - depth(c))) {
    if (off.some((o) => o.contains(b)) || scroller(b, scope)) continue;
    const r = rect(b);
    const o = Math.max(-r.left, -r.top, r.right - vw, r.bottom - vh);
    if (o <= EPS) continue;
    off.push(b);
    const gone = r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh;
    add("G6", b, gone ? "блок целиком за краем окна" : "блок выходит за край окна", `на ${Math.round(o)} px`);
  }

  /* ----- G7: the blocks of the screen do not lie on each other ----- */
  const told = [];
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i], b = blocks[j];
      if (a.contains(b) || b.contains(a)) continue;
      const p = rect(a), q = rect(b);
      const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
      if (w <= 2 || h <= 2) continue;
      // a pair cut apart by the edge of a scrolling or cutting ancestor of one of them does not meet on the screen
      const ca = clipper(a, scope), cb = clipper(b, scope);
      const seen = (el, c) => { if (!c) return true; const e = rect(el), k = rect(c); return Math.min(e.right, k.right) - Math.max(e.left, k.left) > 2 && Math.min(e.bottom, k.bottom) - Math.max(e.top, k.top) > 2; };
      if (!seen(a, ca) || !seen(b, cb)) continue;
      if (ca !== cb && ((ca && !ca.contains(b)) || (cb && !cb.contains(a)))) {
        const k = rect(ca && !ca.contains(b) ? ca : cb), other = ca && !ca.contains(b) ? q : p;
        if (Math.min(other.right, k.right) - Math.max(other.left, k.left) <= 2 || Math.min(other.bottom, k.bottom) - Math.max(other.top, k.top) <= 2) continue;
      }
      if (told.some(([x, y]) => (x.contains(a) && y.contains(b)) || (x.contains(b) && y.contains(a)))) continue;
      told.push([a, b]);
      add("G7", a, "блоки наезжают друг на друга", `на ${Math.round(w)}×${Math.round(h)} px`, b);
    }
  }

  /* ----- G12: the part for grown-ups is not on the game screen ----- */
  for (const el of all(L.grownup).filter((x) => (layer && !layer.contains(x) ? boxed(x) && !hiddenByGame(x) : onScreen(x)))) add("G12", el, "вход для взрослых виден на экране");

  /* ----- section 11.4: the screen is a game, not a page ----- */
  const picked = [...texts, ...buttons].filter((el) => { const s = css(el); return (s.userSelect || s.webkitUserSelect) !== "none"; });
  if (picked.length) add("X", picked[0], "текст выделяется мышью", `${picked.length} элементов: ${picked.slice(0, 4).map(label).join(" ¦ ")}`);
  const spot = document.elementFromPoint(vw / 2, vh / 2) ?? document.body;
  const menu = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: vw / 2, clientY: vh / 2, button: 2 });
  if (spot.dispatchEvent(menu)) add("X", null, "по правой кнопке мыши появляется меню браузера");
  if (!document.title.trim()) add("X", null, "у вкладки нет заголовка");
  if (!all('link[rel~="icon"]').some((l) => l.getAttribute("href"))) add("X", null, "у вкладки нет значка");
  const meta = (document.querySelector('meta[name="viewport"]')?.getAttribute("content") ?? "").replace(/\s+/g, "");
  if (!meta.includes("width=device-width")) add("X", null, "нет meta viewport с width=device-width");
  if (!meta.includes("viewport-fit=cover")) add("X", null, "вырезы экрана не учтены: в meta viewport нет viewport-fit=cover");
  if (window.__layoutSafe === undefined) {
    let uses = false;
    for (const sheet of document.styleSheets) { try { for (const rule of sheet.cssRules) if (rule.cssText.includes("safe-area-inset")) { uses = true; break; } } catch (e) { /* a sheet of another site */ } if (uses) break; }
    window.__layoutSafe = uses || [...scope.querySelectorAll("[style]")].some((el) => (el.getAttribute("style") || "").includes("safe-area-inset"));
  }
  if (!window.__layoutSafe) add("X", null, "вырезы экрана не учтены: ни одно правило вида не берёт безопасные отступы (safe-area-inset)");
  if (L.safe) {
    const s = L.safe;
    for (const b of [...buttons, ...plates.filter((p) => !plates.some((q) => q !== p && q.contains(p)))]) {
      const r = rect(b);
      if (scroller(b, scope)) continue;
      if (r.left < s.left - EPS || r.right > vw - s.right + EPS || r.top < s.top - EPS || r.bottom > vh - s.bottom + EPS) add("X", b, "блок стоит под вырезом экрана", `вырезы слева ${s.left}, справа ${s.right}, снизу ${s.bottom}`);
    }
  }
  for (const el of buttons.filter((b) => /^(select)$/i.test(b.tagName) || (/^input$/i.test(b.tagName) && /^(checkbox|radio|range|color|date|file|number)$/.test(b.type)))) {
    const s = css(el);
    if ((s.appearance || s.webkitAppearance) !== "none") add("X", el, "стандартный элемент браузера");
  }
  for (const el of [scope, ...inScope]) {
    const s = css(el);
    if (!/(auto|scroll)/.test(s.overflowY + s.overflowX) || !(el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1) || !boxed(el)) continue;
    const bar = getComputedStyle(el, "::-webkit-scrollbar");
    const styled = s.scrollbarWidth !== "auto" || s.scrollbarColor !== "auto" || (bar && bar.width !== "auto" && bar.width !== s.width) || (bar && bar.display === "none");
    if (!styled) add("X", el, "стандартная полоса прокрутки браузера");
  }
  return out;
}

/* ---------- what is written down ---------- */
/** `lines[state][device|size|view] = { state, size, view, langs: Set, counts: { G: n }, note }` */
const lines = new Map();
/** the findings, a line a (state, G, element, what); the sizes and the languages it was seen at are gathered */
const found = new Map();
const shotsMade = [];
const notes = [];
const timing = [];
let viewsNote = "";
let iconsNote = "";
let wheelSeen = false;
let safeNote = "";

const sizeKey = (z) => `${z.w}×${z.h}${z.touch ? " касания" : ""}${z.safe ? " вырез" : ""}`;

function plan(map, device) {
  const L = map.layout ?? {};
  const raw = (L.sizes ?? {})[device.id] ?? [[device.width, device.height]];
  let sizes = raw.map(([w, h]) => ({ w, h, touch: !!device.mobile, safe: false }));
  if (LAYOUT === "narrow") sizes = sizes.filter((z) => device.mobile || z.w <= 820);
  if (LAYOUT === "wide") sizes = sizes.filter((z) => !device.mobile && z.w >= 1024);
  let langs = L.langs ?? ["ru"];
  if (ONLY_LANGS.length) langs = langs.filter((l) => ONLY_LANGS.includes(l));
  return { sizes, langs: langs.length ? langs : ["ru"] };
}

/**
 * the tour of the layout for one device. `c` is what the crawler gives: tab, ev, dev, device, map, states, isIn(state), go(id) (brings the page into the state by the ways of the map; true or a
 * reason), here() (the state the crawler believes the page is in), log, left() (ms left of the whole run), out (the folder shots/crawl).
 */
export async function layoutTour(c) {
  const { tab, ev, dev, device, map, states, isIn, go, log, left, out } = c;
  const L = map.layout ?? {};
  const { sizes, langs } = plan(map, device);
  for (const d of ["layout", "layout/fail"]) mkdirSync(join(out, d), { recursive: true });
  if (!sizes.length) return;
  // the look of the buttons and the set of icons: the map says how they are changed; while the game has no such setting, one look is checked and the report says so
  const views = L.views && L.setView ? L.views : [null];
  const icons = L.icons && L.setIcons ? L.icons : [null];
  viewsNote = L.views && L.setView ? `виды кнопок: ${L.views.map((v) => v.title ?? v.id).join(", ")}` : "вид кнопок: настройки нет в сборке (проверен один вид, как есть)";
  iconsNote = L.icons && L.setIcons ? `наборы значков: ${L.icons.map((v) => v.title ?? v.id).join(", ")}` : "набор значков: настройки нет в сборке (проверен один набор, как есть)";
  const shotWidths = L.shots ?? [480, 1600];
  const frame = () => tab.evaluate(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r("ok"))))`).catch(() => null);
  const resize = async (z) => {
    await tab.send("Emulation.setDeviceMetricsOverride", { width: z.w, height: z.h, deviceScaleFactor: 1, mobile: !!device.mobile, screenOrientation: z.w >= z.h ? { type: "landscapePrimary", angle: 90 } : { type: "portraitPrimary", angle: 0 } });
    await frame();
    await pause(L.settle ?? 150);
  };
  const setLang = async (lang) => {
    if (!L.setLang) return false;
    const said = () => ev(L.lang ?? "document.documentElement.lang");
    const ask = () => ev(`(() => { const a = [${JSON.stringify(lang)}]; return (${L.setLang}); })()`);
    if ((await said()) === lang) return true;
    // the chooser of the language may be folded away on a narrow window: it is asked again on a wide one (the size is put back by the loop of the sizes)
    if (!(await ask())) { await resize({ w: 1280, h: 800 }); await ask(); }
    for (const t0 = Date.now(); Date.now() - t0 < 1500; ) {
      if ((await said()) === lang) break;
      await pause(60);
    }
    await frame();
    return (await said()) === lang;
  };
  const setOne = async (expr, value) => { await ev(`(() => { const a = [${JSON.stringify(value)}]; return (${expr}); })()`); await frame(); await pause(120); };
  // the cut-outs of a phone held sideways, emulated when the browser can
  let safe = null;
  if (device.mobile && L.safe) {
    try {
      const r = await tab.send("Emulation.setSafeAreaInsetsOverride", { insets: {} });
      if (r.error) safeNote = `вырезы экрана браузер обходчика не подставляет (${String(r.error.message).slice(0, 80)}): блоки под вырезом не проверены`;
      else safe = L.safe;
    } catch (err) {
      safeNote = `вырезы экрана браузер обходчика не подставляет (${String(err?.message ?? err).slice(0, 80)}): блоки под вырезом не проверены`;
    }
  }
  const all = safe ? [...sizes, ...sizes.filter((z) => z.w > z.h).slice(0, 1).map((z) => ({ ...z, safe: true }))] : sizes;
  const list = states.filter((s) => s.present !== false && !s.transient && (!ONLY_STATES.length || ONLY_STATES.includes(s.id)));

  for (const s of list) {
    const skip = (L.skip ?? {})[s.id];
    if (skip) { notes.push(`${s.id} «${s.title}»: не проверяется (${skip})`); continue; }
    if (left() < 25000) { notes.push(`${s.id} «${s.title}», ${device.name}: не дошёл (время); остаток пройти отдельно: CRAWL_STATES=${s.id}`); continue; }
    const t0 = Date.now();
    const went = await go(s.id);
    if (went !== true || !(await isIn(s))) { notes.push(`${s.id} «${s.title}», ${device.name}: не дошёл (${went === true ? "состояние не наступило" : went})`); continue; }
    const tGo = Date.now() - t0;
    log(`${dev}: раскладка ${s.id}`);
    for (const view of views) {
      if (view) await setOne(L.setView, view.value ?? view.id);
      for (const icon of icons) {
        if (icon) await setOne(L.setIcons, icon.value ?? icon.id);
        const viewName = [view ? `кнопки ${view.title ?? view.id}` : "", icon ? `значки ${icon.title ?? icon.id}` : ""].filter(Boolean).join(", ") || "как есть";
        for (const lang of langs) {
          const langOk = await setLang(lang);
          if (!langOk) { const n = `язык ${lang}: на странице не сменился без перезагрузки, раскладка на нём не проверена`; if (!notes.includes(n)) notes.push(n); continue; }
          for (const z of all) {
            if (left() < 15000) break;
            await resize(z);
            if (z.safe) await tab.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: safe.top, left: safe.left, right: safe.right, bottom: safe.bottom } }).catch(() => null);
            const key = `${s.id}|${dev}|${sizeKey(z)}|${viewName}`;
            if (!lines.has(key)) lines.set(key, { state: s, dev, size: sizeKey(z), w: z.w, view: viewName, langs: new Set(), counts: {}, lost: false, seen: null });
            const line = lines.get(key);
            if (!(await isIn(s))) { line.lost = true; if (z.safe) await tab.send("Emulation.setSafeAreaInsetsOverride", { insets: {} }).catch(() => null); continue; }
            let res = null;
            try {
              res = await ev(`(${pageCheck.toString()})(${JSON.stringify({ ...L, safe: z.safe ? safe : null })})`);
            } catch (err) {
              notes.push(`${s.id}, ${sizeKey(z)}, ${lang}: проверка упала (${String(err?.message ?? err).slice(0, 120)})`);
            }
            if (z.safe) await tab.send("Emulation.setSafeAreaInsetsOverride", { insets: {} }).catch(() => null);
            if (!res) continue;
            line.langs.add(lang);
            line.seen = res.seen;
            if (res.seen.wheel > 0) wheelSeen = true;
            // the overview of the state for the lens: the narrow and the wide window, in the first language and look
            if (lang === langs[0] && view === views[0] && icon === icons[0] && !z.safe && (device.mobile || shotWidths.includes(z.w))) {
              const file = `layout/${s.id}-${device.mobile ? `phone-${z.w}x${z.h}` : z.w}.jpg`;
              const shot = await tab.send("Page.captureScreenshot", { format: "jpeg", quality: 70 });
              writeFileSync(join(out, file), Buffer.from(shot.result.data, "base64"));
              shotsMade.push(`shots/crawl/${file}`);
            }
            let fresh = false;
            const mine = [];
            for (const [g, items] of Object.entries(res.g)) {
              for (const it of items) {
                // what goes wrong only in a language that is not the first is told under G9 too: the longest word did not stay in its button
                const id = `${s.id}|${g}|${it.name}|${it.what}`;
                if (!found.has(id)) { found.set(id, { state: s, g, name: it.name, label: it.label, what: it.what, detail: it.detail, sizes: new Set(), langs: new Set(), devs: new Set(), views: new Set(), shot: "" }); fresh = true; }
                const f = found.get(id);
                f.sizes.add(sizeKey(z));
                f.langs.add(lang);
                f.devs.add(device.name);
                f.views.add(viewName);
                mine.push(f);
                line.counts[g] = line.counts[g] ?? new Set();
                line.counts[g].add(`${it.name}|${it.what}`);
              }
              if (res.more[g]) line.more = { ...(line.more ?? {}), [g]: res.more[g] };
            }
            // a picture a finding: the first time the finding is seen at this size, the screen is kept
            const bare = mine.filter((f) => !f.shot);
            if (bare.length || (fresh && mine.length)) {
              const file = `layout/fail/${s.id}-${dev}-${z.w}x${z.h}${z.safe ? "-notch" : ""}-${lang}${view ? `-${view.id}` : ""}${icon ? `-${icon.id}` : ""}.jpg`;
              const shot = await tab.send("Page.captureScreenshot", { format: "jpeg", quality: 60 });
              writeFileSync(join(out, file), Buffer.from(shot.result.data, "base64"));
              for (const f of bare) f.shot = `shots/crawl/${file}`;
            }
          }
        }
        await setLang(langs[0]);
      }
    }
    await resize({ w: device.width, h: device.height });
    timing.push(`${dev} | ${s.id} | дорога ${(tGo / 1000).toFixed(1)} с, проверка ${((Date.now() - t0 - tGo) / 1000).toFixed(1)} с`);
  }
  if (views[0]) await setOne(L.setView, views[0].value ?? views[0].id);
  if (icons[0]) await setOne(L.setIcons, icons[0].value ?? icons[0].id);
}

/** the report of the layout: a line a state × size × look, the findings in the form of 05-AUDIT.md, the totals by G1–G12. gives the lines to say on the console */
export function writeLayoutReport({ map, out, devices, setup, started, note = "", tag = "" }) {
  const part = ONLY_STATES.length || ONLY_LANGS.length ? "part" : "";
  const suffix = [LAYOUT === "1" ? "" : LAYOUT, part, tag].filter(Boolean).join("-");
  const file = join(out, `report-layout${suffix ? `-${suffix}` : ""}.txt`);
  const langsAll = (map.layout?.langs ?? ["ru"]).filter((l) => !ONLY_LANGS.length || ONLY_LANGS.includes(l));
  // G9: what is found only in a language other than the first is a word too long for its button
  const first = langsAll[0];
  const g9 = [...found.values()].filter((f) => ["G4", "G5", "G6", "G7"].includes(f.g) && !f.langs.has(first));
  const o = [];
  o.push("ОТЧЁТ ПРОВЕРКИ РАСКЛАДКИ (scripts/browser/castle-layout.mjs, режим обходчика CRAWL_LAYOUT; 30-GAME-SCREEN.md, разделы 9 и 11)");
  o.push(`Устройства и размеры окна: ${devices.map((d) => `${d.name}: ${plan(map, d).sizes.map(sizeKey).join(", ") || "в этом запуске нет"}`).join("; ")}.`);
  o.push(`Языки: ${langsAll.join(", ")}. ${viewsNote}. ${iconsNote}.${note ? ` ${note}` : ""}`);
  o.push("Каждая находка уровня «стоп». Числа в строках: сколько разных находок по пункту; «ок» значит ни одной; «—» значит не проверялось.");
  o.push("");
  o.push("== СОСТОЯНИЯ (строка на состояние × размер окна × вид) ==");
  for (const l of lines.values()) {
    const cell = (g) => {
      if (l.lost) return `${g} —`;
      if (g === "G5" && !(l.seen?.wheel > 0)) return "G5 —";
      if (g === "G9") { const n = g9.filter((f) => f.state.id === l.state.id && f.sizes.has(l.size)).length; return l.langs.size > 1 ? `G9 ${n || "ок"}` : "G9 —"; }
      const n = l.counts[g]?.size ?? 0;
      return `${g} ${n ? `${n}${l.more?.[g] ? "+" : ""}` : "ок"}`;
    };
    o.push(`${l.state.id} «${l.state.title}» | ${l.size} | вид: ${l.view} | языки: ${[...l.langs].join(" ") || "нет"} | ${l.lost ? "состояние пропало при этом размере окна, не проверено | " : ""}${GS.map(cell).join(" ")}${l.seen ? ` | на экране кнопок ${l.seen.buttons}, плашек ${l.seen.panels}, с признаком data-ui ${l.seen.marked}${l.seen.covered.length ? `; в документе под игровым слоем лежит: ${[...new Set(l.seen.covered)].slice(0, 4).join(", ")}` : ""}` : ""}`);
  }
  if (notes.length) { o.push(""); o.push("== НЕ ПРОВЕРЕНО =="); o.push(...[...new Set(notes)]); }
  o.push("");
  o.push("== НАХОДКИ (форма 05-AUDIT.md: [важность] где | что должно быть | что есть | как повторить | пункт) ==");
  const order = (f) => `${String(GS.indexOf(f.g)).padStart(2, "0")}|${f.state.id}|${f.name}`;
  const widths = (f) => [...f.sizes].join(", ");
  const tell = (f, g = f.g) => `[стоп] ${f.state.id} «${f.state.title}»${f.name ? `, ${f.name}${f.label ? ` «${f.label}»` : ""}` : ""} | ${SHOULD[g]} | ${f.what}${f.detail ? ` (${f.detail})` : ""} | ${typeof f.state.reach === "string" ? f.state.reach : "по карте состояний"}; окно ${widths(f)}; язык ${[...f.langs].join(", ")} | ${g}${f.shot ? `; снимок ${f.shot}` : ""}`;
  const sorted = [...found.values()].sort((a, b) => order(a).localeCompare(order(b)));
  // G3 is the same trouble on every button of a screen: a line a state and a kind, the elements named in it
  const g3 = new Map();
  for (const f of sorted) {
    if (f.g !== "G3" || !f.name) { o.push(tell(f)); continue; }
    const k = `${f.state.id}|${f.what}`;
    if (!g3.has(k)) { g3.set(k, { ...f, names: [], sizes: new Set(), langs: new Set() }); }
    const one = g3.get(k);
    one.names.push(f.name);
    for (const z of f.sizes) one.sizes.add(z);
    for (const l of f.langs) one.langs.add(l);
    one.shot ||= f.shot;
  }
  for (const one of g3.values()) o.push(tell({ ...one, name: "", label: "", what: `${one.what}: ${one.names.length} (${one.names.slice(0, 14).join(", ")}${one.names.length > 14 ? " и другие" : ""})`, detail: one.names.length === 1 ? one.detail : "" }));
  for (const f of g9) o.push(tell(f, "G9"));
  if (!sorted.length) o.push("находок нет");
  o.push("");
  o.push("== ИТОГ ПО ПУНКТАМ ==");
  const statesOf = (list) => [...new Set(list.map((f) => f.state.id))];
  const totals = {};
  for (const g of GS) {
    const list = g === "G9" ? g9 : sorted.filter((f) => f.g === g);
    totals[g] = list.length;
    const checked = g === "G5" ? wheelSeen : g === "G9" ? langsAll.length > 1 && lines.size > 0 : lines.size > 0;
    const title = g === "X" ? "раздел 11.4" : g;
    if (!checked) { o.push(`${title}: не проверено (${g === "G5" ? "колеса быстрого меню нет в сборке: на экране нет ни одного пункта с признаком" : g === "G9" ? "проверен один язык" : "ни одно состояние не пройдено"})`); continue; }
    // the most frequent: the same element and the same trouble in many states
    const freq = new Map();
    for (const f of list) { const k = `${f.name.replace(/#\d+/g, "")}: ${f.what}`; freq.set(k, (freq.get(k) ?? new Set()).add(f.state.id)); }
    const top = [...freq.entries()].sort((a, b) => b[1].size - a[1].size).slice(0, 4).map(([k, v]) => `${k} (состояний ${v.size})`);
    o.push(`${title}: находок ${list.length}${list.length ? `, состояний ${statesOf(list).length} из ${new Set([...lines.values()].map((l) => l.state.id)).size}; самые частые: ${top.join("; ")}` : ""}`);
  }
  o.push("G8: это G4–G7 на каждом размере окна; размеры, на которых найдено, стоят в каждой находке. По размерам: " + [...new Set([...lines.values()].map((l) => l.size))].map((z) => `${z}: ${sorted.filter((f) => ["G4", "G5", "G6", "G7"].includes(f.g) && f.sizes.has(z)).length}`).join("; "));
  o.push("G10, G11: проверка раскладки их не смотрит (это поведение: доступность действия с клавиатуры, мышью и касанием; подтверждение выхода из места).");
  if (safeNote) o.push(safeNote);
  const stable = o.join("\n");
  o.push("");
  o.push("== ЗАМЕРЫ (меняются от запуска к запуску) ==");
  o.push(`${setup.browser}. ${setup.server}.`);
  o.push(...timing);
  o.push(`Вся проверка: ${((Date.now() - started) / 1000).toFixed(0)} с`);
  o.push("");
  o.push("== СНИМКИ ДЛЯ ЛИНЗЫ «ОБОЛОЧКА» (узкое и широкое окно) ==");
  o.push(...[...new Set(shotsMade)].sort());
  let same = "прошлого отчёта нет";
  if (existsSync(file)) {
    const was = readFileSync(file, "utf8").split("\n\n== ЗАМЕРЫ")[0];
    const a = was.split("\n"), b = stable.split("\n");
    const differ = b.filter((l) => !a.includes(l));
    const gone = a.filter((l) => !b.includes(l));
    same = differ.length === 0 && gone.length === 0 ? "совпадает с прошлым запуском строка в строку" : `отличается от прошлого запуска: новых строк ${differ.length}, пропавших ${gone.length}\n${differ.slice(0, 8).map((l) => `+ ${l.slice(0, 260)}`).join("\n")}\n${gone.slice(0, 8).map((l) => `- ${l.slice(0, 260)}`).join("\n")}`;
  }
  o.push("");
  o.push(`== ПОВТОРЯЕМОСТЬ ==\nЧасть до замеров ${same}`);
  writeFileSync(file, o.join("\n") + "\n");
  return [`отчёт раскладки: ${file.slice(file.indexOf("shots/"))}`, `находок: ${GS.map((g) => `${g === "X" ? "11.4" : g} ${totals[g]}`).join(", ")}`, `повторяемость: ${same.split("\n")[0]}`];
}
