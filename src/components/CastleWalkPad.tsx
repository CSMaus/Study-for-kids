import { useCallback, useEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { Button } from "@kit/index";
import { GameCover, GameKey, GamePrompt, GameText, GameTitle } from "@kit/components/game-menu";
import { WalkPad } from "@kit/components/walk-pad";
import { lineText } from "@/explain/texts";
import type { Controls } from "@/castle/walk/driver";
import type { WalkAct } from "@/castle/walk/WalkView";
import { ACTIONS, actionOfKey, axesOf, isEnabled, keyLabel, labelsOf } from "@/game/actions";
import { STICK_RUN } from "@/castle/walk/tuning";
import { isLocked, isTouch, lockPointer } from "@/lib/castleGame";
import { TAP_PIXELS } from "@/world/cameraMove";

/**
 * the controls of the walk through the castle. `CastleWalkSurface` lies over the picture: it hears the keys of the actions (src/game/actions.json: the keys that walk and turn, the key of
 * action) on the window, whatever element has the focus, so a button that was pressed never takes the keys away; it takes the look from a mouse that was taken (no button held), from a mouse
 * dragged with the left button or a finger dragged anywhere that is not the circle, and says where a short press fell; `CastleWalkStick` is the circle under the left thumb; `CastleWalkFog` is
 * the screen of a door; `CastleWalkSay` the line over the picture. `CastleWalkPad` is the row of buttons over the picture: sit, stand, open. they write the numbers of a `Control` that the walk's
 * driver reads once a frame, and keep nothing of the walk. the words are the approved ones, `castle/walk`.
 */

const say = (id: string, values?: Record<string, string>): string => lineText("castle/walk", id, values);

/** how far into the circle the finger must be to walk, as a part of its radius */
const DEAD_ZONE = 0.15;

/** the wheel: this much of its turn is one notch of the camera's distance, and no more than this many notches are taken from one turn; and this many pixels of two fingers are one notch */
const WHEEL_NOTCH = 120;
const WHEEL_MOST = 3;
const PINCH_NOTCH = 40;

/** the middle of the picture, where a mouse that was taken points */
const MIDDLE = { nx: 0, ny: 0 };

/** the letters of the keys that walk, as the screen shows them */
const walkKeys = (): string => {
  const move = ACTIONS.find((a) => a.id === "move");
  return move ? labelsOf(move).filter((label) => /^[A-Z]$/.test(label)).join(", ") : "";
};

/** whether a key was pressed in a place where text is typed or a value is set by the keys: the game leaves those keys alone */
const typing = (target: EventTarget | null): boolean => target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

let hinted = false;

export type SurfaceProps = {
  control: Controls;
  /** a short press: where it fell on the picture, each from -1 (left, bottom) to 1 (right, top) */
  onTap: (nx: number, ny: number) => void;
  /** the keys and the mouse lead the child now (the walk is not under a menu); true on a page that has no menu */
  active?: boolean;
  /** how much a move of the mouse or the finger turns the look: 1 is the walk's own measure */
  sensitivity?: number;
  /** the page has a game with its own Escape; with none, Escape stands the child up here */
  inGame?: boolean;
  /** the key of action was pressed */
  onAct?: () => void;
  /** the key that changes the view was pressed */
  onView?: () => void;
  /** the name of the picture for a reader of the screen */
  label?: string;
  /** where a mouse is on the picture (each from -1 to 1), or null when it left it: for the light frame of what can be touched */
  onPointer?: (at: { nx: number; ny: number } | null) => void;
};

export function CastleWalkSurface({ control, onTap, active = true, sensitivity = 1, inGame = false, onAct, onView, label, onPointer }: SurfaceProps) {
  const ref = useRef<HTMLDivElement>(null);
  const press = useRef<{ id: number; x: number; y: number; from: { x: number; y: number }; far: boolean } | null>(null);
  const [hint, setHint] = useState(!hinted);
  const now = useRef({ control, sensitivity, onAct, onView, onPointer, inGame });
  /** the fingers that are down on the picture: two of them pinch (the camera comes nearer and goes farther), and the look stands meanwhile */
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  useEffect(() => {
    now.current = { control, sensitivity, onAct, onView, onPointer, inGame };
  });

  /* the wheel: the camera goes farther from the hero and comes nearer (heard here and not as a prop, so the page does not scroll under it) */
  useEffect(() => {
    const el = ref.current;
    if (!el || !active || !isEnabled("zoom")) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      now.current.control.zoom(Math.max(-WHEEL_MOST, Math.min(WHEEL_MOST, e.deltaY / WHEEL_NOTCH)));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [active]);

  const used = useCallback(() => {
    hinted = true;
    setHint(false);
  }, []);

  /* the keys: heard on the window while the child is led, so they do not depend on what has the focus */
  useEffect(() => {
    if (!active) return;
    const held = new Set<string>();
    const tell = () => {
      const sum = axesOf(held);
      now.current.control.keys(sum.forward, sum.right, sum.turn);
      now.current.control.run([...held].some((code) => actionOfKey(code)?.action.id === "run"), "key");
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const found = actionOfKey(e.code);
      if (found?.key.axis || found?.action.id === "run") {
        held.add(e.code);
        tell();
      } else if (found?.action.id === "jump") {
        if (!e.repeat) now.current.control.jump(true);
      } else if (found?.action.id === "view") {
        if (!e.repeat) now.current.onView?.();
      } else if (found?.action.id === "interact") {
        if (!e.repeat) now.current.onAct?.();
      } else if (e.code === "Escape" && !now.current.inGame) now.current.control.stand();
      else return;
      e.preventDefault();
      used();
    };
    const up = (e: KeyboardEvent) => {
      if (held.delete(e.code)) tell();
      if (actionOfKey(e.code)?.action.id === "jump") now.current.control.jump(false);
    };
    const lose = () => {
      held.clear();
      tell();
      now.current.control.jump(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", lose);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", lose);
      lose();
    };
  }, [active, used]);

  /* the mouse that was taken: it turns the look with no button held, and points at the middle of the picture */
  useEffect(() => {
    if (!active) return;
    const move = (e: MouseEvent) => {
      if (!isLocked()) return;
      now.current.control.look(e.movementX * now.current.sensitivity, e.movementY * now.current.sensitivity);
    };
    const change = () => now.current.onPointer?.(isLocked() ? MIDDLE : null);
    document.addEventListener("mousemove", move);
    document.addEventListener("pointerlockchange", change);
    if (isLocked()) change();
    return () => {
      document.removeEventListener("mousemove", move);
      document.removeEventListener("pointerlockchange", change);
    };
  }, [active]);

  const spread = (): number | null => {
    const [a, b] = [...fingers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : null;
  };
  const pressDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.pointerType !== "mouse") fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // a second finger: the two pinch, and the first is no longer a look nor a tap
    if (fingers.current.size > 1) {
      if (press.current) press.current.far = true;
      return;
    }
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: { x: e.clientX, y: e.clientY }, far: false };
    // a press on the picture takes the mouse again when it was let go (a browser gives it only to a press)
    // with the key that frees the mouse held (Alt, Option) the pointer stays free: it presses what is on the screen
    if (inGame && active && e.pointerType === "mouse" && !e.altKey) lockPointer();
    used();
  };
  const where = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    onPointer?.({ nx: ((e.clientX - box.left) / box.width) * 2 - 1, ny: 1 - ((e.clientY - box.top) / box.height) * 2 });
  };
  const pressMove = (e: PointerEvent<HTMLDivElement>) => {
    where(e);
    const finger = fingers.current.get(e.pointerId);
    if (finger && fingers.current.size > 1) {
      const before = spread();
      finger.x = e.clientX;
      finger.y = e.clientY;
      const after = spread();
      // fingers brought together bring the camera nearer
      if (before !== null && after !== null && isEnabled("zoom")) control.zoom((after - before) / PINCH_NOTCH);
      return;
    }
    if (finger) {
      finger.x = e.clientX;
      finger.y = e.clientY;
    }
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    control.look((e.clientX - p.x) * sensitivity, (e.clientY - p.y) * sensitivity);
    p.x = e.clientX;
    p.y = e.clientY;
    if (Math.hypot(e.clientX - p.from.x, e.clientY - p.from.y) >= TAP_PIXELS) p.far = true;
  };
  const pressUp = (e: PointerEvent<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId);
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    press.current = null;
    if (p.far) return;
    const box = e.currentTarget.getBoundingClientRect();
    onTap(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2);
  };

  return (
    <>
      <WalkPad
        part="surface"
        ref={ref as never}
        tabIndex={0}
        role="application"
        aria-label={label ?? (isTouch() ? say("walk.hint.touch") : say("walk.hint.keys", { keys: walkKeys() }))}
        onPointerDown={pressDown}
        onPointerMove={pressMove}
        onPointerUp={pressUp}
        onPointerCancel={(e) => {
          fingers.current.delete(e.pointerId);
          press.current = null;
        }}
        onPointerLeave={() => onPointer?.(null)}
        onContextMenu={(e) => e.preventDefault()}
      />
      {hint ? <WalkPad part="hint">{isTouch() ? say("walk.hint.touch") : say("walk.hint.keys", { keys: walkKeys() })}</WalkPad> : null}
    </>
  );
}

