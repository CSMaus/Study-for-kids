import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { GameBackdrop, GameBackdropPicture } from "@kit/components/game-backdrop";
import type { Pacer, TitleView } from "@/castle/plan/TitleView";
import type { TitleFrame } from "@/castle/plan/title";
import { inIdleMoments, whenIdle } from "@/lib/idle";
import { copyCanvas, openEarly, readNearest, sceneVersion, SIZE_STEP, sizeStep, snapshotKey, villageOf, writeSnapshot, type Look, type NearReading } from "@/lib/titleSnapshot";
import { webglAvailable } from "@/lib/webgl";
import { lookMode, type LookMode } from "@/look/mode";
import { currentBand } from "@/world/band";
import type { Picture } from "@/world/vocabulary";

/**
 * the picture behind the start screen of the game on the page: the castle built whole with the dragon on its tower (src/castle/plan/TitleView.tsx), in the kit's layer for it, which lies
 * over the ground of the cover and under the book. it is an ornament and never stands in the way: in a browser that cannot draw it and when it breaks, the ground of the cover shows as
 * it did. it measures the window and the strip that is clear above the book, so that the camera can put the dragon in that strip (title.ts). a script can tell that the picture is on
 * the screen by `data-ready` on the layer, and what it shows first by `data-kept` on the image (kept, near, base).
 *
 * a picture is on the screen with the menu at every visit (the owner, 26.12.2026: everything is to be there at once, in a moment, not after seconds), as an image:
 *   - the picture kept (src/lib/titleSnapshot.ts) nearest to this window and night, whatever code or village it was drawn with: it is chosen as soon as the window is measured, without
 *     waiting for the version of the code (in development a hash of many files);
 *   - with none kept for this night (the first visit), the picture built into the game for it (src/assets/title/, baked from the live picture by scripts/browser/title-base.mjs).
 * behind the image the live picture is made in the free moments of the page, a piece at a time, held at its first moment, and when it is drawn the image gives way to it softly (more
 * slowly when the image was not of this very key, so the little that differs melts) and it moves on from there; it is then kept for the next visit. with less motion only an image of
 * this very key stays alone: any other is replaced by the live picture, which then stands. a browser that keeps nothing (no IndexedDB) shows the built-in picture and draws the live one.
 */

/** the book of the menu, as the kit names it: the strip above it is where the dragon is shown */
const BOOK = '[data-slot="game-menu"][data-part="main"]';
/** while the book is not on the screen yet (the game is loading) the strip is taken as this share of the height of the window */
const CLEAR_SHARE = 0.16;
const NO_FRAME: TitleFrame = { width: 0, height: 0, clear: 0 };
/** the ms after which an image that gives way to the live picture is taken out: an image of this very key fades in 0.18 s, another in 0.6 s (game-backdrop.css) */
const LEAVE_MS = 300;
const LEAVE_NEAR_MS = 800;
/**
 * the longest the image waits for the base of kept pictures, in ms: then the built-in picture is shown and the live one made, and what the base gives later is not shown. a base can
 * keep silent for long or for ever: WebKit holds every opening of it while a deletion of it waits for a page that has it open (a page in the cache of back and forward), and then the
 * start screen stood with no picture at all (26.12.2026, 1 visit in 36)
 */
const KEPT_WAIT_MS = 120;

/**
 * the pictures built into the game, by look, night and window: src/assets/title/<day|night>-<width>x<height>.webp of the old look, new-<day|night>-... of the new one. a look that has none
 * shows the ground of the cover until the live picture is drawn, never the castle of the other look
 */
type Base = { mode: LookMode; night: boolean; width: number; height: number; url: string };
const BASE_FILES = import.meta.glob<string>("/src/assets/title/*.webp", { eager: true, query: "?url", import: "default" });
const BASES: Base[] = Object.entries(BASE_FILES).flatMap(([name, url]) => {
  const m = /\/(new-)?(day|night)-(\d+)x(\d+)\.webp$/.exec(name);
  return m ? [{ mode: m[1] ? "new" : "classic", night: m[2] === "night", width: Number(m[3]), height: Number(m[4]), url }] : [];
});

