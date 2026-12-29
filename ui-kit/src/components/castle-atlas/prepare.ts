import { craftMade, craftSome } from "./craft";
import { DAY_LOOK } from "./day";
import { fogPictures } from "./fog";
import { NIGHT_LOOK } from "./night";
import type { AtlasScene } from "./types";

/** a phone held sideways: the window is low */
export const PHONE_HIGH = 500;
/** a page of the book on a wide screen, in its points */
export const SPREAD = { W: 600, H: 740 };

/** a browser that lays the page out (not a page of the tests): there what is costly comes after the first frame */
export const LIVE = (): boolean => typeof SVGSVGElement !== "undefined" && typeof SVGSVGElement.prototype.getScreenCTM === "function" && typeof requestAnimationFrame === "function";

/**
 * the book round the pages, in pixels of the screen: the leather of the cover beyond the leaves (`pad`), the edges of the leaves at most (`edge`), the tabs of the sections sticking out
 * (`tab`). a phone keeps them thin: its page is most of the window
 */
export const BOOK = { wide: { pad: 16, edge: 10, tab: 30, air: 16 }, phone: { pad: 6, edge: 5, tab: 22, air: 4 } } as const;
/** what the book gives up of its height on a wide screen, in pixels, so that its lower edge stays above the hint of the key at the foot of the window (half of it is the band below) */
const HINT_BAND = 30;

/** the size of the pages on the screen: on a wide screen both pages of a spread (each the shape of SPREAD), on a phone the one page, as large as the window leaves */
export function pagesSize(w: number, h: number): { W: number; H: number; phone: boolean } {
  const phone = h < PHONE_HIGH;
  if (phone) {
    const g = BOOK.phone;
    return { W: Math.max(300, Math.floor(w - 2 * (g.pad + g.edge + g.tab + g.air))), H: Math.floor(h - 2 * (g.pad + 3)), phone };
  }
  const g = BOOK.wide;
  // the book stands in the middle of the window, and the band below it keeps the hint of the key (castle-atlas.css, `hint`) clear of its lower edge
  const H = Math.floor(Math.min(h - 2 * (g.pad + 34) - HINT_BAND,((w - 2 * (g.pad + g.edge + g.tab + g.air)) / 2) * (SPREAD.H / SPREAD.W)));
  return { W: Math.round(((H * SPREAD.W) / SPREAD.H) * 2), H, phone };
}

/**
 * what the whole map needs is made before the atlas is opened, in a free moment of the walk: its page is drawn once, for the look and the size of the window, and so the picture of its
 * wood (world.ts) is asked for and drawn in the next free moment, and its fog (fog.ts) is drawn. the scene may be without the hero; the wood and the fog are the same
 */
export function prepareCastleAtlas(scene: AtlasScene, night: boolean): void {
  if (!LIVE() || !scene.world) return;
  const look = night ? NIGHT_LOOK : DAY_LOOK;
  const size = pagesSize(window.innerWidth, window.innerHeight);
  const [W, H] = size.phone ? [size.W, size.H] : [SPREAD.W * 2, SPREAD.H];
  const page = size.phone ? look.phoneWorld(W, H, scene) : look.worldPage(W, H, scene);
  if (page.fog) fogPictures(look.fog, page.fog, W, H);
  // the village's page asks for the picture of its land (land.ts) as the whole map's did
  if (size.phone) look.phoneVillage(size.W, size.H, scene);
  else look.villagePage(SPREAD.W, SPREAD.H, scene);
  // and the spread of the mountain, for the picture of its rock
  if (scene.world.wild) {
    const far = size.phone ? look.phoneMountain(W, H, scene) : look.mountainPage(W, H, scene);
    if (far.fog) fogPictures(look.fog, far.fog, W, H);
  }
  // the leather, the paper, the marbling and the desk of the book (craft.ts), one in each free moment
  if (craftMade(look.book) !== undefined) return;
  const later = typeof window.requestIdleCallback === "function" ? (go: () => void) => window.requestIdleCallback(go, { timeout: 3000 }) : (go: () => void) => window.setTimeout(go, 300);
  const one = () => {
    if (!craftSome(look.book)) later(one);
  };
  later(one);
}
