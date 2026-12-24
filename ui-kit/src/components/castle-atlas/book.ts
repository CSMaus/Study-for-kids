/**
 * a leaf of the atlas turning like the leaf of a real book (the owner's word of 23.12.2026, .local/game-design.md "Атлас-книга"): a corner of the page is taken (by the pointer, a finger,
 * or the book itself when a key, a tab or a corner is pressed) and the page folds over along the line halfway between where the corner was and where it is now; the part beyond the fold is
 * the back of the leaf, laid over the page, and under the lifted part the next page shows. on the fold a light and a shade make the bend, and the lifted leaf casts a shadow on the page
 * under it. let go past the middle the leaf turns over, else it falls back; either way it settles with a small sway.
 *
 * this is the folding of turn.js and StPageFlip (a flat fold with light and shade), written here over our own pages: the spread whose page turns is clipped at the fold, the spread under
 * it is shown, and the back of the leaf is a copy of the next spread (or plain paper on a phone) moved and clipped into place. all of it is clip-path and transform, written once a frame.
 *
 * so the leaf is paper and not a card (the owner's word of 24.12.2026): at the fold the paper is rolled, a band of light and shade like a cylinder seen from the side, where what is
 * printed on the leaf is lost in the roll; the lifted leaf throws a soft shadow that moves with it on what is under it; and while a hand holds it the leaf breathes a little in the air.
 *
 * the leaf works in its own frame: the turning page is [0, w] x [0, h], the spine at x = 0, its outer edge at x = w; `s` turns the frame to the screen (1: the right page turning to the
 * left, -1: the left page turning to the right) and `X0` is where the spine is on the screen. a phone has one page, its spine at its left edge.
 */

export type V = { x: number; y: number };

export type LeafGeo = { w: number; h: number; X0: number; s: 1 | -1 };

export type LeafSetup = {
  /** the pages of the book: the parts of the leaf are put in it */
  area: HTMLElement;
  /** the spread whose page turns (clipped at the fold) */
  front: HTMLElement;
  /** the spread under the leaf */
  under: HTMLElement;
  /** what the back of the leaf shows: a copy of a spread, put where it lies in the book (wide), or a sheet of paper as large as the page (phone) */
  back: HTMLElement;
  /** how the back is laid: as the facing page of the next spread (wide), or as plain paper (phone) */
  backKind: "spread" | "paper";
  geo: LeafGeo;
  /** the corner taken: the lower or the upper */
  corner: "top" | "bottom";
  /** the leaf comes back over the page (a phone turning back): it starts turned over and is done when it lies flat */
  reverse: boolean;
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = {
  inOut: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t: number) => 1 - Math.pow(1 - t, 3),
};

