import { useEffect, useRef } from "react";
import { useStoryClock } from "@/lib/storyClock";
import type { CameraName } from "./cameras";
import type { Anchor, AnchorSpot, Picture, Tap } from "./vocabulary";
import { createWorldView, type AnimalMode, type WorldView } from "./view";

export type WorldProps = {
  /** what to show, in the words of the vocabulary (vocabulary.ts) */
  picture: Picture;
  camera: CameraName;
  /** the night, when the page decides it; left out, the picture decides (a finale is the night) */
  night?: boolean;
  /** less motion: blocks stand at once, nothing drifts or walks, day and night change at once. the world also stands whole at once while its clock stands, so it is never left half grown */
  reducedMotion: boolean;
  /** each new number brings the camera back to its home place */
  resetCamera?: number;
  animals?: AnimalMode;
  /** the name of the picture for a screen reader */
  label?: string;
  /** a short touch, a finger or a mouse that moved less than seven pixels: what is under it. a move turns the camera and is no tap */
  onTap?: (tap: Tap) => void;
  /** points of the scene the page wants the place on the screen of, and the call that says where they are each time the camera moves */
  anchors?: readonly Anchor[];
  onAnchors?: (spots: AnchorSpot[]) => void;
};

/**
 * the world as a canvas that fills its place. its time is the page's story clock, so it stops when the page is hidden
 * or off the screen and starts stopped for a reader who asked for less motion. it must stand directly in the place of
 * the world, which the kit lays out (data-slot="stage-world"), and under a boundary that says what to show if it breaks.
 * the canvas does not scroll the page when it is touched.
 */
export function World({ picture, camera, night, reducedMotion, resetCamera = 0, animals = "walk", label, onTap, anchors, onAnchors }: WorldProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<WorldView | null>(null);
  const clock = useStoryClock(canvas);
  const signature = JSON.stringify(picture);
  const anchorSignature = JSON.stringify(anchors ?? []);
  const taps = useRef(onTap);
  const spots = useRef(onAnchors);
  // a clock that stands, for any reason, must not leave blocks that have not grown: then the world is drawn whole and still
  const still = reducedMotion || !clock.playing;

  useEffect(() => {
    taps.current = onTap;
    spots.current = onAnchors;
  }, [onTap, onAnchors]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const made = createWorldView(el);
    made.setHandlers({ onTap: (tap) => taps.current?.(tap), onAnchors: (list) => spots.current?.(list) });
    view.current = made;
    made.resize(el.clientWidth, el.clientHeight);
    const watch = new ResizeObserver(([entry]) => made.resize(entry.contentRect.width, entry.contentRect.height));
    watch.observe(el);
    return () => {
      watch.disconnect();
      made.dispose();
      view.current = null;
    };
  }, []);

  useEffect(() => {
    view.current?.setCamera(camera, true);
  }, [camera, resetCamera]);

  useEffect(() => {
    view.current?.setNight(night ?? null);
  }, [night]);

  useEffect(() => {
    view.current?.setAnimals(animals);
  }, [animals]);

  useEffect(() => {
    view.current?.setAnchors(JSON.parse(anchorSignature) as Anchor[]);
  }, [anchorSignature]);

  useEffect(() => {
    view.current?.setPicture(JSON.parse(signature) as Picture, still);
  }, [signature, still]);

  useEffect(() => {
    view.current?.frame(clock.time, clock.dt, still);
    // the other settings are listed so a picture that stands still is drawn again when one of them changes
  }, [clock.time, clock.dt, still, signature, camera, night, animals]);

  return <canvas ref={canvas} role="img" aria-label={label} />;
}
