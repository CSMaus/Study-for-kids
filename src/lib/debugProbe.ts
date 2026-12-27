import { gameBus } from "@/game/bus";
import { gameSaves } from "@/lib/castleGame";
import { soundStates } from "@/lib/castleSound";
import { STORE_KEY } from "@/lib/store";

/**
 * what the page of diagnostics shows (`?debug=1`, src/lib/debugAsked.ts; the plate is ui-kit's DebugPlate): the facts of the device that decide how the game behaves on it, what failed,
 * and the last presses of a finger: what was under it, which events the browser sent for it, and whether the game changed after it. it is read on the owner's own phone, where a thing
 * may go wrong that no emulation on a computer shows. it listens and reads; it changes nothing of the game. its words are English: a page of service, not of the game.
 */

/** how many presses are kept */
const PRESSES = 8;
/** how long after the last event of a press the game is looked at again, in milliseconds: a change that the press made has come by then */
const SETTLE = 450;
const ERRORS = 20;

type Press = {
  /** seconds since the page was opened */
  at: number;
  /** what the browser says was pressed, and what the page has under that point when it is another thing */
  target: string;
  under: string;
  /** the events the browser sent, in order */
  events: string[];
  /** the mark of the control before and after (pressed, checked, open) */
  mark: [string, string];
  /** what the game said on its bus after the press, and whether what is kept changed */
  said: string;
  stored: boolean;
  look: boolean;
  settled: boolean;
};

const presses: Press[] = [];
const errors: string[] = [];
const listeners = new Set<() => void>();
let started = false;

const tell = (): void => {
  for (const listener of [...listeners]) listener();
};

/** an element as one short word: its tag, its slot and part, what it sets or opens, its name */
function nameOf(node: EventTarget | null): string {
  if (!(node instanceof Element)) return "none";
  const data = node instanceof HTMLElement || node instanceof SVGElement ? node.dataset : ({} as DOMStringMap);
  const said = (node.getAttribute("aria-label") ?? (node instanceof HTMLElement ? node.innerText : "") ?? "").trim().replace(/\s+/g, " ").slice(0, 18);
  return [
    node.tagName.toLowerCase(),
    data.slot ? `.${data.slot}` : "",
    data.part ? `/${data.part}` : "",
    data.setting ? ` setting=${data.setting}` : "",
    data.game ? ` game=${data.game}` : "",
    data.look ? ` look=${data.look}` : "",
    said ? ` "${said}"` : "",
  ].join("");
}

/** the control a press belongs to: the nearest button, field or link round what was pressed */
const controlOf = (node: EventTarget | null): Element | null => (node instanceof Element ? (node.closest("button, input, a, [role='button']") ?? node) : null);

const markOf = (el: Element | null): string => {
  if (!el) return "";
  const marks = [["pressed", el.getAttribute("aria-pressed")], ["checked", el.getAttribute("aria-checked")], ["open", el.getAttribute("aria-expanded")], ["value", el instanceof HTMLInputElement ? el.value.slice(0, 12) : null]] as const;
  return marks.filter(([, v]) => v !== null).map(([k, v]) => `${k}=${v}`).join(" ");
};

const storedNow = (): string => {
  try {
    return window.localStorage.getItem(STORE_KEY) ?? "";
  } catch {
    return "";
  }
};

const lookNow = (): string => {
  const root = document.documentElement.dataset;
  const game = document.querySelector<HTMLElement>('[data-slot="game"]')?.dataset;
  return [root.buttons, root.icons, root.theme, game?.gameState, game?.icons, game?.buttons, document.documentElement.lang].join("|");
};

/** what was said on the bus since `before`, as "setting+1 look+2" */
function saidSince(before: Record<string, number>): string {
  const now = gameBus.counts();
  return Object.keys(now)
    .filter((type) => !["ear", "step", "menu.hover"].includes(type) && now[type] !== (before[type] ?? 0))
    .map((type) => `${type}+${now[type] - (before[type] ?? 0)}`)
    .join(" ");
}

