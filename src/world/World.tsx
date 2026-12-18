import { useContext, useEffect, useRef } from "react";
import { useStoryPlaying } from "@/lib/storyClock";
import { CameraControlContext } from "./cameraContext";
import type { CameraName } from "./cameras";
import type { Anchor, AnchorSpot, Highlight, Picture, Tap } from "./vocabulary";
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
  /** what is under the mouse, said as a tap is, without a press, and `null` when the pointer has gone off the picture or a button is down. a finger does not hover */
  onHover?: (tap: Tap | null) => void;
  /** the frame round a cell: on the ground for [x, z], round the block for [x, z, height of its middle]; its colour is the tone. left out, no frame */
  highlight?: Highlight;
  /** points of the scene the page wants the place on the screen of, and the call that says where they are each time the camera moves */
  anchors?: readonly Anchor[];
  onAnchors?: (spots: AnchorSpot[]) => void;
};

/**
 * the world as a canvas that fills its place. it draws in a frame loop of its own, one drawing to a frame of the screen
 * and none while nothing changes and nothing moves, and the page does not draw it again on every tick. the page tells it
 * whether the story is in motion (the story clock: it stands while the page is hidden, off the screen or paused, and
 * starts standing for a reader who asked for less motion). it must stand directly in the place of the world, which the
 * kit lays out (data-slot="stage-world"), and under a boundary that says what to show if it breaks.
 * the canvas does not scroll the page when it is touched. what one finger does (moves the world or turns the camera), the
 * call for a key that chooses the tool, and the number that brings the camera home come from the page through
 * `CameraControlContext`; the canvas takes the focus, so its keys (arrows, Q and E, plus and minus) can be pressed.
 */
export function World({ picture, camera, night, reducedMotion, resetCamera = 0, animals = "walk", label, onTap, onHover, highlight, anchors, onAnchors }: WorldProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<WorldView | null>(null);
  const { playing } = useStoryPlaying(canvas);
  const signature = JSON.stringify(picture);
  const anchorSignature = JSON.stringify(anchors ?? []);
  const highlightSignature = JSON.stringify(highlight ?? null);
  const taps = useRef(onTap);
  const hovers = useRef(onHover);
  const spots = useRef(onAnchors);
  const { tool, onTool, recall, describedBy } = useContext(CameraControlContext);
  const tools = useRef(onTool);
  // a clock that stands, for any reason, must not leave blocks that have not grown: then the world is drawn whole and still
  const still = reducedMotion || !playing;
  const stillNow = useRef(still);

  useEffect(() => {
    taps.current = onTap;
    hovers.current = onHover;
    spots.current = onAnchors;
    tools.current = onTool;
    stillNow.current = still;
  }, [onTap, onHover, onAnchors, onTool, still]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const made = createWorldView(el);
    made.setHandlers({ onTap: (tap) => taps.current?.(tap), onHover: (tap) => hovers.current?.(tap), onAnchors: (list) => spots.current?.(list), onTool: (chosen) => tools.current?.(chosen) });
    // the stillness is set before the picture, so the blocks of a story that begins standing never grow
    made.setStill(stillNow.current);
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
    view.current?.setStill(still);
  }, [still]);

  // a new number from the step, or from the button that sets the camera as it was at the start, brings the camera home
  useEffect(() => {
    view.current?.setCamera(camera, true);
  }, [camera, resetCamera, recall]);

  useEffect(() => {
    view.current?.setTool(tool);
  }, [tool]);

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
    view.current?.setHighlight(JSON.parse(highlightSignature) as Highlight | null);
  }, [highlightSignature]);

  useEffect(() => {
    view.current?.setPicture(JSON.parse(signature) as Picture);
  }, [signature]);

  // the canvas is reached by the Tab key, so its keys can be pressed; the text it points to tells a reader of the screen which they are
  return <canvas ref={canvas} role="img" aria-label={label} aria-describedby={describedBy} tabIndex={0} />;
}
