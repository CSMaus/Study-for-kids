import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { GameBackdrop } from "@kit/components/game-backdrop";
import { TitleView } from "@/castle/plan/TitleView";
import type { TitleFrame } from "@/castle/plan/title";
import { webglAvailable } from "@/lib/webgl";
import type { Picture } from "@/world/vocabulary";

/**
 * the picture behind the start screen of the game on the page: the castle built whole with the dragon on its tower (src/castle/plan/TitleView.tsx), in the kit's layer for it, which lies
 * over the ground of the cover and under the book. it is an ornament and never stands in the way: while its code and its world are made, in a browser that cannot draw it and when it
 * breaks, nothing of it is seen and the ground of the cover shows as it did. it measures the window and the strip that is clear above the book, so that the camera can put the dragon in
 * that strip (title.ts). a script can tell that the picture is on the screen by `data-ready` on the layer.
 */

/** the book of the menu, as the kit names it: the strip above it is where the dragon is shown */
const BOOK = '[data-slot="game-menu"][data-part="main"]';
/** while the book is not on the screen yet (the game is loading) the strip is taken as this share of the height of the window */
const CLEAR_SHARE = 0.16;
const NO_FRAME: TitleFrame = { width: 0, height: 0, clear: 0 };

/** whether the browser can draw the picture is asked once for the page and not each time the start screen comes back: every asking makes a drawing surface, and a browser keeps only so many */
let able: boolean | null = null;
const canDraw = (): boolean => (able ??= webglAvailable());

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

export function CastleBackdrop({ picture, night, reducedMotion, at }: CastleBackdropProps) {
  const available = useMemo(() => canDraw(), []);
  const layer = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<TitleFrame>(NO_FRAME);
  const [ready, setReady] = useState(false);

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

  const onReady = useCallback(() => setReady(true), []);

  if (!available) return null;
  return (
    <Quiet>
      <GameBackdrop ref={layer} ready={ready}>
        <TitleView picture={picture} night={night} reducedMotion={reducedMotion} frame={frame} onReady={onReady} />
      </GameBackdrop>
    </Quiet>
  );
}
