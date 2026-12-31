import { useContext, useEffect, useRef, useState } from "react";
import { useStoryPlaying } from "@/lib/storyClock";
import { truePage } from "@/look/mode";
import { CameraControlContext } from "./cameraContext";
import { BuildCueContext } from "./cueContext";
import type { CameraName } from "./cameras";
import type { Driver, Guest, Stage } from "./guest";
import type { Lens } from "./lens";
import type { Anchor, AnchorSpot, Highlight, Picture, Tap } from "./vocabulary";
import type { TravelLink } from "./travel/link";
import type { Touch } from "./touch";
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
  /**
   * the shaders of what is shown are made ahead, beside the page, before it is drawn: when the world is made and each time its picture or its guests change (view.ts, `prepare`). so by
   * default: a world that came (the walk, the sandbox, a training) is drawn a few frames later instead of holding the page while its first drawing makes them (a tenth to a half of a
   * second). false: the first drawing makes them, in the same moment
   */
  warm?: boolean;
  /**
   * the guests are still being made (the walk, under its loading screen): nothing is drawn and no shader is made till they are there. the lamps of the castle change every shader that light
   * falls on, so those made before it came were made for nothing, and the ones that were needed waited behind them (30.12.2026)
   */
  waits?: boolean;
  /**
   * the world is made in two steps of the page of their own, one right after the other, and not in the step that showed it: the canvas, its renderer and its own scene, then the picture,
   * the guests and the shaders of them (the walk, which is covered by its loading screen meanwhile: in one step they held the page some 115 ms). left out, all of it at once, as always
   */
  split?: boolean;
  /** the link a page asks for a passage of cubes through (travel/link.ts): the world draws the passage in its one loop; left out, the world has none */
  travel?: TravelLink | null;
  /**
   * a touch of the building of the picture by a guest (touch.ts, the red dragon by the field of a house): the things it names sway together at each new number of its sway, its loose block
   * slides out and back. which things and which block go with the picture they are of; left out, nothing is touched
   */
  touch?: Touch | null;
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
export function World({ picture, camera, night, reducedMotion, resetCamera = 0, flyIn = false, animals = "walk", label, onTap, onHover, highlight, anchors, onAnchors, guests = NO_GUESTS, driver = null, stage = null, lens = null, warm = true, waits = false, split = false, travel = null, touch = null }: WorldProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<WorldView | null>(null);
  /** 0 while a split world waits for its second step, then 1: every effect below that tells the view something is told again then, with the view there (a world not split is 1 at once) */
  const splitFirst = useRef(split);
  const [step, setStep] = useState(0);
  const { playing } = useStoryPlaying(canvas);
  const signature = JSON.stringify(picture);
  const anchorSignature = JSON.stringify(anchors ?? []);
  const highlightSignature = JSON.stringify(highlight ?? null);
  const taps = useRef(onTap);
  const hovers = useRef(onHover);
  const spots = useRef(onAnchors);
  const { recall, describedBy, onMoved } = useContext(CameraControlContext);
  const movedTold = useRef(onMoved);
  // a clock that stands, for any reason, must not leave blocks that have not grown: then the world is drawn whole and still
  const still = reducedMotion || !playing;
  const stillNow = useRef(still);
  const warmFirst = useRef(warm);
  const waitsFirst = useRef(waits);

  useEffect(() => {
    taps.current = onTap;
    hovers.current = onHover;
    spots.current = onAnchors;
    movedTold.current = onMoved;
    stillNow.current = still;
  }, [onTap, onHover, onAnchors, onMoved, still]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let made: WorldView | null = null;
    let watch: ResizeObserver | null = null;
    const create = (): WorldView => {
      const view = createWorldView(el);
      view.setHandlers({ onTap: (tap) => taps.current?.(tap), onHover: (tap) => hovers.current?.(tap), onMoved: (moved) => movedTold.current?.(moved), onAnchors: (list) => spots.current?.(list) });
      // the stillness is set before the picture, so the blocks of a story that begins standing never grow
      view.setStill(stillNow.current);
      // a world that is made ahead does not draw its first picture at once: its shaders are made first
      if (warmFirst.current) view.prepare(waitsFirst.current);
      view.resize(el.clientWidth, el.clientHeight);
      watch = new ResizeObserver(([entry]) => view.resize(entry.contentRect.width, entry.contentRect.height));
      watch.observe(el);
      return view;
    };
    let gone = false;
    // (a check makes it at once, as always. Safari, which tells of no free moments, was taken for one: the walk held its page in one long step, and on the page of the makers, where every
    // effect is run twice, the whole world was made twice, 30.12.2026)
    if (splitFirst.current && typeof MessageChannel === "function" && (typeof (globalThis as { requestIdleCallback?: unknown }).requestIdleCallback === "function" || truePage())) {
      // a split world: the canvas is made in a step of the page of its own (not in the step that showed it, the press of a button), and in the next the view is given to the effects
      // below, which tell it the picture, the guests and the rest. the steps follow one another at once: the world is split under a loading screen, which waits for it
      const channel = new MessageChannel();
      let stepsDone = 0;
      channel.port1.onmessage = () => {
        if (gone) return;
        if (stepsDone++ === 0) {
          made = create();
          channel.port2.postMessage(null);
          return;
        }
        channel.port1.close();
        view.current = made;
        setStep(1);
      };
      channel.port2.postMessage(null);
    } else {
      made = create();
      view.current = made;
    }
    return () => {
      gone = true;
      watch?.disconnect();
      made?.dispose();
      view.current = null;
    };
  }, []);

  useEffect(() => {
    view.current?.setStill(still);
  }, [still, step]);

  // the button that sets the camera as it was at the start, or another camera, brings the camera home, from the preset's side
  useEffect(() => {
    view.current?.setCamera(camera, true);
  }, [camera, recall, step]);

  // a new number from the step brings the camera gently back to what is built, from the side the player turned it to (a new step never throws the turn away)
  const stepWas = useRef(resetCamera);
  useEffect(() => {
    if (stepWas.current === resetCamera) return;
    stepWas.current = resetCamera;
    view.current?.nextStep();
  }, [resetCamera]);

  useEffect(() => {
    view.current?.setNight(night ?? null);
  }, [night, step]);

  useEffect(() => {
    view.current?.setAnimals(animals);
  }, [animals, step]);

  useEffect(() => {
    view.current?.setAnchors(JSON.parse(anchorSignature) as Anchor[]);
  }, [anchorSignature, step]);

  useEffect(() => {
    view.current?.setHighlight(JSON.parse(highlightSignature) as Highlight | null);
  }, [highlightSignature, step]);

  // the touch is told as its numbers, before the picture: the things it names and its loose block are taken with the picture they are of
  const touchSignature = JSON.stringify(touch);
  useEffect(() => {
    view.current?.setTouch(JSON.parse(touchSignature) as Touch | null);
  }, [touchSignature, step]);

  useEffect(() => {
    view.current?.setPicture(JSON.parse(signature) as Picture);
  }, [signature, step]);

  // what is about to be built is told after the picture that stands, so the place of what is new in it is known
  const coming = useContext(BuildCueContext);
  const comingSignature = coming ? JSON.stringify(coming) : "";
  useEffect(() => {
    view.current?.setCue(comingSignature ? (JSON.parse(comingSignature) as Picture) : null);
  }, [comingSignature, step]);

  // the fly-in is asked once, when the world is first shown: after the camera and the picture are set, so it flies to the home of the picture. the first value is the one that counts
  // (a split world is first shown at its second step)
  const flies = useRef(flyIn && !reducedMotion);
  useEffect(() => {
    if (flies.current) view.current?.flyIn();
  }, [step]);

  // the guests, the driver and the stage are made by the page and handed over; they are put in the view once it is made
  useEffect(() => {
    view.current?.setGuests(guests);
  }, [guests, step]);

  useEffect(() => {
    view.current?.setDriver(driver);
  }, [driver, step]);

  useEffect(() => {
    view.current?.setStage(stage);
  }, [stage, step]);

  useEffect(() => {
    view.current?.setTravel(travel);
  }, [travel, step]);

  // the lens is told as its numbers, so a page that writes the same lens anew each time does not ask for a drawing
  const lensSignature = JSON.stringify(lens);
  useEffect(() => {
    view.current?.setLens(JSON.parse(lensSignature) as Lens | null);
  }, [lensSignature, step]);

  // after the picture, the guests and the lens are set: the shaders of all of them are made ahead before the next drawing
  useEffect(() => {
    if (warm) view.current?.prepare(waits);
  }, [warm, waits, signature, guests, lensSignature, step]);

  // the canvas is reached by the Tab key, so its keys can be pressed; the text it points to tells a reader of the screen which they are
  return <canvas ref={canvas} role="img" aria-label={label} aria-describedby={describedBy} tabIndex={0} />;
}
