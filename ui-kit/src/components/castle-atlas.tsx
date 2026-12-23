import * as React from "react";
import { createPortal, flushSync } from "react-dom";
import "./castle-atlas.css";
import { Leaf, type LeafGeo, type V } from "./castle-atlas/book";
import { cellsPath, placed, type AtlasRoomId } from "./castle-atlas/core";
import { DAY_LOOK } from "./castle-atlas/day";
import { fogMade, fogPictures } from "./castle-atlas/fog";
import { NIGHT_LOOK } from "./castle-atlas/night";
import { BOOK, LIVE, SPREAD, pagesSize } from "./castle-atlas/prepare";
import { beaconRing, beaconStar, manHead, manPath, roughWidth } from "./castle-atlas/shared";
import type { AtlasBeacon, AtlasHot, AtlasKind, AtlasLook, AtlasPage, AtlasScene } from "./castle-atlas/types";
import { woodVersion } from "./castle-atlas/world";

export type { AtlasRoomId } from "./castle-atlas/core";
export type { AtlasBeacon, AtlasChest, AtlasKind, AtlasRect, AtlasRoom, AtlasScene, AtlasSite, AtlasTraining, AtlasVillage, AtlasWords, AtlasWorld, LegendKind } from "./castle-atlas/types";
export { LEGEND_KINDS } from "./castle-atlas/types";

/**
 * the atlas of the castle (the owner's word of 23.12.2026, .local/game-design.md, "Атлас: два вида" and "Атлас-книга"): the one map of the game, a thick book bound in leather. it opens
 * out of its shut cover on the whole map over both pages; its leaves are turned like the leaves of a real book: a corner or an edge is taken by the mouse or a finger and the page bends
 * after it (castle-atlas/book.ts), a swipe turns it on a phone, the arrow keys turn it, and the tabs of its sections sticking out of the edge of the leaves (the whole map, the village,
 * the castle) turn it quickly to their section. by day it is the cartographer's parchment in red-brown leather, by night the star atlas in deep blue; on a phone held sideways it shows
 * one page at a time.
 *
 * on a map only the beacons are pressed (a glowing green star): over it, or at the first touch of it, it pulses and "go there" stands beside it; a press of the beacon (on a phone the
 * second touch, or a press of the words) takes the hero there by `onGo` (a room) or `onPlace` (a place of the world). a press anywhere else on a map does nothing. the hero is a little
 * man of glowing gold on every page it is on. on the whole map what is not explored lies under a fog (castle-atlas/fog.ts).
 *
 * the art is drawn as markup and its labels are set in the page by one rule (castle-atlas/core.ts); over it lie what is pressed and the marks. every room says its name and its state to a
 * reader of the screen; what was opened just now is said once in `notice`.
 */

export type CastleAtlasProps = {
  scene: AtlasScene;
  night: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** a button that opens it, for a page where it is not opened by the game (a panel): its words */
  toggle?: string;
  /** what was opened just now, said once to a reader of the screen and shown for a while */
  notice: string;
  onGo?: (room: AtlasRoomId) => void;
  onPlace?: (place: string) => void;
  /** where the book was asked to be looked at first; it always opens on the whole map (kept for the pages that give it) */
  first?: "castle" | "village";
  /** the key that shuts it, shown at the foot; none where there are no keys */
  keyLabel?: string | null;
  /** the book makes a sound: it is opened, shut, a leaf is turned (the page gives them to the sounds of the game) */
  onSound?: (what: "open" | "close" | "turn") => void;
  /** the codes of the keys (KeyboardEvent.code) that shut the open book by its cover, as the cross does */
  closeKeys?: readonly string[];
};

function useWindow(): { w: number; h: number } {
  const [size, setSize] = React.useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  React.useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return size;
}

const press = (go: () => void) => (e: React.KeyboardEvent) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    go();
  }
};

const reduced = (): boolean => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** how a beacon (or the room it stands for) is worked: by the mouse it is armed while the pointer is over it and goes at a press; by a finger the first touch arms it, the second goes */
type Beacons = {
  armed: string | null;
  arm: (id: string | null) => void;
  /** the props of a thing that is pressed for a beacon */
  bind: (id: string, go: () => void) => React.SVGProps<SVGGElement>;
};

type SheetProps = {
  look: AtlasLook;
  page: AtlasPage;
  kind: AtlasKind;
  phone: boolean;
  W: number;
  H: number;
  scene: AtlasScene;
  label: string;
  onGo?: (room: AtlasRoomId) => void;
  onPlace?: (place: string) => void;
  hotLabel: (hot: AtlasHot["id"]) => string;
  beacons: Beacons;
};

/**
 * what was drawn and set already, kept for the next opening (the plan and the village do not change, only the states of the rooms do): a page by its look, its size on the screen and all it
 * draws, and the finished art of a page with its labels set. a few of each are kept.
 */