/** the circle under the left thumb: where the finger is in it is the walk, up is forward */
export function CastleWalkStick({ control }: { control: Controls }) {
  const ref = useRef<HTMLDivElement>(null);
  const hold = useRef<number | null>(null);
  const [at, setAt] = useState<readonly [number, number]>([0, 0]);

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const radius = box.width / 2;
    let x = (e.clientX - (box.left + radius)) / radius;
    let y = (e.clientY - (box.top + radius)) / radius;
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    setAt([x, y]);
    const push = Math.hypot(x, y);
    const live = push >= DEAD_ZONE;
    // pushed to its edge, the circle runs
    control.stick(live ? -y : 0, live ? x : 0);
    control.run(isEnabled("run") && push >= STICK_RUN, "stick");
  };
  const release = () => {
    hold.current = null;
    setAt([0, 0]);
    control.stick(0, 0);
    control.run(false, "stick");
  };

  return (
    <WalkPad
      part="stick"
      ref={ref as never}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        hold.current = e.pointerId;
        move(e);
      }}
      onPointerMove={(e) => hold.current === e.pointerId && move(e)}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <WalkPad part="knob" x={at[0]} y={at[1]} />
    </WalkPad>
  );
}

/** the button of the jump under the right thumb, on a screen that is touched: while it is held the hero jumps again as it lands; nothing when the game has no jump */
export function CastleWalkJump({ control }: { control: Controls }) {
  if (!isEnabled("jump")) return null;
  const up = () => control.jump(false);
  return (
    <WalkPad
      part="jump"
      role="button"
      tabIndex={-1}
      data-walk="jump"
      aria-label={lineText("castle/game", "action.jump")}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        control.jump(true);
      }}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {lineText("castle/game", "action.jump")}
    </WalkPad>
  );
}