/** begins to listen: the errors of the window and every press. once for a page */
export function startDebug(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  // the errors the page threw before this file was brought are kept by the first lines of index.html
  const early = (window as unknown as { __kidsErrors?: string[] }).__kidsErrors;
  if (Array.isArray(early)) errors.push(...early.slice(-ERRORS));
  const fail = (line: string) => {
    errors.push(line.slice(0, 300));
    if (errors.length > ERRORS) errors.shift();
    tell();
  };
  window.addEventListener("error", (e) => fail(`error: ${e.message} (${String(e.filename).split("/").pop()}:${e.lineno})`));
  window.addEventListener("unhandledrejection", (e) => fail(`rejection: ${e.reason instanceof Error ? `${e.reason.name}: ${e.reason.message}` : String(e.reason)}`));

  let open: { press: Press; control: Element | null; counts: Record<string, number>; stored: string; look: string; timer: number } | null = null;
  const settle = () => {
    if (!open) return;
    const { press, control, counts, stored, look } = open;
    press.mark[1] = control?.isConnected ? markOf(control) : "gone";
    press.said = saidSince(counts);
    press.stored = storedNow() !== stored;
    press.look = lookNow() !== look;
    press.settled = true;
    tell();
  };
  const inPlate = (node: EventTarget | null): boolean => node instanceof Element && node.closest('[data-slot="debug-plate"]') !== null;
  const hear = (e: Event) => {
    if (inPlate(e.target)) return;
    if (e.type === "pointerdown") {
      if (open && !open.press.settled) {
        window.clearTimeout(open.timer);
        settle();
      }
      const p = e as PointerEvent;
      const control = controlOf(e.target);
      const top = document.elementFromPoint(p.clientX, p.clientY);
      const press: Press = {
        at: Math.round(performance.now() / 100) / 10,
        target: `${nameOf(control)} [${p.pointerType} ${Math.round(p.clientX)},${Math.round(p.clientY)}]`,
        under: top && control && (top === control || control.contains(top)) ? "" : nameOf(top),
        events: [],
        mark: [markOf(control), ""],
        said: "",
        stored: false,
        look: false,
        settled: false,
      };
      presses.push(press);
      if (presses.length > PRESSES) presses.shift();
      open = { press, control, counts: gameBus.counts(), stored: storedNow(), look: lookNow(), timer: 0 };
    }
    if (!open || open.press.settled) return;
    open.press.events.push(e.type === "click" && e.defaultPrevented ? "click(prevented)" : e.type);
    window.clearTimeout(open.timer);
    open.timer = window.setTimeout(settle, SETTLE);
  };
  for (const type of ["pointerdown", "pointerup", "pointercancel", "touchstart", "touchend", "touchcancel", "mousedown", "mouseup", "click"]) document.addEventListener(type, hear, { capture: true, passive: true });
}