function memo<T>(store: Map<string, T>, key: string, make: () => T): T {
  const hit = store.get(key);
  if (hit !== undefined) return hit;
  const v = make();
  store.set(key, v);
  if (store.size > 12) store.delete(store.keys().next().value as string);
  return v;
}
const PAGES = new Map<string, AtlasPage>();
const FINISHED = new Map<string, string>();

/**
 * the hero over the art (the owner's word of 23.12.2026): a little man of pixels in glowing warm gold with a dark outline, a soft glow and a soft pulse round him, the same by day and by
 * night; no words on the map, "you are here" only for a reader of the screen
 */
const MAN_CELL = 2.6;
function Hero({ at, look, here }: { at: readonly [number, number]; look: AtlasLook; here: string }) {
  const M = look.marks;
  const [, hy] = manHead(MAN_CELL);
  const mid = hy / 2 + MAN_CELL;
  return (
    <g data-part="hero" data-mark="here" transform={`translate(${at[0]} ${at[1]})`} role="img" aria-label={here}>
      <circle data-part="hero-glow" cy={mid} r={22} fill={M.heroGlow} opacity={0.18} />
      <circle cy={mid} r={15} fill={M.heroGlow} opacity={0.3} />
      <g data-part="hero-pulse">
        <circle cy={mid} r={18} fill="none" stroke={M.hero} strokeWidth={2.6} />
      </g>
      <ellipse cy={0.5} rx={10} ry={3.2} fill={M.heroShade} opacity={0.45} />
      <path d={manPath(MAN_CELL, 1.4)} fill={M.heroRim} />
      <path d={manPath(MAN_CELL)} fill={M.hero} />
      <rect x={-MAN_CELL * 1.5} y={hy - MAN_CELL * 1.5} width={MAN_CELL * 1.2} height={MAN_CELL * 1.2} fill={M.heroLight} />
    </g>
  );
}

/** a beacon over the art: a glowing green star of four points in a diamond ring; its glow breathes slowly, and armed it pulses */
function Beacon({ b, look, armed, bind, said }: { b: AtlasBeacon; look: AtlasLook; armed: boolean; bind: React.SVGProps<SVGGElement>; said: string }) {
  const M = look.marks;
  const place = "place" in b.go ? b.id : undefined;
  return (
    <g data-beacon={b.id} data-hot={place} data-armed={armed ? "" : undefined} transform={`translate(${b.at[0]} ${b.at[1]})`} role="button" tabIndex={0} aria-label={said} {...bind}>
      <title>{said}</title>
      <circle data-part="beacon-glow" r={19} fill={M.beaconGlow} opacity={0.16} />
      <circle r={13.5} fill={M.beaconGlow} opacity={0.3} />
      <g data-part="beacon-art">
        <path d={beaconRing(1)} fill="none" stroke={M.beaconRim} strokeWidth={4} opacity={0.55} />
        <path d={beaconRing(1)} fill="none" stroke={M.beacon} strokeWidth={1.8} />
        <path d={beaconStar(1)} fill={M.beacon} stroke={M.beaconRim} strokeWidth={1.4} strokeLinejoin="round" />
        <circle r={2.6} fill={M.beaconCore} />
      </g>
      <circle data-part="beacon-hit" r={21} />
    </g>
  );
}

/** the words by an armed beacon, "go there": they are a button too, and stand over it (under it near the top), inside the page */
function Tip({ b, look, W, go, label }: { b: AtlasBeacon; look: AtlasLook; W: number; go: () => void; label: string }) {
  const M = look.marks;
  const text = `${label} ›`;
  const w = Math.round(roughWidth(text, 15) + 26),
    h = 30;
  const x = Math.max(6, Math.min(W - 6 - w, b.at[0] - w / 2));
  const y = b.at[1] - 26 - h < 6 ? b.at[1] + 24 : b.at[1] - 26 - h;
  return (
    <g data-part="tip" data-for={b.id} role="button" tabIndex={-1} aria-label={`${b.name}: ${label}`} onClick={go} onPointerDown={(e) => e.stopPropagation()}>
      <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={M.tip} stroke={M.beacon} strokeWidth={2} />
      <text x={x + w / 2} y={y + 20} textAnchor="middle" fontSize={15} fontWeight={700} fill={M.tipText}>
        {text}
      </text>
    </g>
  );
}