/** the thin light frame on the thing that can be touched under the pointer; nothing when there is none */
export function CastleWalkMark({ mark }: { mark: { nx: number; ny: number; half: number; aspect: number } | null }) {
  if (!mark) return null;
  return <WalkPad part="mark" aria-hidden="true" x={mark.nx} y={mark.ny} half={mark.half} aspect={mark.aspect} />;
}

/** the screen of a door: thick while one goes through, clear after; at once with less motion */
export function CastleWalkFog({ thick, still }: { thick: boolean; still: boolean }) {
  return <WalkPad part="fog" state={thick ? "thick" : "clear"} still={still} aria-hidden="true" />;
}

/**
 * the screen of a long passage (the castle's entrance, the way to the dragon's tower and back): the dusk of the loading screen with its plate, the name of the game and "loading" on it, which
 * comes over the picture while the next place is brought and goes when it is there; at once with less motion
 */
export function CastleWalkCover({ shown, still }: { shown: boolean; still: boolean }) {
  return (
    <GameCover kind="passage" shown={shown} still={still} data-walk="cover" role="status" aria-hidden={!shown}>
      <div data-part="plate">
        <GameTitle size="large">{lineText("castle/game", "game.title")}</GameTitle>
        <GameText>{lineText("castle/game", "game.loading")}</GameText>
      </div>
    </GameCover>
  );
}

/**
 * the line of the key of action where it takes the hero on (at the castle's entrance, at the statuette of the dragon): the same line as at a sign on a post, with the key on it on a screen
 * with keys; a press on it does what the key does. nothing when there is no such way here
 */
export function CastleWalkGo({ id, keyed, onAct }: { id: string | null; keyed: boolean; onAct: () => void }) {
  if (!id) return null;
  return (
    <GamePrompt data-walk="go" data-go={id} keyLabel={keyed ? keyLabel("interact") : null} onClick={onAct}>
      {say(id)}
    </GamePrompt>
  );
}

/** the line over the picture, when there is one (the door is sealed) */
export function CastleWalkSay({ id }: { id: string | null }) {
  return id ? (
    <WalkPad part="say" role="status">
      {say(id)}
    </WalkPad>
  ) : null;
}

export type PadProps = {
  sitting: boolean;
  canSit: boolean;
  canOpen: boolean;
  onSit: () => void;
  onStand: () => void;
  onOpen: () => void;
  /** what the key of action does now: its button shows the key (on a screen with keys, in the game) */
  act?: WalkAct | null;
  /** the key is shown: the page has the game, and the screen has keys */
  keyed?: boolean;
};

/**
 * the row of buttons over the picture: stand up when sitting, else sit when a seat is near, and open when a chest is near; each at least a finger wide. the button that the key of action
 * presses now shows the key, by its name in the list of actions.
 */
export function CastleWalkPad({ sitting, canSit, canOpen, onSit, onStand, onOpen, act = null, keyed = false }: PadProps) {
  const label = keyed ? keyLabel("interact") : null;
  const cap = (what: WalkAct) => (label && act === what ? <GameKey>{label}</GameKey> : null);
  return (
    <WalkPad part="pad">
      {sitting ? (
        <Button variant="outline" data-walk="stand" onClick={onStand}>
          {cap("stand")}
          {say("walk.stand")}
        </Button>
      ) : canSit ? (
        <Button variant="outline" data-walk="sit" onClick={onSit}>
          {cap("sit")}
          {say("walk.sit")}
        </Button>
      ) : null}
      {canOpen ? (
        <Button variant="outline" data-walk="open" onClick={onOpen}>
          {cap("open")}
          {say("walk.open")}
        </Button>
      ) : null}
    </WalkPad>
  );
}