/** the built-in picture of this look and night whose shape is nearest to the window's; null when the game has none */
function basePicture({ mode, night, width, height }: Look): string | null {
  let best: Base | null = null;
  let far = Infinity;
  for (const b of BASES) {
    if (b.mode !== mode || b.night !== night) continue;
    const d = Math.abs(Math.log(b.width / b.height / (width / height)));
    if (d < far) [best, far] = [b, d];
  }
  return best?.url ?? null;
}

/** whether the browser can draw the picture is asked once for the page and not each time the start screen comes back: every asking makes a drawing surface, and a browser keeps only so many */
let able: boolean | null = null;
const canDraw = (): boolean => (able ??= webglAvailable());

/**
 * the free moments of the page given to the live picture: brisk ones, as the menu has little else to do while it is made, and watched: moments that stop coming before it is made are
 * asked for again after PACE_WATCH_MS (it stood unmade behind its image in a few visits of a hundred, 26.12.2026)
 */
const PACE_WATCH_MS = 2500;
const pace: Pacer = (run) => inIdleMoments(run, true, PACE_WATCH_MS);

// the base of kept pictures is opened as soon as the page has this file, before the start screen is drawn
if (typeof window !== "undefined") openEarly();

/** a picture that breaks is left out: the start screen stays as it is without it */
class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export type CastleBackdropProps = {
  /** the village that is drawn round the castle: the child's own */
  picture: Picture;
  night: boolean;
  reducedMotion: boolean;
  /** the name of the state of the game: the book is looked for anew when it changes (it is not there while the game is loading) */
  at: string;
};

/**
 * the image shown: the key it was kept under (null for a built-in picture), its address in the page, whether the page made that address (and lets it go), and whether it is giving
 * way to the live picture
 */
type Kept = { key: string | null; url: string; own: boolean; leaving: boolean };