export function subscribeDebug(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const media = (query: string): string => {
  try {
    return window.matchMedia(query).matches ? "yes" : "no";
  } catch {
    return "?";
  }
};

/** WebGL 2 and the name of the graphics card, asked once (a context is made for it and let go) */
let graphics: string | null = null;
function graphicsOf(): string {
  if (graphics !== null) return graphics;
  try {
    const canvas = document.createElement("canvas");
    const two = canvas.getContext("webgl2");
    const gl = two ?? canvas.getContext("webgl");
    if (!gl) return (graphics = "no WebGL");
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const card = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    const size = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return (graphics = `${two ? "WebGL2 yes" : "WebGL2 NO (WebGL1 only)"}; ${card}; max texture ${size}`);
  } catch (error) {
    return (graphics = `WebGL failed: ${String(error)}`);
  }
}

/** whether the browser keeps what the page writes: a probe written, read back and taken away */
function storageOf(): string {
  try {
    const key = "kids_debug_probe";
    const value = String(Date.now());
    window.localStorage.setItem(key, value);
    const back = window.localStorage.getItem(key);
    window.localStorage.removeItem(key);
    const kept = storedNow();
    return `${back === value ? "writes yes" : "WRITES NO (read back another value)"}; ${STORE_KEY} ${kept ? `${kept.length} chars` : "EMPTY"}; keys ${window.localStorage.length}`;
  } catch (error) {
    return `WRITES NO: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`;
  }
}

/** the lines of the plate, as they are now */
export function debugLines(): string[] {
  const nav = navigator as Navigator & { standalone?: boolean; deviceMemory?: number };
  const doc = document as Document & { webkitFullscreenEnabled?: boolean };
  const view = window.visualViewport;
  const script = [...document.querySelectorAll<HTMLScriptElement>('script[type="module"][src]')].map((s) => s.src.split("/").pop()).join(" ");
  const saved = ((): string => {
    try {
      const kept = gameSaves.load();
      return `${JSON.stringify(kept.settings)} look ${JSON.stringify(kept.look)}`;
    } catch (error) {
      return `FAILED: ${String(error)}`;
    }
  })();
  const failures = gameBus.failures();
  const lines = [
    `Dragon is watching: diagnostics (${new Date().toISOString().slice(0, 19)}Z). Press what does not work, open this plate, then "copy all" (or screenshots: the presses are at the end)`,
    `build: ${import.meta.env.MODE} base ${import.meta.env.BASE_URL} ${script}`,
    `address: ${window.location.pathname}${window.location.search}`,
    `browser: ${nav.userAgent}`,
    `platform: ${nav.platform}; touch points ${nav.maxTouchPoints}; language ${nav.language}; cores ${nav.hardwareConcurrency ?? "?"}; memory ${nav.deviceMemory ?? "?"}`,
    `screen: ${window.screen.width}x${window.screen.height} ratio ${window.devicePixelRatio}; window ${window.innerWidth}x${window.innerHeight}; shown ${view ? `${Math.round(view.width)}x${Math.round(view.height)} scale ${Math.round(view.scale * 100) / 100}` : "?"}; held ${media("(orientation: portrait)") === "yes" ? "upright" : "across"}`,
    `pointer: coarse ${media("(pointer: coarse)")} fine ${media("(pointer: fine)")} any-fine ${media("(any-pointer: fine)")}; hover ${media("(hover: hover)")} any-hover ${media("(any-hover: hover)")}`,
    `full screen: API ${document.fullscreenEnabled === true ? "yes" : "NO"} (webkit ${doc.webkitFullscreenEnabled === true ? "yes" : "no"}); now ${document.fullscreenElement ? "yes" : "no"}; from the home screen: display-mode fullscreen ${media("(display-mode: fullscreen)")} standalone ${media("(display-mode: standalone)")} browser ${media("(display-mode: browser)")}; navigator.standalone ${String(nav.standalone)}`,
    `graphics: ${graphicsOf()}`,
    `sound: ${soundStates()}`,
    `storage: ${storageOf()}`,
    `kept settings: ${saved}`,
    `page look: buttons ${document.documentElement.dataset.buttons ?? "?"} icons ${document.documentElement.dataset.icons ?? "?"} state ${document.querySelector<HTMLElement>('[data-slot="game"]')?.dataset.gameState ?? "no game on this page"}; less motion ${media("(prefers-reduced-motion: reduce)")}`,
    `bus: ${gameBus.count()} events; setting ${gameBus.count("setting")} look ${gameBus.count("look")} menu.press ${gameBus.count("menu.press")} state ${gameBus.count("state")}`,
    `bus failures (${failures.length}): ${failures.length ? "" : "none"}`,
    ...failures.map((f) => `  ${f}`),
    `window errors (${errors.length}): ${errors.length ? "" : "none"}`,
    ...errors.map((f) => `  ${f}`),
    `last presses (${presses.length} of ${PRESSES}, the newest last):`,
    ...presses.flatMap((p, i) => [
      `${i + 1}. ${p.at}s ${p.target}${p.under ? ` UNDER THE FINGER: ${p.under}` : ""}`,
      `   events: ${p.events.join(" ")}${p.events.some((e) => e.startsWith("click")) ? "" : " (NO CLICK)"}`,
      p.settled
        ? `   after: ${p.mark[0] || p.mark[1] ? `${p.mark[0] || "no mark"} -> ${p.mark[1] || "no mark"}; ` : ""}game said ${p.said || "NOTHING"}; kept ${p.stored ? "changed" : "same"}; page ${p.look ? "changed" : "same"}`
        : "   after: ...",
    ]),
  ];
  return lines;
}