/** the part of a polygon on one side of a line: `side(q)` above zero is kept */
function cut(poly: V[], side: (q: V) => number): V[] {
  const out: V[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const sa = side(a),
      sb = side(b);
    if (sa >= 0) out.push(a);
    if (sa >= 0 !== sb >= 0) {
      const t = sa / (sa - sb);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

const poly = (pts: V[]) => (pts.length < 3 ? "polygon(0 0, 0 0, 0 0)" : `polygon(${pts.map((p) => `${p.x.toFixed(2)}px ${p.y.toFixed(2)}px`).join(", ")})`);

/** the shade on the page under the lifted leaf, and the light and shade on the bend of the leaf: a band that starts at the fold, in its own clip */
function band(layer: HTMLElement, part: string): { box: HTMLElement; band: HTMLElement } {
  const box = document.createElement("div");
  box.setAttribute("data-part", "leaf-clip");
  const b = document.createElement("div");
  b.setAttribute("data-part", part);
  box.appendChild(b);
  layer.appendChild(box);
  return { box, band: b };
}

export class Leaf {
  readonly C: V;
  P: V;
  private readonly o: LeafSetup;
  private readonly layer: HTMLElement;
  private readonly flap: HTMLElement;
  private readonly reveal: { box: HTMLElement; band: HTMLElement };
  private readonly bend: { box: HTMLElement; band: HTMLElement };
  private readonly cast: { box: HTMLElement; band: HTMLElement };
  private readonly drop: HTMLElement;
  private frame = 0;
  private gone = false;
  /** the leaf in the air under a hand: its little breathing, from when it was taken */
  private airFrame = 0;
  private airAt = 0;
  private wob: V = { x: 0, y: 0 };

  constructor(o: LeafSetup) {
    this.o = o;
    const { w, h } = o.geo;
    this.C = { x: w, y: o.corner === "bottom" ? h : 0 };
    this.P = o.reverse ? this.full() : { ...this.C };
    o.front.setAttribute("data-turn", "front");
    o.under.setAttribute("data-turn", "under");
    this.layer = document.createElement("div");
    this.layer.setAttribute("data-part", "turning");
    this.layer.setAttribute("aria-hidden", "true");
    this.cast = band(this.layer, "leaf-cast");
    this.reveal = band(this.layer, "leaf-shade");
    // the soft shadow of the lifted leaf: its shape, blurred, a little off it toward the corner
    const drop = document.createElement("div");
    drop.setAttribute("data-part", "leaf-drop");
    this.drop = document.createElement("div");
    drop.appendChild(this.drop);
    this.layer.appendChild(drop);
    this.flap = document.createElement("div");
    this.flap.setAttribute("data-part", "leaf-back");
    this.flap.setAttribute("data-kind", o.backKind);
    this.flap.appendChild(o.back);
    this.layer.appendChild(this.flap);
    this.bend = band(this.layer, "leaf-bend");
    o.area.appendChild(this.layer);
    this.draw();
  }

  /** the corner lying flat where it is at rest, and turned over onto the facing page */
  rest(): V {
    return { ...this.C };
  }
  full(): V {
    return { x: -this.o.geo.w, y: this.o.corner === "bottom" ? this.o.geo.h : 0 };
  }
  /** how far the leaf is turned: 0 flat, 1 over */
  progress(): number {
    return clamp((this.o.geo.w - this.P.x) / (2 * this.o.geo.w), 0, 1);
  }

  /** the corner kept where a real leaf can be: no farther from the spine's foot than the page is wide, nor from its head than the page's diagonal */
  private keep(P: V): V {
    const { w, h } = this.o.geo;
    const foot = { x: 0, y: this.C.y },
      head = { x: 0, y: h - this.C.y };
    let q = { ...P };
    for (let i = 0; i < 2; i++) {
      for (const [at, r] of [
        [foot, w],
        [head, Math.hypot(w, h)],
      ] as [V, number][]) {
        const d = Math.hypot(q.x - at.x, q.y - at.y);
        if (d > r) q = { x: at.x + ((q.x - at.x) * r) / d, y: at.y + ((q.y - at.y) * r) / d };
      }
    }
    return q;
  }

  /** puts the corner at a point of the frame and draws the leaf there */
  set(P: V): void {
    this.P = this.keep(P);
    // in the air the breathing draws it, once a frame
    if (!this.airFrame) this.draw();
  }

  /** the frame to the screen (the pages), and what the back shows to the frame */
  private toScreen = (q: V): V => ({ x: this.o.geo.X0 + this.o.geo.s * q.x, y: q.y });
  private backToFrame = (q: V): V => (this.o.backKind === "spread" ? { x: this.o.geo.s * (this.o.geo.X0 - q.x), y: q.y } : { x: q.x, y: q.y });
  private frameToBack = (q: V): V => (this.o.backKind === "spread" ? { x: this.o.geo.X0 - this.o.geo.s * q.x, y: q.y } : { x: q.x, y: q.y });

  private draw(): void {
    const { w, h, s } = this.o.geo;
    const C = this.C,
      P = this.wob.x || this.wob.y ? this.keep({ x: this.P.x + this.wob.x, y: this.P.y + this.wob.y }) : this.P;
    const dx = P.x - C.x,
      dy = P.y - C.y,
      d = Math.hypot(dx, dy);
    const hide = (on: boolean) => {
      for (const el of [this.flap, this.reveal.box, this.bend.box, this.cast.box, this.drop]) el.style.visibility = on ? "hidden" : "";
    };
    if (d < 0.5) {
      this.o.front.style.clipPath = "";
      hide(true);
      return;
    }
    hide(false);
    const n = { x: dx / d, y: dy / d },
      F = { x: (C.x + P.x) / 2, y: (C.y + P.y) / 2 };
    // above zero: on the spine's side of the fold
    const side = (q: V) => (q.x - F.x) * n.x + (q.y - F.y) * n.y;
    const page: V[] = [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ];
    // the turning spread keeps its other page whole (a phone has none) and of this page what is on the spine's side
    const spread: V[] = this.o.backKind === "spread" ? [{ x: -w, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: -w, y: h }] : page;
    const front = cut(spread, side);
    const lifted = cut(page, (q) => -side(q));
    const mirror = (q: V): V => {
      const k = 2 * side(q);
      return { x: q.x - k * n.x, y: q.y - k * n.y };
    };
    this.o.front.style.clipPath = poly(front.map(this.toScreen));
    // the back of the leaf: where each of its points lies once folded over, as a transform of the back's own box
    const at = (q: V) => this.toScreen(mirror(this.backToFrame(q)));
    const o0 = at({ x: 0, y: 0 }),
      ox = at({ x: 1, y: 0 }),
      oy = at({ x: 0, y: 1 });
    this.flap.style.transform = `matrix(${(ox.x - o0.x).toFixed(5)}, ${(ox.y - o0.y).toFixed(5)}, ${(oy.x - o0.x).toFixed(5)}, ${(oy.y - o0.y).toFixed(5)}, ${o0.x.toFixed(2)}, ${o0.y.toFixed(2)})`;
    this.flap.style.clipPath = poly(lifted.map(this.frameToBack));
    // light and shade: strongest halfway over, gone flat
    const p = this.progress();
    const a = Math.pow(Math.sin(Math.PI * clamp(p * 1.04, 0, 1)), 0.55);
    const Fs = this.toScreen(F);
    const big = Math.hypot(w * 2, h) * 1.5;
    const put = (b: { box: HTMLElement; band: HTMLElement }, clip: V[], dir: V, len: number, alpha: number) => {
      b.box.style.clipPath = poly(clip);
      const st = b.band.style;
      st.left = `${Fs.x.toFixed(2)}px`;
      st.top = `${(Fs.y - big).toFixed(2)}px`;
      st.height = `${(2 * big).toFixed(0)}px`;
      st.width = `${Math.max(1, len).toFixed(1)}px`;
      st.transform = `rotate(${Math.atan2(dir.y, dir.x).toFixed(5)}rad)`;
      st.opacity = alpha.toFixed(3);
    };
    // toward the spine (over the leaf) and toward the corner (over the page under it), on the screen
    const toSpine = { x: s * n.x, y: n.y },
      toCorner = { x: -s * n.x, y: -n.y };
    const reach = d / 2;
    const flapOnScreen = lifted.map(mirror).map(this.toScreen);
    put(this.reveal, lifted.map(this.toScreen), toCorner, Math.min(reach * 0.9, w * 0.45) + 18, a);
    // the roll of the paper at the fold: as wide as the leaf is high off the page, but never more than a hand's breadth
    put(this.bend, flapOnScreen, toSpine, Math.min(Math.max(reach * 0.9, 34), w * 0.42), 0.45 + 0.55 * a);
    // the shadow of the lifted leaf on what is under it: farther from it the higher the leaf is
    const off = 6 + 16 * a;
    this.drop.style.clipPath = poly(flapOnScreen);
    this.drop.style.transform = `translate(${(toCorner.x * off).toFixed(1)}px, ${(toCorner.y * off + 4 * a).toFixed(1)}px)`;
    this.drop.style.opacity = (0.55 * a).toFixed(3);
    // the lifted leaf darkens the facing page it is about to lie on, most by the spine, more as it comes over it (a phone has no facing page)
    if (this.o.backKind === "spread") {
      const cs = this.cast.band.style;
      cs.left = `${(s === 1 ? this.o.geo.X0 - w : this.o.geo.X0).toFixed(2)}px`;
      cs.width = `${w.toFixed(2)}px`;
      cs.background = `linear-gradient(${s === 1 ? "to left" : "to right"}, rgba(0,0,0,0.34), rgba(0,0,0,0.1) 40%, rgba(0,0,0,0) 85%)`;
      cs.opacity = (p > 0.5 ? a : a * p * 2).toFixed(3);
    } else this.cast.box.style.visibility = "hidden";
  }

  private stop(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** the leaf held up by a hand breathes in the air: its corner drifts a few points and back, slowly, with a faint flutter; stopped when it is let go */
  air(on: boolean): void {
    if (this.airFrame) cancelAnimationFrame(this.airFrame);
    this.airFrame = 0;
    if (!on || this.gone) {
      this.wob = { x: 0, y: 0 };
      return;
    }
    this.airAt = performance.now();
    const { h } = this.o.geo;
    const tick = (now: number) => {
      if (this.gone) return;
      const t = (now - this.airAt) / 1000,
        // it comes in softly, so taking the leaf does not jump
        k = Math.min(1, t / 0.5);
      this.wob = { x: k * h * 0.006 * Math.sin(t * 2.3), y: k * h * (0.011 * Math.sin(t * 3.1 + 1) + 0.003 * Math.sin(t * 11.7)) };
      this.draw();
      this.airFrame = requestAnimationFrame(tick);
    };
    this.airFrame = requestAnimationFrame(tick);
  }

  /** moves the corner along a path over a time, then lets it sway once where it stops */
  private run(path: (t: number) => V, ms: number, sway: number): Promise<void> {
    this.stop();
    return new Promise((done) => {
      const t0 = performance.now();
      const end = path(1);
      const settle = 320;
      const tick = (now: number) => {
        if (this.gone) return done();
        const t = (now - t0) / ms;
        if (t < 1) this.set(path(t));
        else {
          const u = (now - t0 - ms) / settle;
          if (u >= 1 || !sway) {
            this.set(end);
            this.frame = 0;
            return done();
          }
          // the sway: the corner lifts a little off where it stopped, and lies down again
          const lift = Math.sin(u * Math.PI) * Math.exp(-2.6 * u) * sway;
          const inward = end.x < 0 ? 1 : -1;
          this.set({ x: end.x + inward * lift, y: end.y + (this.o.corner === "bottom" ? -1 : 1) * lift * 0.45 });
        }
        this.frame = requestAnimationFrame(tick);
      };
      this.frame = requestAnimationFrame(tick);
    });
  }

  /** the whole turn, as the book does it by itself: the corner lifts in an arc and goes over (or, reversed, comes back) */
  turn(ms: number, sway = true): Promise<void> {
    const { w, h } = this.o.geo;
    const y0 = this.C.y,
      lift = h * 0.16 * (this.o.corner === "bottom" ? -1 : 1);
    const along = (e: number): V => ({ x: w - 2 * w * e, y: y0 + lift * Math.sin(Math.PI * e) });
    const path = this.o.reverse ? (t: number) => along(1 - ease.inOut(t)) : (t: number) => along(ease.inOut(t));
    return this.run(path, ms, sway ? w * 0.05 : 0);
  }

  /** let go: whether the leaf goes on over (or back flat), by how far it is turned and how fast it was moving; then it goes there */
  release(vx: number): { done: boolean; settled: Promise<void> } {
    // vx: how fast the corner moved at the end, in points of the frame a millisecond (toward the spine below zero)
    this.air(false);
    const rev = this.o.reverse;
    const toward = rev ? vx > 0.35 : vx < -0.35,
      away = rev ? vx < -0.35 : vx > 0.35;
    const gone = rev ? 1 - this.progress() : this.progress();
    const done = toward || (gone > 0.5 && !away);
    const goFull = rev ? !done : done;
    const from = { ...this.P },
      to = goFull ? this.full() : this.rest();
    const ms = 170 + 430 * Math.min(1, Math.abs(to.x - from.x) / (2 * this.o.geo.w));
    const lift = this.o.geo.h * 0.06 * (this.o.corner === "bottom" ? -1 : 1);
    const settled = this.run(
      (t) => {
        const e = ease.out(t);
        return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e + lift * Math.sin(Math.PI * e) * 0.5 };
      },
      ms,
      this.o.geo.w * 0.04,
    );
    return { done, settled };
  }

  /** the leaf is taken away: the pages are as they were (the caller shows the spread it now opens on) */
  dispose(): void {
    this.gone = true;
    this.stop();
    this.air(false);
    this.layer.remove();
    this.o.front.style.clipPath = "";
    this.o.front.removeAttribute("data-turn");
    this.o.under.removeAttribute("data-turn");
  }
}