export function CastleBackdrop({ picture, night, reducedMotion, at }: CastleBackdropProps) {
  const layer = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<TitleFrame>(NO_FRAME);
  const [ready, setReady] = useState(false);
  const [kept, setKept] = useState<Kept | null>(null);
  // whether an image has been chosen once; whether the browser keeps pictures at all
  const [asked, setAsked] = useState(false);
  const [keeps, setKeeps] = useState(true);
  // the live picture has taken the place of the image: from then on it follows every change itself
  const [handed, setHanded] = useState(false);
  // the drawn picture's code, loaded only when it is to be made: an image of this very key with less motion needs none of it (three, the world, the castle)
  const [drawn, setDrawn] = useState<{ View: typeof TitleView } | null>(null);
  // the images the browser could not read, by address or key: they are not shown again
  const [broken, setBroken] = useState<readonly string[]>([]);

  useEffect(() => {
    const el = layer.current;
    if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      const book = el.parentElement?.querySelector(BOOK)?.getBoundingClientRect();
      const clear = book ? Math.max(0, book.top - box.top) : box.height * CLEAR_SHARE;
      setFrame((was) => (was.width === box.width && was.height === box.height && was.clear === clear ? was : { width: box.width, height: box.height, clear }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [at]);

  // what the picture is to show now, without the version of the code: enough to choose the nearest image
  const village = useMemo(() => villageOf(picture, currentBand()), [picture]);
  const ratio = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  // the image is chosen anew only when the window moves to another step of size: the look is made of the steps, not of the points
  const stepW = sizeStep(frame.width);
  const stepH = sizeStep(frame.height);
  const look = useMemo<Look | null>(
    () => (stepW > 0 && stepH > 0 ? { mode: lookMode(), night, width: stepW * SIZE_STEP, height: stepH * SIZE_STEP, ratio, village } : null),
    [night, stepW, stepH, ratio, village],
  );

  // the version of the code that draws the picture (titleSnapshot.ts), asked for once an image is on its way: it is needed only to tell an image of this very key and to keep the live
  // picture, never to show one. in a built page it is this file's own address, which changes with the files it loads on demand
  const [scene, setScene] = useState<string | null>(null);
  // the image has been painted: decoded, and two frames after that, so that the making of the live picture (its first moment holds the page for a while) never comes before the image is
  // drawn (WebKit: the image was in the page but drawn only 120 to 390 ms later, 8 visits in 60, 26.12.2026)
  const [painted, setPainted] = useState(false);
  const decoded = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    if (!ready || painted) return;
    let gone = false;
    let id = 0;
    void decoded.current.then(() => {
      if (gone) return;
      if (typeof requestAnimationFrame === "undefined") return setPainted(true);
      id = requestAnimationFrame(() => {
        id = requestAnimationFrame(() => setPainted(true));
      });
    });
    return () => {
      gone = true;
      if (id !== 0) cancelAnimationFrame(id);
    };
  }, [ready, painted]);
  // the image is on the screen (or there is none to wait for): what is loaded for the live picture is asked for only then, so it does not keep the image waiting on the wire
  const shown = painted || kept === null;
  useEffect(() => {
    if (!asked || !shown) return;
    let gone = false;
    const stop = whenIdle(() => {
      void sceneVersion(import.meta.url).then((v) => {
        if (!gone) setScene(v);
      });
    });
    return () => {
      gone = true;
      stop();
    };
  }, [asked, shown]);

  // the key of the picture as it is to be now: null until the window is measured and the version is known
  const key = useMemo(
    () =>
      scene !== null && frame.width > 0 && frame.height > 0
        ? snapshotKey({ scene, mode: lookMode(), picture, night, width: frame.width, height: frame.height, ratio, band: currentBand() })
        : null,
    [scene, picture, night, frame.width, frame.height, ratio],
  );
  const keyNow = useRef(key);
  const inputsNow = useRef({ picture, night, frame, ratio, look });
  useEffect(() => {
    keyNow.current = key;
    inputsNow.current = { picture, night, frame, ratio, look };
  });

  // the image is chosen for each new look until the live picture has taken over: the nearest kept picture, else the built-in one. the one there is stays when the same is chosen
  useEffect(() => {
    if (look === null || handed) return;
    let gone = false;
    // the built-in picture is asked of the wire while the kept ones are read, so that on a first visit it is not asked for only after (once there, the browser keeps it)
    const warm = basePicture(look);
    if (warm !== null && typeof Image !== "undefined") new Image().src = warm;
    // the first of the reading and the end of the wait chooses the image; a reading that comes after only says whether the browser keeps pictures
    let chosen = false;
    const choose = ({ image, usable, key: found }: NearReading) => {
      chosen = true;
      setAsked(true);
      setKeeps(usable);
      setKept((was) => {
        if (image && found !== null && !broken.includes(found) && typeof URL.createObjectURL === "function") {
          if (was && was.key === found) return was;
          return { key: found, url: URL.createObjectURL(image), own: true, leaving: false };
        }
        const base = basePicture(look);
        if (base === null || broken.includes(base)) return was && was.key === null ? null : was;
        if (was && was.url === base) return was;
        return { key: null, url: base, own: false, leaving: false };
      });
    };
    const late = setTimeout(() => {
      if (!gone && !chosen) choose({ image: null, usable: true, key: null });
    }, KEPT_WAIT_MS);
    void readNearest(look, keyNow.current).then((reading) => {
      if (gone) return;
      clearTimeout(late);
      if (chosen) setKeeps(reading.usable);
      else choose(reading);
    });
    return () => {
      gone = true;
      clearTimeout(late);
    };
  }, [look, handed, broken]);

  // an image the page made an address for is let go of when another comes or the layer goes
  const ownUrl = kept?.own ? kept.url : null;
  useEffect(() => {
    if (ownUrl === null) return;
    return () => URL.revokeObjectURL(ownUrl);
  }, [ownUrl]);

  // the image is of this very key: with less motion it stays and nothing is made behind it
  const exact = kept !== null && kept.key !== null && kept.key === key;
  // the live picture is made when there is no image, and behind the image unless the reader asked for less motion and the image is of this very key (which is known with the version)
  const wanted = asked && (kept === null || !reducedMotion || (key !== null && !exact));
  const available = useMemo(() => (wanted ? canDraw() : true), [wanted]);
  // its code is loaded as soon as the image is on the screen (not before: in development its hundreds of files would keep the image itself waiting on the wire), and put in the layer as
  // it is, not through a boundary of suspense, which would hold the picture back a while more; a code that does not come leaves what there is
  useEffect(() => {
    if (!wanted || !available || !shown) return;
    let gone = false;
    import("@/castle/plan/TitleView")
      .then((m) => {
        if (!gone) setDrawn({ View: m.TitleView });
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [wanted, available, shown]);

  const onReady = useCallback(() => setReady(true), []);
  // the image read is shown at once; the live picture waits for it to be decoded as well (it is decoded off the page's thread, and may be drawn only some frames after it is read)
  const onImage = useCallback((event: { currentTarget: HTMLImageElement }) => {
    const img = event.currentTarget;
    decoded.current = typeof img.decode === "function" ? img.decode().catch(() => {}) : Promise.resolve();
    setReady(true);
  }, []);
  // an image the browser cannot read is let go of: the next is chosen (the built-in one, or none and the live picture)
  const keptKey = kept?.key ?? null;
  const keptUrl = kept?.url ?? null;
  const onBroken = useCallback(() => {
    const mark = keptKey ?? keptUrl;
    if (mark !== null) setBroken((was) => [...was, mark]);
    setKept(null);
  }, [keptKey, keptUrl]);
  // the image that gives way is taken out once it has faded out over the live picture
  const leaving = kept?.leaving ?? false;
  useEffect(() => {
    if (!leaving) return;
    const id = setTimeout(() => setKept(null), exact ? LEAVE_MS : LEAVE_NEAR_MS);
    return () => clearTimeout(id);
  }, [leaving, exact]);
  const holding = kept !== null && !handed;
  // the live picture is drawn whole at its first moment: it is copied and kept under the key of the window it was drawn for, with what it shows, and takes the place of the image
  const onPicture = useCallback(
    (canvas: HTMLCanvasElement) => {
      const drawnFor = inputsNow.current;
      if (keeps && drawnFor.look !== null) {
        const copying = copyCanvas(canvas);
        const lookOf = drawnFor.look;
        void Promise.all([copying, sceneVersion(import.meta.url)]).then(([image, v]) =>
          image
            ? writeSnapshot(
                snapshotKey({ scene: v, mode: lookMode(), picture: drawnFor.picture, night: drawnFor.night, width: drawnFor.frame.width, height: drawnFor.frame.height, ratio: drawnFor.ratio, band: currentBand() }),
                image,
                lookOf,
              )
            : false,
        );
      }
      setHanded(true);
      setKept((was) => (was ? { ...was, leaving: true } : was));
    },
    [keeps],
  );

  if (!available && kept === null) return null;
  const live = wanted && available && drawn !== null;  return (
    <GameBackdrop ref={layer} ready={ready}>
      {live ? (
        <Quiet>
          <drawn.View
            picture={picture}
            night={night}
            reducedMotion={reducedMotion}
            frame={frame}
            onReady={onReady}
            onPicture={keeps || holding ? onPicture : undefined}
            held={holding}
            paced={pace}
          />
        </Quiet>
      ) : null}
      {kept ? (
        <GameBackdropPicture
          key={kept.url}
          src={kept.url}
          near={!exact}
          leaving={kept.leaving}
          data-kept={kept.key === null ? "base" : exact ? "kept" : "near"}
          onLoad={onImage}
          onError={onBroken}
        />
      ) : null}
    </GameBackdrop>
  );
}
