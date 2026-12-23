import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { GameBackdrop, GameBackdropPicture } from "@kit/components/game-backdrop";
import type { Pacer, TitleView } from "@/castle/plan/TitleView";
import type { TitleFrame } from "@/castle/plan/title";
import { inIdleMoments, whenIdle } from "@/lib/idle";
import { copyCanvas, readSnapshot, sceneVersion, snapshotKey, writeSnapshot } from "@/lib/titleSnapshot";
import { webglAvailable } from "@/lib/webgl";
import { currentBand } from "@/world/band";
import type { Picture } from "@/world/vocabulary";

/**
 * the picture behind the start screen of the game on the page: the castle built whole with the dragon on its tower (src/castle/plan/TitleView.tsx), in the kit's layer for it, which lies
 * over the ground of the cover and under the book. it is an ornament and never stands in the way: while it is made, in a browser that cannot draw it and when it breaks, nothing of it is
 * seen and the ground of the cover shows as it did. it measures the window and the strip that is clear above the book, so that the camera can put the dragon in that strip (title.ts). a
 * script can tell that the picture is on the screen by `data-ready` on the layer.
 *
 * the picture is kept (src/lib/titleSnapshot.ts) as it is at its first moment. a picture kept for this village, night, window and band is shown at once, with the menu, as an image;
 * behind it the live picture is made in the free moments of the page, a piece at a time, held at that same first moment, and when it is drawn the image gives way to it and it moves
 * on from there. with less motion the image stays and nothing is made. with none kept the menu comes first and the live picture is made after it in the same way and kept for the
 * next time. a change that needs another picture (the night) keeps the picture there is until the new one is ready. a browser that keeps nothing (no IndexedDB, a private window)
 * draws the picture live each time, as before.
 */

/** the book of the menu, as the kit names it: the strip above it is where the dragon is shown */
const BOOK = '[data-slot="game-menu"][data-part="main"]';
/** while the book is not on the screen yet (the game is loading) the strip is taken as this share of the height of the window */
const CLEAR_SHARE = 0.16;
const NO_FRAME: TitleFrame = { width: 0, height: 0, clear: 0 };
/** the ms after which an image that gives way to the live picture is taken out */
const LEAVE_MS = 300;

/** whether the browser can draw the picture is asked once for the page and not each time the start screen comes back: every asking makes a drawing surface, and a browser keeps only so many */
let able: boolean | null = null;
const canDraw = (): boolean => (able ??= webglAvailable());

/** the free moments of the page given to the live picture */
const pace: Pacer = (run) => inIdleMoments(run);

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

/** a kept image shown: its key, its address in the page, and whether it is giving way to the live picture */
type Kept = { key: string; url: string; leaving: boolean };

export function CastleBackdrop({ picture, night, reducedMotion, at }: CastleBackdropProps) {
  const layer = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<TitleFrame>(NO_FRAME);
  const [ready, setReady] = useState(false);
  const [kept, setKept] = useState<Kept | null>(null);
  // whether the kept pictures have been asked about once; whether the browser keeps pictures at all; whether there was none for a key, so the picture is to be made live
  const [asked, setAsked] = useState(false);
  const [keeps, setKeeps] = useState(true);
  const [missed, setMissed] = useState(false);
  // the live picture has taken the place of the kept image: from then on it follows every change itself
  const [handed, setHanded] = useState(false);
  // the drawn picture's code, loaded only when it is to be made: a kept picture with less motion needs none of it (three, the world, the castle)
  const [drawn, setDrawn] = useState<{ View: typeof TitleView } | null>(null);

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

  // the version of the code that draws the picture (titleSnapshot.ts): this file's own address in a built page, which changes with the files it loads on demand
  const [scene, setScene] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    void sceneVersion(import.meta.url).then((v) => {
      if (!gone) setScene(v);
    });
    return () => {
      gone = true;
    };
  }, []);

  // the key of the picture as it is to be now: null until the window is measured and the version is known
  const key = useMemo(
    () =>
      scene !== null && frame.width > 0 && frame.height > 0
        ? snapshotKey({ scene, picture, night, width: frame.width, height: frame.height, ratio: window.devicePixelRatio || 1, band: currentBand() })
        : null,
    [scene, picture, night, frame.width, frame.height],
  );
  const keyNow = useRef(key);
  useEffect(() => {
    keyNow.current = key;
  }, [key]);

  // the kept picture is asked for each new key until the live picture has taken over. one that is found takes the place of the image there was; with none the image there was stays
  // until the live picture is ready
  const keptKey = kept?.key ?? null;
  // the key whose kept image the browser could not read: it is not shown again
  const [broken, setBroken] = useState<string | null>(null);
  useEffect(() => {
    if (key === null || handed || keptKey === key) return;
    let gone = false;
    void readSnapshot(key).then(({ image, usable }) => {
      if (gone) return;
      setAsked(true);
      setKeeps(usable);
      if (image && key !== broken && typeof URL.createObjectURL === "function") {
        setKept({ key, url: URL.createObjectURL(image), leaving: false });
        setMissed(false);
      } else setMissed(true);
    });
    return () => {
      gone = true;
    };
  }, [key, handed, keptKey, broken]);

  // an image is let go of when another comes or the layer goes
  const url = kept?.url ?? null;
  useEffect(() => {
    if (url === null) return;
    return () => URL.revokeObjectURL(url);
  }, [url]);

  // the live picture is made when there is no kept one, and behind a kept one unless the reader asked for less motion
  const wanted = asked && (missed || kept === null || !reducedMotion);
  const available = useMemo(() => (wanted ? canDraw() : true), [wanted]);
  // its code is loaded in a free moment after the menu and put in the layer as it is, not through a boundary of suspense, which would hold the picture back a while more; a code that
  // does not come leaves what there is
  useEffect(() => {
    if (!wanted || !available) return;
    let gone = false;
    const stop = whenIdle(() => {
      import("@/castle/plan/TitleView")
        .then((m) => {
          if (!gone) setDrawn({ View: m.TitleView });
        })
        .catch(() => {});
    });
    return () => {
      gone = true;
      stop();
    };
  }, [wanted, available]);

  const onReady = useCallback(() => setReady(true), []);
  // a kept image the browser cannot read is let go of: the live picture is made
  const onBroken = useCallback(() => {
    setBroken(keptKey);
    setKept(null);
    setMissed(true);
  }, [keptKey]);
  // the image that gives way is taken out once it has faded out over the live picture (the kit fades it in less than this)
  const leaving = kept?.leaving ?? false;
  useEffect(() => {
    if (!leaving) return;
    const id = setTimeout(() => setKept(null), LEAVE_MS);
    return () => clearTimeout(id);
  }, [leaving]);
  const holding = kept !== null && !handed;
  // the live picture is drawn whole at its first moment: it is copied and kept under the key of the window it was drawn for, and takes the place of the image there was
  const onPicture = useCallback(
    (canvas: HTMLCanvasElement) => {
      const under = keyNow.current;
      if (keeps && under !== null) void copyCanvas(canvas).then((image) => (image ? writeSnapshot(under, image) : false));
      setHanded(true);
      setKept((was) => (was ? { ...was, leaving: true } : was));
    },
    [keeps],
  );

  if (!available && kept === null) return null;
  const live = wanted && available && drawn !== null;
  return (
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
      {kept ? <GameBackdropPicture key={kept.url} src={kept.url} leaving={kept.leaving} onLoad={onReady} onError={onBroken} /> : null}
    </GameBackdrop>
  );
}
