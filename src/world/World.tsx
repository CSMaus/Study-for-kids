import { useContext, useEffect, useRef } from "react";
import { useStoryPlaying } from "@/lib/storyClock";
import { CameraControlContext } from "./cameraContext";
import type { CameraName } from "./cameras";
import type { Driver, Guest, Stage } from "./guest";
import type { Lens } from "./lens";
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
  /** each new number (a new step) brings the camera gently back to what is built, from the side the player turned it to */
  resetCamera?: number;
  /** when the world is first shown the camera flies in to its home (a training begins) instead of standing there at once; with less motion it stands there at once */
  flyIn?: boolean;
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
  /** parts of the scene that others make (the castle seen from outside): they stand in the world, their ground is kept clear of plants, animals and clouds (guest.ts) */
  guests?: readonly Guest[];
  /** whoever leads the camera for a time (a fly-round of the castle, a walk); the controls of the world stand while there is one */
  driver?: Driver | null;
  /** a scene of its own that the world's one loop draws in the place of the world's (a room of the castle) */
  stage?: Stage | null;
  /** the lens the picture is drawn through (lens.ts): one point sharp, the rest blurred by its depth. only a picture that is looked at and not played in asks for one; left out, none */
  lens?: Lens | null;
};

const NO_GUESTS: readonly Guest[] = [];

/**
 * the world as a canvas that fills its place. it draws in a frame loop of its own, one drawing to a frame of the screen
 * and none while nothing changes and nothing moves, and the page does not draw it again on every tick. the page tells it
 * whether the story is in motion (the story clock: it stands while the page is hidden, off the screen or paused, and
 * starts standing for a reader who asked for less motion). it must stand directly in the place of the world, which the
 * kit lays out (data-slot="stage-world"), and under a boundary that says what to show if it breaks.
 * the canvas does not scroll the page when it is touched. the left button of a mouse and one finger turn the camera, the
 * right button and two fingers move the world, the wheel and a pinch zoom. the number that brings the camera home comes
 * from the page through `CameraControlContext`; the canvas takes the focus, so its keys (arrows, Q and E, plus and minus) can be pressed.
 */
export function World({ picture, camera, night, reducedMotion, resetCamera = 0, flyIn = false, animals = "walk", label, onTap, onHover, highlight, anchors, onAnchors, guests = NO_GUESTS, driver = null, stage = null, lens = null }: WorldProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<WorldView | null>(null);
  const { playing } = useStoryPlaying(canvas);
  const signature = JSON.stringify(picture);
  const anchorSignature = JSON.stringify(anchors ?? []);
  const highlightSignature = JSON.stringify(highlight ?? null);
  const taps = useRef(onTap);
  const hovers = useRef(onHover);
  const spots = useRef(onAnchors);
  const { recall, describedBy } = useContext(CameraControlContext);
  // a clock that stands, for any reason, must not leave blocks that have not grown: then the world is drawn whole and still
  const still = reducedMotion || !playing;
  const stillNow = useRef(still);

  useEffect(() => {
    taps.current = onTap;
    hovers.current = onHover;
    spots.current = onAnchors;
    stillNow.current = still;
  }, [onTap, onHover, onAnchors, still]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const made = createWorldView(el);
    made.setHandlers({ onTap: (tap) => taps.current?.(tap), onHover: (tap) => hovers.current?.(tap), onAnchors: (list) => spots.current?.(list) });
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

  // the button that sets the camera as it was at the start, or another camera, brings the camera home, from the preset's side
  useEffect(() => {
    view.current?.setCamera(camera, true);
  }, [camera, recall]);

  // a new number from the step brings the camera gently back to what is built, from the side the player turned it to (a new step never throws the turn away)
  const stepWas = useRef(resetCamera);
  useEffect(() => {
    if (stepWas.current === resetCamera) return;
    stepWas.current = resetCamera;
    view.current?.nextStep();
  }, [resetCamera]);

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

  // the fly-in is asked once, when the world is first shown: after the camera and the picture are set, so it flies to the home of the picture. the first value is the one that counts
  const flies = useRef(flyIn && !reducedMotion);
  useEffect(() => {
    if (flies.current) view.current?.flyIn();
  }, []);

  // the guests, the driver and the stage are made by the page and handed over; they are put in the view once it is made
  useEffect(() => {
    view.current?.setGuests(guests);
  }, [guests]);

  useEffect(() => {
    view.current?.setDriver(driver);
  }, [driver]);

  useEffect(() => {
    view.current?.setStage(stage);
  }, [stage]);

  // the lens is told as its numbers, so a page that writes the same lens anew each time does not ask for a drawing
  const lensSignature = JSON.stringify(lens);
  useEffect(() => {
    view.current?.setLens(JSON.parse(lensSignature) as Lens | null);
  }, [lensSignature]);

  // the canvas is reached by the Tab key, so its keys can be pressed; the text it points to tells a reader of the screen which they are
  return <canvas ref={canvas} role="img" aria-label={label} aria-describedby={describedBy} tabIndex={0} />;
}
