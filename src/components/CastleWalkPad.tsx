import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { Button } from "@kit/index";
import { WalkPad } from "@kit/components/walk-pad";
import { lineText } from "@/explain/texts";
import type { Controls } from "@/castle/walk/driver";
import { TAP_PIXELS } from "@/world/cameraMove";

/**
 * the controls of the walk through the castle. `CastleWalkSurface` lies over the picture: it hears the keys when it has the focus (W, A, S, D or the arrows walk, Q and E turn, Space or Escape
 * stands up), takes the look from a mouse dragged with the left button or a finger dragged anywhere that is not the circle, and says where a short press fell; `CastleWalkStick` is the circle under the
 * left thumb; `CastleWalkFog` is the screen of a door; `CastleWalkSay` the line over the picture. `CastleWalkPad` is the row of buttons of the panel: sit, stand, open. they write the numbers of a
 * `Control` that the walk's driver reads once a frame, and keep nothing of the walk. the words are the approved ones, `castle/walk`.
 */

const say = (id: string): string => lineText("castle/walk", id);

/** the keys that walk, by their place on the keyboard and not by the letter, so a Russian or Korean layout walks as well */
const AXES: Readonly<Record<string, readonly ["forward" | "right" | "turn", 1 | -1]>> = {
  KeyW: ["forward", 1],
  ArrowUp: ["forward", 1],
  KeyS: ["forward", -1],
  ArrowDown: ["forward", -1],
  KeyD: ["right", 1],
  ArrowRight: ["right", 1],
  KeyA: ["right", -1],
  ArrowLeft: ["right", -1],
  KeyE: ["turn", 1],
  KeyQ: ["turn", -1],
};
const STAND_KEYS: readonly string[] = ["Space", "Escape"];
/** how far into the circle the finger must be to walk, as a part of its radius */
const DEAD_ZONE = 0.15;

/** the controls of the line of the keys held: the sum of the keys on each axis */
function holdKeys(control: Controls, held: ReadonlySet<string>): void {
  const sum = { forward: 0, right: 0, turn: 0 };
  for (const code of held) {
    const axis = AXES[code];
    if (axis) sum[axis[0]] += axis[1];
  }
  control.keys(sum.forward, sum.right, sum.turn);
}

/** whether this screen is touched (a coarse pointer): the hint then speaks of the circle and the finger */
const touched = (): boolean => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true;

let hinted = false;

export type SurfaceProps = {
  control: Controls;
  /** a short press: where it fell on the picture, each from -1 (left, bottom) to 1 (right, top) */
  onTap: (nx: number, ny: number) => void;
  /** the walk is entered: the surface takes the focus */
  focused?: boolean;
  /** the name of the picture for a reader of the screen */
  label?: string;
  /** where a mouse is on the picture (each from -1 to 1), or null when it left it: for the light frame of what can be touched */
  onPointer?: (at: { nx: number; ny: number } | null) => void;
};

export function CastleWalkSurface({ control, onTap, focused = true, label, onPointer }: SurfaceProps) {
  const ref = useRef<HTMLDivElement>(null);
  const held = useRef(new Set<string>());
  const press = useRef<{ id: number; x: number; y: number; from: { x: number; y: number }; far: boolean } | null>(null);
  const [hint, setHint] = useState(!hinted);

  useEffect(() => {
    if (focused) ref.current?.focus({ preventScroll: true });
  }, [focused]);

  const used = () => {
    hinted = true;
    setHint(false);
  };
  const down = (e: KeyboardEvent) => {
    if (STAND_KEYS.includes(e.code)) {
      control.stand();
      e.preventDefault();
    } else if (AXES[e.code] && !e.ctrlKey && !e.metaKey && !e.altKey) {
      held.current.add(e.code);
      holdKeys(control, held.current);
      e.preventDefault();
    } else return;
    used();
  };
  const up = (e: KeyboardEvent) => {
    held.current.delete(e.code);
    holdKeys(control, held.current);
  };
  const lose = () => {
    held.current.clear();
    holdKeys(control, held.current);
  };

  const pressDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: { x: e.clientX, y: e.clientY }, far: false };
    ref.current?.focus({ preventScroll: true });
    used();
  };
  const where = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    onPointer?.({ nx: ((e.clientX - box.left) / box.width) * 2 - 1, ny: 1 - ((e.clientY - box.top) / box.height) * 2 });
  };
  const pressMove = (e: PointerEvent<HTMLDivElement>) => {
    where(e);
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    control.look(e.clientX - p.x, e.clientY - p.y);
    p.x = e.clientX;
    p.y = e.clientY;
    if (Math.hypot(e.clientX - p.from.x, e.clientY - p.from.y) >= TAP_PIXELS) p.far = true;
  };
  const pressUp = (e: PointerEvent<HTMLDivElement>) => {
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
        aria-label={label ?? say(touched() ? "walk.hint.touch" : "walk.hint.keys")}
        onKeyDown={down}
        onKeyUp={up}
        onBlur={lose}
        onPointerDown={pressDown}
        onPointerMove={pressMove}
        onPointerUp={pressUp}
        onPointerCancel={() => (press.current = null)}
        onPointerLeave={() => onPointer?.(null)}
        onContextMenu={(e) => e.preventDefault()}
      />
      {hint ? <WalkPad part="hint">{say(touched() ? "walk.hint.touch" : "walk.hint.keys")}</WalkPad> : null}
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
    const live = Math.hypot(x, y) >= DEAD_ZONE;
    control.stick(live ? -y : 0, live ? x : 0);
  };
  const release = () => {
    hold.current = null;
    setAt([0, 0]);
    control.stick(0, 0);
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

/** the thin light frame on the thing that can be touched under the pointer; nothing when there is none */
export function CastleWalkMark({ mark }: { mark: { nx: number; ny: number; half: number; aspect: number } | null }) {
  if (!mark) return null;
  return <WalkPad part="mark" aria-hidden="true" x={mark.nx} y={mark.ny} half={mark.half} aspect={mark.aspect} />;
}

/** the screen of a door: thick while one goes through, clear after; at once with less motion */
export function CastleWalkFog({ thick, still }: { thick: boolean; still: boolean }) {
  return <WalkPad part="fog" state={thick ? "thick" : "clear"} still={still} aria-hidden="true" />;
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
};

/** the row of buttons of the panel: stand up when sitting, else sit when a seat is near, and open when a chest is near; each at least a finger wide */
export function CastleWalkPad({ sitting, canSit, canOpen, onSit, onStand, onOpen }: PadProps) {
  return (
    <WalkPad part="pad">
      {sitting ? (
        <Button variant="outline" data-walk="stand" onClick={onStand}>
          {say("walk.stand")}
        </Button>
      ) : canSit ? (
        <Button variant="outline" data-walk="sit" onClick={onSit}>
          {say("walk.sit")}
        </Button>
      ) : null}
      {canOpen ? (
        <Button variant="outline" data-walk="open" onClick={onOpen}>
          {say("walk.open")}
        </Button>
      ) : null}
    </WalkPad>
  );
}