/** the fog over a page (the whole map): a still body with the explored parts cut out softly, and a band of puffs drifting through it; it is pictures, so a copy of the page has it too */
function Fog({ look, page, W, H }: { look: AtlasLook; page: AtlasPage; W: number; H: number }) {
  const fog = page.fog;
  // the fog made before (by the preparing, in an idle moment) is laid at once; one not made yet (a new size of the window) is made just after the frame that opens the book
  const live = !!fog && LIVE();
  const [, made] = React.useReducer((n: number) => n + 1, 0);
  const pics = live && fog ? fogMade(look.fog, fog, W, H) : null;
  React.useEffect(() => {
    if (!live || !fog || pics !== undefined) return;
    const t = window.setTimeout(() => {
      fogPictures(look.fog, fog, W, H);
      made();
    }, 60);
    return () => window.clearTimeout(t);
  }, [live, fog, pics, look.fog, W, H]);
  if (!fog || !pics) return null;
  const pc = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;
  return (
    <div data-part="fog" aria-hidden="true" style={{ left: pc(fog.box.x0, W), top: pc(fog.box.y0, H), width: pc(fog.box.x1 - fog.box.x0, W), height: pc(fog.box.y1 - fog.box.y0, H) }}>
      <div data-part="fog-body" style={{ backgroundImage: `url(${pics.body})` }} />
      <div data-part="fog-drift" style={{ maskImage: `url(${pics.body})`, WebkitMaskImage: `url(${pics.body})` }}>
        <div data-part="fog-band" style={{ backgroundImage: `url(${pics.drift})` }} />
      </div>
    </div>
  );
}

/** one page: its art (drawn, then its labels set by measuring), and over it what is pressed, the beacons and the hero */
function Sheet({ look, page, kind, phone, W, H, scene, label, onGo, onPlace, hotLabel, beacons }: SheetProps) {
  const svg = React.useRef<SVGSVGElement>(null);
  const art = React.useRef<SVGGElement>(null);
  const sign = page.inner + JSON.stringify(scene);
  React.useLayoutEffect(() => {
    const root = svg.current,
      g = art.current;
    if (!root || !g) return;
    let alive = true,
      frame = 0,
      timer = 0,
      again = false;
    // in a browser the art is shown at once and its labels are set in a task of their own after the first frame, so the opening is never held by them; where nothing is measured, at once
    const live = typeof root.getScreenCTM === "function" && typeof requestAnimationFrame === "function";
    const stop = () => {
      if (frame) cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
    const draw = () => {
      stop();
      // the labels are set in points of the screen: the same page at another size is set anew
      const m = live ? root.getScreenCTM() : null;
      const key = `${look === NIGHT_LOOK ? "night" : "day"}|${kind}|${phone}|${m ? m.a.toFixed(4) : "-"}|${sign}`;
      const done = FINISHED.get(key);
      if (done !== undefined) {
        g.innerHTML = done;
        return;
      }
      g.innerHTML = page.inner;
      const set = () => {
        if (!alive) return;
        look.finish(root, kind, page.map.k, phone, scene);
        // the labels are measured by their letters: a page set while the faces of the letters were still coming is set again when they are there, and only a page set with them is kept
        if (!document.fonts || document.fonts.status === "loaded") memo(FINISHED, key, () => g.innerHTML);
        else if (!again) {
          again = true;
          void document.fonts.ready.then(() => {
            if (alive) draw();
          });
        }
      };
      if (live) frame = requestAnimationFrame(() => (timer = window.setTimeout(set)));
      else set();
    };
    draw();
    return () => {
      alive = false;
      stop();
    };
    // the sign holds all the page draws (the page and the scene, as text): a new object with the same contents draws nothing again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sign, look, kind, phone]);
  // the hero and the beacons come in the frame after the first, as the labels do, so the opening is never held by their glow
  const [marks, setMarks] = React.useState(() => !LIVE());
  React.useEffect(() => {
    if (marks) return;
    const frame = requestAnimationFrame(() => setMarks(true));
    return () => cancelAnimationFrame(frame);
  }, [marks]);
  const m = page.map;
  const w = scene.words;
  const rooms = new Map(scene.rooms.map((r) => [r.id, r]));
  // a beacon is shown only where it takes the hero somewhere
  const shown = page.beacons.filter((b) => ("room" in b.go ? !!onGo && !!rooms.get(b.go.room)?.pressable : !!onPlace));
  const goOf = (b: AtlasBeacon) => () => ("room" in b.go ? onGo?.(b.go.room) : onPlace?.(b.go.place));
  const armed = shown.find((b) => b.id === beacons.armed) ?? null;
  return (
    <div data-part="sheet" data-page={kind}>
      <svg ref={svg} data-part="page" data-page={kind} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={label}>
        <g ref={art} data-part="art" />
        <g data-part="hot">
          {page.hot.map((hot, i) => {
            const said = hotLabel(hot.id);
            return (
              <rect key={hot.id + i} data-hot={hot.id} role="img" aria-label={said} x={hot.box.x0} y={hot.box.y0} width={hot.box.x1 - hot.box.x0} height={hot.box.y1 - hot.box.y0}>
                <title>{said}</title>
              </rect>
            );
          })}
        </g>
        {kind === "castle" ? (
          <g data-part="rooms" transform={`translate(${m.x} ${m.y}) scale(${m.k})`}>
            {scene.rooms.map((room) => {
              const can = room.pressable && !!onGo;
              const go = () => onGo?.(room.id);
              return (
                <g
                  key={room.id}
                  data-room={room.id}
                  data-state={room.open ? "open" : "locked"}
                  data-here={room.here ? "true" : undefined}
                  role={can ? "button" : "img"}
                  tabIndex={can ? 0 : undefined}
                  aria-label={room.spoken}
                  {...(can ? beacons.bind(`room-${room.id}`, go) : {})}
                >
                  <title>{room.spoken}</title>
                  <path d={cellsPath(placed(room.id))} />
                </g>
              );
            })}
          </g>
        ) : null}
      </svg>
      {kind === "world" ? <Fog look={look} page={page} W={W} H={H} /> : null}
      {/* the marks lie in a layer of their own over the art and the fog: their glow and pulse move all the time, and so only this small layer is drawn again, not the page */}
      <svg data-part="overlay" viewBox={`0 0 ${W} ${H}`} aria-hidden={marks ? undefined : true}>
        {marks ? (
          <g data-part="marks">
            {page.hero ? <Hero at={page.hero} look={look} here={w.here} /> : null}
            {shown.map((b) => (
              <Beacon key={b.id} b={b} look={look} armed={armed === b} bind={beacons.bind(b.id, goOf(b))} said={`${b.name}: ${w.go}`} />
            ))}
            {armed ? <Tip b={armed} look={look} W={W} go={goOf(armed)} label={w.go} /> : null}
          </g>
        ) : null}
      </svg>
    </div>
  );
}

/**
 * the sections of the book, in its order (the owner's word of 23.12.2026): the whole map, the village, the castle. on a wide screen the village and the castle are the two pages of one
 * spread; on a phone each is a page of its own
 */
type Section = "world" | "village" | "castle";
type Spread = "world" | "detail" | "village" | "castle";
const SECTIONS: Section[] = ["world", "village", "castle"];
const spreadsOf = (phone: boolean): Spread[] => (phone ? ["world", "village", "castle"] : ["world", "detail"]);
const spreadOf = (s: Section, phone: boolean): Spread => (phone ? s : s === "world" ? "world" : "detail");
/** how long the book takes: a leaf turned by itself, a leaf of a quick run to a tab, the cover opening and shutting, the soft change where less motion is asked for */
const TURN_MS = 660,
  QUICK_MS = 360,
  LID_MS = 820,
  FADE_MS = 240;
/** how near a corner of the pages a press takes the corner (a tap there turns the leaf), in pixels */
const CORNER = 84;

type Phase = "shut" | "opening" | "open" | "closing";

/** the cover of the book, shut: leather with a gilt frame, stitching, a star rose and the title pressed into it */
function Lid({ title }: { title: string }) {
  return (
    <div data-part="lid-front">
      <div data-part="lid-frame" />
      <svg data-part="lid-rose" viewBox="-50 -50 100 100" aria-hidden="true">
        <circle r="40" fill="none" strokeWidth="1.6" />
        <circle r="31" fill="none" strokeWidth="0.8" strokeDasharray="2 3" />
        <path d="M0 -46L7 -7L46 0L7 7L0 46L-7 7L-46 0L-7 -7Z" />
        <path d="M0 -26L4 -4L26 0L4 4L0 26L-4 4L-26 0L-4 -4Z" transform="rotate(45)" opacity="0.7" />
        <circle r="5" />
      </svg>
      <div data-part="lid-title">{title}</div>
    </div>
  );
}

export function CastleAtlas({ scene, night, open, onOpenChange, toggle, notice, onGo, onPlace, keyLabel, onSound, closeKeys }: CastleAtlasProps) {
  const id = React.useId();
  const size = useWindow();
  const { W: AW, H: AH, phone } = pagesSize(size.w, size.h);
  const [at, setAtNow] = React.useState<Spread>("world");
  const [armed, setArmed] = React.useState<string | null>(null);
  const touch = React.useRef(false);
  const look = night ? NIGHT_LOOK : DAY_LOOK;
  const w = scene.words;
  const all = spreadsOf(phone);
  // a spread of another kind of screen (the window was turned) is the whole map
  const shown: Spread = all.includes(at) ? at : "world";
  const index = all.indexOf(shown);
  // the spreads not shown are built beforehand, one in each free moment after the opening, so that a leaf turns to pages already drawn (only in a browser that lays pages out); a spread
  // once shown stays built, so the leaf has it to turn from
  const [ready, setReady] = React.useState<Spread[]>([]);
  const setAt = (to: Spread) => {
    setArmed(null);
    if (LIVE()) setReady((was) => (was.includes(shown) ? was : [...was, shown]));
    setAtNow(to);
  };
  // the cover: shut, opening, open, shutting. shut, the book is closed on the whole map: it opens there again, and builds its other spreads anew
  const animated = LIVE() && !reduced();
  // a book put on the page already open (the game puts it there when the map is asked for) opens its cover too
  const [phase, setPhase] = React.useState<Phase>(() => (open ? (animated ? "opening" : "open") : "shut"));
  const [wasOpen, setWasOpen] = React.useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setPhase(animated ? "opening" : "open");
    else {
      setArmed(null);
      if (animated && phase !== "shut") setPhase("closing");
      else {
        setPhase("shut");
        setAtNow("world");
        setReady([]);
      }
    }
  }
  const visible = phase !== "shut";
  React.useEffect(() => {
    if (!visible || !LIVE()) return;
    const next = all.find((s) => s !== shown && !ready.includes(s));
    if (!next) return;
    const idle = (go: () => void): (() => void) => {
      if (typeof window.requestIdleCallback === "function") {
        const h = window.requestIdleCallback(go, { timeout: 900 });
        return () => window.cancelIdleCallback(h);
      }
      const t = window.setTimeout(go, 250);
      return () => clearTimeout(t);
    };
    return idle(() => setReady((was) => (was.includes(next) ? was : [...was, next])));
  }, [visible, shown, ready, all]);
  // the spreads mounted, as text: a new array of the same spreads builds nothing again
  const mounted = all.filter((s) => s === shown || ready.includes(s)).join(",");
  const spreads = React.useMemo(() => {
    if (!visible) return [];
    const said = JSON.stringify(scene);
    const page = (kind: AtlasKind, W: number, H: number, make: () => AtlasPage) => ({ kind, W, H, page: memo(PAGES, `${night ? "night" : "day"}|${phone}|${kind}|${W}x${H}|w${woodVersion()}|${said}`, make) });
    return (mounted.split(",") as Spread[]).map((s) => {
      if (phone) {
        const kind = s as AtlasKind;
        const make = { world: () => look.phoneWorld(AW, AH, scene), castle: () => look.phoneCastle(AW, AH, scene), village: () => look.phoneVillage(AW, AH, scene) }[kind];
        return { spread: s, pages: [page(kind, AW, AH, make)] };
      }
      if (s === "world") return { spread: s, pages: [page("world", SPREAD.W * 2, SPREAD.H, () => look.worldPage(SPREAD.W * 2, SPREAD.H, scene))] };
      return { spread: s, pages: [page("village", SPREAD.W, SPREAD.H, () => look.villagePage(SPREAD.W, SPREAD.H, scene)), page("castle", SPREAD.W, SPREAD.H, () => look.castlePage(SPREAD.W, SPREAD.H, scene))] };
    });
  }, [visible, phone, AW, AH, mounted, look, scene, night]);

  const pagesRef = React.useRef<HTMLDivElement>(null);
  const bookRef = React.useRef<HTMLDivElement>(null);
  const lidRef = React.useRef<HTMLDivElement>(null);
  /** a leaf is moving (by the book or under a hand): nothing else turns till it lies down */
  const busy = React.useRef(false);
  const sound = React.useRef(onSound);
  // the page is told the book is shut once its cover has closed (by the cross or the veil); a page that takes it away at once (a key of the game) does so without the cover
  const told = React.useRef({ onOpenChange, open });
  React.useLayoutEffect(() => {
    sound.current = onSound;
    told.current = { onOpenChange, open };
  });
  const shut = () => {
    if (animated && phase === "open") setPhase("closing");
    else if (phase !== "closing") onOpenChange(false);
  };

  // the cover opens (its leather lifts at the spine and falls over to the left, carrying the left page on its back) and shuts the same way back; the closed book then goes
  React.useLayoutEffect(() => {
    if (phase !== "opening" && phase !== "closing") return;
    const lid = lidRef.current,
      book = bookRef.current,
      pages = pagesRef.current;
    if (!lid || !book || !pages || typeof lid.animate !== "function") {
      setPhase(phase === "opening" ? "open" : "shut");
      return;
    }
    const opening = phase === "opening";
    sound.current?.(opening ? "open" : "close");
    // on a wide screen the back of the cover carries the left page of the spread shown
    const back = lid.querySelector<HTMLElement>('[data-part="lid-back"]');
    if (back && !phone) {
      const src = pages.querySelector<HTMLElement>(`[data-spread="${shown}"]`);
      back.replaceChildren();
      if (src) {
        const copy = src.cloneNode(true) as HTMLElement;
        copy.removeAttribute("data-asleep");
        copy.removeAttribute("inert");
        copy.setAttribute("aria-hidden", "true");
        back.appendChild(copy);
      }
    }
    const shut = "rotateY(0deg)",
      over = phone ? "rotateY(-105deg)" : "rotateY(-180deg)";
    const frames = opening ? [{ transform: shut }, { transform: over }] : [{ transform: over }, { transform: shut }];
    const turn = lid.animate(frames, { duration: LID_MS, delay: opening ? 160 : 0, easing: "cubic-bezier(0.42, 0.02, 0.22, 1)", fill: "both" });
    const fade = phone ? lid.animate(opening ? [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1, offset: 0.4 }, { opacity: 1 }], { duration: LID_MS, delay: opening ? 160 : 0, fill: "both" }) : null;
    const whole = book.animate(opening ? [{ opacity: 0, transform: "scale(0.94)" }, { opacity: 1, transform: "scale(1)" }] : [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(0.94)" }], {
      duration: 220,
      delay: opening ? 0 : LID_MS,
      easing: "ease-out",
      fill: "both",
    });
    let stopped = false;
    const end = opening ? turn.finished : whole.finished;
    void end.then(
      () => {
        if (stopped) return;
        if (opening) setPhase("open");
        else {
          setPhase("shut");
          setAtNow("world");
          setReady([]);
          if (told.current.open) told.current.onOpenChange(false);
        }
      },
      () => undefined,
    );
    return () => {
      stopped = true;
      turn.cancel();
      fade?.cancel();
      whole.cancel();
      back?.replaceChildren();
    };
    // the phase starts it; the spread shown is read as it is then
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  /** the frame of a leaf on this screen: the page that turns, its spine, its side */
  const geoOf = (forward: boolean): LeafGeo | null => {
    const el = pagesRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (phone) return { w: r.width, h: r.height, X0: 0, s: 1 };
    return { w: r.width / 2, h: r.height, X0: r.width / 2, s: forward ? 1 : -1 };
  };

  /** the spread at an index, built now if it is not yet (a turn asked for before the free moment came) */
  const spreadEl = (s: Spread): HTMLElement | null => {
    const pages = pagesRef.current;
    if (!pages) return null;
    const find = () => pages.querySelector<HTMLElement>(`[data-spread="${s}"]`);
    if (!find()) flushSync(() => setReady((was) => (was.includes(s) ? was : [...was, s])));
    return find();
  };

  /** takes a leaf in hand: forward (to the next spread) or back, by its lower or upper corner. null where there is no leaf that way */
  const take = (from: Spread, forward: boolean, corner: "top" | "bottom"): { leaf: Leaf; to: Spread } | null => {
    const toAt = all.indexOf(from) + (forward ? 1 : -1);
    if (toAt < 0 || toAt >= all.length || !pagesRef.current) return null;
    const to = all[toAt];
    const geo = geoOf(forward);
    const fromEl = spreadEl(from),
      toEl = spreadEl(to);
    if (!geo || !fromEl || !toEl) return null;
    setArmed(null);
    const paper = () => {
      const p = document.createElement("div");
      p.setAttribute("data-part", "leaf-paper");
      return p;
    };
    const copy = () => {
      const c = toEl.cloneNode(true) as HTMLElement;
      c.removeAttribute("data-asleep");
      c.removeAttribute("inert");
      c.setAttribute("aria-hidden", "true");
      return c;
    };
    // a phone turning back: the page before comes back over this one
    const reverse = phone && !forward;
    const leaf = new Leaf({
      area: pagesRef.current,
      front: reverse ? toEl : fromEl,
      under: reverse ? fromEl : toEl,
      back: phone ? paper() : copy(),
      backKind: phone ? "paper" : "spread",
      geo,
      corner,
      reverse,
    });
    pagesRef.current.setAttribute("data-turning", "");
    sound.current?.("turn");
    return { leaf, to };
  };

  /** a leaf lies down: turned over, the book is open on the next spread; fallen back, as it was */
  const lay = (leaf: Leaf, to: Spread, done: boolean) => {
    if (done) flushSync(() => setAt(to));
    leaf.dispose();
    pagesRef.current?.removeAttribute("data-turning");
  };

  /** the book turns its leaves by itself to a spread: one by one, quickly when there are several; softly changed where less motion is asked for */
  const goTo = async (target: Spread) => {
    const want = all.indexOf(target);
    if (busy.current || want < 0 || want === index) return;
    if (!animated || phase !== "open") {
      setAt(target);
      if (LIVE() && reduced()) pagesRef.current?.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: FADE_MS, easing: "ease-out" });
      return;
    }
    busy.current = true;
    try {
      let i = index;
      const steps = Math.abs(want - index);
      while (i !== want) {
        const forward = want > i;
        const got = take(all[i], forward, "bottom");
        if (!got) break;
        // a run of leaves goes quickly, and only the last sways as it lies down
        await got.leaf.turn(steps > 1 ? QUICK_MS : TURN_MS, i + (forward ? 1 : -1) === want);
        lay(got.leaf, got.to, true);
        i += forward ? 1 : -1;
      }
    } finally {
      busy.current = false;
    }
  };
  const step = (by: 1 | -1) => {
    const to = all[index + by];
    if (to) void goTo(to);
  };

  // the arrows and the page keys turn a leaf, Home goes back to the whole map: heard on the whole window while the book is open, so they work wherever the focus is (a page turned
  // away takes the focus of what was on it with it)
  const keys = React.useRef<(e: KeyboardEvent) => void>(() => undefined);
  React.useLayoutEffect(() => {
    keys.current = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowLeft" || e.key === "PageUp") step(-1);
      else if (e.key === "ArrowRight" || e.key === "PageDown") step(1);
      else if (e.key === "Home") void goTo("world");
      else return;
      e.preventDefault();
    };
  });
  React.useEffect(() => {
    if (!visible) return;
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [visible]);
  // the page's keys of the map shut the book the one way the cross does, by its cover: taken before the page hears them (the page is told once the cover is down)
  const closing = React.useRef<(e: KeyboardEvent) => void>(() => undefined);
  React.useLayoutEffect(() => {
    closing.current = (e) => {
      if (!closeKeys?.includes(e.code) || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) shut();
    };
  });
  React.useEffect(() => {
    if (!visible || !closeKeys?.length) return;
    const on = (e: KeyboardEvent) => closing.current(e);
    window.addEventListener("keydown", on, { capture: true });
    return () => window.removeEventListener("keydown", on, { capture: true });
  }, [visible, closeKeys]);

  // the hand on a leaf: a press near a corner takes the corner at once (a tap there turns the leaf); a press elsewhere takes the leaf once it moves sideways (a swipe)
  type Hand = { id: number; x0: number; y0: number; zone: "next" | "prev" | null; corner: "top" | "bottom"; leaf: Leaf | null; to: Spread | null; start: V; k: number; s: 1 | -1; trail: [number, number][] };
  const hand = React.useRef<Hand | null>(null);
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (busy.current || phase !== "open" || (e.pointerType === "mouse" && e.button !== 0)) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left,
      y = e.clientY - r.top;
    const nearY = y < CORNER || y > r.height - CORNER;
    const zone = nearY && x > r.width - CORNER && index < all.length - 1 ? "next" : nearY && x < CORNER && index > 0 ? "prev" : null;
    hand.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, zone, corner: y > r.height / 2 ? "bottom" : "top", leaf: null, to: null, start: { x: 0, y: 0 }, k: 1, s: 1, trail: [] };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const h = hand.current;
    if (!h || h.id !== e.pointerId) return;
    const dx = e.clientX - h.x0,
      dy = e.clientY - h.y0;
    if (!h.leaf) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy) * 0.8) {
        if (Math.abs(dy) > 30) hand.current = null;
        return;
      }
      if (!animated) return;
      const forward = h.zone ? h.zone === "next" : dx < 0;
      busy.current = true;
      const got = take(shown, forward, h.corner);
      if (!got) {
        busy.current = false;
        hand.current = null;
        return;
      }
      h.leaf = got.leaf;
      h.to = got.to;
      h.start = { ...got.leaf.P };
      h.s = phone ? 1 : forward ? 1 : -1;
      // a corner follows the finger; a swipe in the middle of the page turns the leaf faster than the finger goes
      h.k = h.zone ? 1 : phone ? 2.1 : 1.6;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* the pointer is gone already */
      }
    }
    const fx = h.start.x + h.s * dx * h.k;
    h.leaf.set({ x: fx, y: h.start.y + dy * 0.4 });
    h.trail.push([e.timeStamp, fx]);
    if (h.trail.length > 8) h.trail.shift();
  };
  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const h = hand.current;
    if (!h || h.id !== e.pointerId) return;
    hand.current = null;
    const dx = e.clientX - h.x0;
    if (!h.leaf) {
      // a tap on a corner turns the leaf; where less motion is asked for, a swipe changes the page softly
      if (h.zone && Math.abs(dx) < 8 && e.type === "pointerup") step(h.zone === "next" ? 1 : -1);
      else if (!animated && Math.abs(dx) > 50 && e.type === "pointerup") step(dx < 0 ? 1 : -1);
      return;
    }
    const leaf = h.leaf,
      to = h.to as Spread;
    const last = h.trail[h.trail.length - 1],
      first = h.trail.find((t) => last[0] - t[0] < 90) ?? h.trail[0];
    // how fast the corner went at the end: none if the hand stood still a moment before letting go
    const vx = last && first && last[0] > first[0] && e.timeStamp - last[0] < 90 ? (last[1] - first[1]) / (last[0] - first[0]) : 0;
    const { done, settled } = leaf.release(e.type === "pointerup" ? vx : 0);
    void settled.then(() => {
      lay(leaf, to, done);
      busy.current = false;
    });
  };

  const hotLabel = (): string => w.worldTab;
  const beacons: Beacons = {
    armed,
    arm: setArmed,
    bind: (key, go) => ({
      onPointerDown: (e) => {
        touch.current = e.pointerType !== "mouse";
      },
      onPointerEnter: (e) => {
        if (e.pointerType === "mouse") setArmed(key);
      },
      onFocus: () => setArmed(key),
      onClick: (e) => {
        e.stopPropagation();
        // by a finger: the first touch shows where it goes, the second goes
        if (touch.current && armed !== key) {
          touch.current = false;
          setArmed(key);
          return;
        }
        touch.current = false;
        go();
      },
      onKeyDown: press(go),
    }),
  };

  const B = look.book;
  const G = phone ? BOOK.phone : BOOK.wide;
  // the edges of the leaves: thicker on the side where more leaves lie
  const left = all.length > 1 ? index / (all.length - 1) : 0;
  const tabName: Record<Section, string> = { world: w.worldTab, village: w.villageTab, castle: w.castleTab };
  const bookStyle = {
    "--book-w": `${AW}px`,
    "--book-h": `${AH}px`,
    "--book-pad": `${G.pad}px`,
    "--book-edge": `${G.edge}px`,
    "--book-tab": `${G.tab}px`,
    "--edge-left": `${(2 + left * (G.edge - 2)).toFixed(1)}px`,
    "--edge-right": `${(2 + (1 - left) * (G.edge - 2)).toFixed(1)}px`,
    "--leather": B.leather,
    "--leather-light": B.leatherLight,
    "--leather-dark": B.leatherDark,
    "--gilt": B.gilt,
    "--stitch": B.stitch,
    "--edge": B.edge,
    "--edge-line": B.edgeLine,
    "--back": B.back,
    "--gutter": B.gutter,
    "--tab-text": B.tabText,
    "--shadow": B.shadow,
  } as React.CSSProperties;

  return (
    <div data-slot="castle-atlas" data-open={open ? "true" : "false"} data-look={night ? "night" : "day"}>
      {toggle ? (
        <button type="button" data-part="toggle" aria-expanded={open} aria-controls={id} onClick={() => onOpenChange(!open)}>
          {toggle}
        </button>
      ) : null}
      <div role="status" aria-live="polite" data-part="notice" hidden={!notice}>
        {notice}
      </div>
      {visible
        ? // the open book lies over the whole window: it is put at the end of the page, so that no panel it is opened from (one that is moved or clipped) holds it inside
          createPortal(
            <div data-slot="castle-atlas" data-part="layer" data-look={night ? "night" : "day"} data-phase={phase}>
              <div
                id={id}
                data-part="atlas"
                data-phone={phone ? "" : undefined}
                role="dialog"
                aria-label={w.title}
              >
                <div data-part="veil" onClick={shut} />
                <div ref={bookRef} data-part="book" data-spread-at={shown} style={bookStyle}>
                  <div data-part="cover" />
                  <div data-part="edges" data-side="left" />
                  <div data-part="edges" data-side="right" />
                  <nav data-part="tabs" aria-label={w.title}>
                    {SECTIONS.map((s, i) => {
                      const sp = spreadOf(s, phone);
                      const si = all.indexOf(sp);
                      const here = sp === shown;
                      return (
                        <button
                          key={s}
                          type="button"
                          data-tab={s}
                          data-side={si <= index ? "left" : "right"}
                          data-here={here ? "" : undefined}
                          aria-current={here ? "page" : undefined}
                          style={{ "--tab": B.tabs[s], "--tab-at": i } as React.CSSProperties}
                          onClick={() => void goTo(sp)}
                        >
                          <span>{tabName[s]}</span>
                        </button>
                      );
                    })}
                  </nav>
                  <div
                    ref={pagesRef}
                    data-part="pages"
                    onClick={() => setArmed(null)}
                    onPointerDown={onPointerDown}
                    onPointerMove={onPointerMove}
                    onPointerUp={onPointerUp}
                    onPointerCancel={onPointerUp}
                  >
                    {spreads.map((sp) => (
                      <div key={sp.spread} data-part="spread" data-spread={sp.spread} data-asleep={sp.spread === shown ? undefined : ""} inert={sp.spread !== shown}>
                        {sp.pages.map((p) => (
                          <Sheet
                            key={p.kind}
                            look={look}
                            page={p.page}
                            kind={p.kind}
                            phone={phone}
                            W={p.W}
                            H={p.H}
                            scene={scene}
                            label={p.kind === "world" ? w.worldTab : p.kind === "castle" ? w.title : w.villageTab}
                            onGo={onGo}
                            onPlace={onPlace}
                            hotLabel={hotLabel}
                            beacons={beacons}
                          />
                        ))}
                      </div>
                    ))}
                    <div data-part="grain" aria-hidden="true" />
                    {phone ? null : <div data-part="gutter" aria-hidden="true" />}
                    {index > 0 ? <div data-part="grip" data-side="prev" aria-hidden="true" /> : null}
                    {index < all.length - 1 ? <div data-part="grip" data-side="next" aria-hidden="true" /> : null}
                  </div>
                  {phase === "opening" || phase === "closing" ? (
                    <div ref={lidRef} data-part="lid" aria-hidden="true">
                      <Lid title={w.title} />
                      <div data-part="lid-back" />
                    </div>
                  ) : null}
                </div>
                <button type="button" data-part="close" aria-label={w.close} autoFocus onClick={shut}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
                {keyLabel && !phone ? (
                  <p data-part="hint">
                    <kbd>{keyLabel}</kbd> {w.hint}
                  </p>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
