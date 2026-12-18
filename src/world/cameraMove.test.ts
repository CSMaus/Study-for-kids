import { describe, expect, it } from "vitest";
import {
  CAMERA_FLOOR,
  EDGE_MARGIN,
  KEY_TURN,
  TAP_PIXELS,
  TOOLS_SLOT,
  actionOf,
  applyCommand,
  clampPose,
  commandOf,
  gestureAt,
  groundAt,
  keysReach,
  orbitPose,
  panPose,
  stepPose,
  zoomPose,
  type Gesture,
  type Pose,
  type Size,
} from "./cameraMove";
import { CAMERA_NAMES, TOOLS_BAND, cameraFor, screenOf, toolsReserve } from "./cameras";
import { PLATFORM_HALF } from "./layout";
import { makeRng } from "./rng";
import { GROUND_TOP, type Vec3 } from "./vocabulary";

/**
 * the moves of the camera, which has gestures and no modes: moving the world along the ground (the right button, two
 * fingers), which keeps the angle and the height and keeps the point that was taken under the pointer; turning, which keeps
 * what the camera looks at; the borders none of them crosses; the keys; and a tap, which the gestures leave alone.
 */

const SIZES: readonly Size[] = [
  { w: 390, h: 350 },
  { w: 390, h: 700 },
  { w: 760, h: 780 },
  { w: 1200, h: 800 },
];
const REACH = PLATFORM_HALF - EDGE_MARGIN;
const SEEDS = 1000;

const home = (i: number): { pose: Pose; size: Size } => {
  const size = SIZES[i % SIZES.length];
  const pose = cameraFor(CAMERA_NAMES[Math.floor(i / SIZES.length) % CAMERA_NAMES.length], size.w / size.h);
  return { pose: { position: pose.position, target: pose.target }, size };
};
const gap = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const near = (a: Vec3, b: Vec3, tolerance: number) => expect(Math.hypot(...gap(a, b))).toBeLessThanOrEqual(tolerance);
/** a point of the picture that lies on the ground, below the horizon of every camera */
const onGround = (rng: () => number, size: Size) => ({ x: rng() * size.w, y: size.h * (0.55 + rng() * 0.4) });

describe("Moving the world", () => {
  it("keeps the angle and the height of the camera: only its place changes, on 1000 seeds", () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const rng = makeRng(seed);
      const { pose, size } = home(seed);
      const start = onGround(rng, size);
      const grab = groundAt(pose, size, start) as Vec3;
      const moved = panPose(pose, size, grab, onGround(rng, size));
      near(gap(moved.position, moved.target), gap(pose.position, pose.target), 1e-9);
      expect(moved.position[1]).toBeCloseTo(pose.position[1], 9);
      expect(moved.target[1]).toBeCloseTo(pose.target[1], 9);
    }
  });

  it("keeps the point that was taken under the finger, to within half a block, on 1000 seeds", () => {
    let measured = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const rng = makeRng(seed);
      const { pose, size } = home(seed);
      const start = onGround(rng, size);
      const grab = groundAt(pose, size, start) as Vec3;
      // a drag that is a share of the picture, which the platform's borders may or may not leave whole
      const end = { x: start.x + (rng() - 0.5) * size.w * 0.4, y: start.y + (rng() - 0.5) * size.h * 0.2 };
      const moved = panPose(pose, size, grab, end);
      if (Math.abs(moved.target[0]) >= REACH - 1e-9 || Math.abs(moved.target[2]) >= REACH - 1e-9) continue;
      const under = groundAt(moved, size, end);
      if (!under) continue;
      measured++;
      near(under, grab, 0.5);
    }
    expect(measured).toBeGreaterThan(SEEDS * 0.5);
  });

  it("holds the point under the finger through a drag of many frames, each moving the world by the finger's last step", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = makeRng(seed);
      const { pose: first, size } = home(seed);
      const start = onGround(rng, size);
      const grab = groundAt(first, size, start) as Vec3;
      let pose = first;
      let finger = start;
      for (let frame = 0; frame < 20; frame++) {
        finger = { x: Math.min(size.w, Math.max(0, finger.x + (rng() - 0.5) * 30)), y: Math.min(size.h, Math.max(size.h * 0.6, finger.y + (rng() - 0.5) * 30)) };
        pose = panPose(pose, size, grab, finger);
      }
      if (Math.abs(pose.target[0]) >= REACH - 1e-9 || Math.abs(pose.target[2]) >= REACH - 1e-9) continue;
      near(groundAt(pose, size, finger) as Vec3, grab, 0.5);
    }
  });

  it("does nothing when the finger is above the horizon, where there is no ground", () => {
    const { pose, size } = home(0);
    const grab = groundAt(pose, size, { x: 100, y: size.h * 0.9 }) as Vec3;
    expect(panPose(pose, size, grab, { x: 100, y: 0 })).toBe(pose);
  });
});

describe("Turning the camera", () => {
  it("keeps what the camera looks at, its distance and its height, on 1000 seeds", () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const rng = makeRng(seed);
      const { pose } = home(seed);
      const turned = orbitPose(pose, (rng() - 0.5) * Math.PI * 4);
      expect(turned.target).toEqual(pose.target);
      expect(turned.position[1]).toBeCloseTo(pose.position[1], 9);
      expect(Math.hypot(...gap(turned.position, turned.target))).toBeCloseTo(Math.hypot(...gap(pose.position, pose.target)), 9);
    }
  });

  it("comes back to where it was after a whole turn", () => {
    const { pose } = home(3);
    near(orbitPose(orbitPose(pose, Math.PI), Math.PI).position, pose.position, 1e-9);
  });
});

describe("The borders of the camera", () => {
  it("keep what the camera looks at inside the platform with a margin, and the camera above the ground, through 1000 random gestures", () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const rng = makeRng(seed);
      const { pose: first, size } = home(seed);
      const least = Math.hypot(...gap(first.position, first.target)) * 0.35;
      const most = least * (2 / 0.35);
      let pose = first;
      for (let gesture = 0; gesture < 25; gesture++) {
        const pick = rng();
        if (pick < 0.5) {
          const grab = groundAt(pose, size, onGround(rng, size));
          // a drag of any length, the whole picture and more
          if (grab) pose = panPose(pose, size, grab, { x: (rng() - 0.5) * size.w * 3, y: size.h * (0.55 + rng() * 0.45) });
        } else if (pick < 0.7) pose = orbitPose(pose, (rng() - 0.5) * 6);
        else if (pick < 0.85) pose = zoomPose(pose, 0.3 + rng() * 3, least, most);
        else pose = stepPose(pose, Math.round(rng() * 2 - 1), Math.round(rng() * 2 - 1));
        expect(Math.abs(pose.target[0])).toBeLessThanOrEqual(REACH + 1e-9);
        expect(Math.abs(pose.target[2])).toBeLessThanOrEqual(REACH + 1e-9);
        expect(pose.position[1]).toBeGreaterThanOrEqual(GROUND_TOP + CAMERA_FLOOR - 1e-9);
      }
    }
  });

  it("pull a target that stands outside back in, and lift a camera that stands under the floor, taking the other end along", () => {
    const out = clampPose({ position: [REACH + 10, 5, 0], target: [REACH + 8, 3, 2] });
    expect(out.target[0]).toBeCloseTo(REACH, 9);
    expect(out.position[0] - out.target[0]).toBeCloseTo(2, 9);
    const low = clampPose({ position: [0, 0, 5], target: [0, -1, 0] });
    expect(low.position[1]).toBeCloseTo(GROUND_TOP + CAMERA_FLOOR, 9);
    expect(low.position[1] - low.target[1]).toBeCloseTo(1, 9);
  });

  it("leave a pose that is inside as it is", () => {
    const { pose } = home(5);
    expect(clampPose(pose)).toBe(pose);
  });

  it("have a margin of several blocks", () => {
    expect(EDGE_MARGIN).toBeGreaterThanOrEqual(3);
  });
});

describe("A tap and a gesture", () => {
  const gestureOf = (start: { x: number; y: number }, pose: Pose, size: Size): Gesture => ({ start, grab: groundAt(pose, size, start), active: false });

  it("is a tap while the pointer has moved less than the tap's few pixels, and leaves the camera where it was, on 1000 seeds", () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const rng = makeRng(seed);
      const { pose, size } = home(seed);
      const start = onGround(rng, size);
      const angle = rng() * Math.PI * 2;
      const reach = rng() * (TAP_PIXELS - 0.01);
      const now = { x: start.x + Math.cos(angle) * reach, y: start.y + Math.sin(angle) * reach };
      const result = gestureAt(gestureOf(start, pose, size), pose, size, now);
      expect(result.tap).toBe(true);
      expect(result.pose).toBe(pose);
    }
  });

  it("is no tap once it has moved the tap's few pixels, and moves the world so the point taken stays under the pointer", () => {
    const { pose, size } = home(1);
    const start = { x: 200, y: size.h * 0.8 };
    const now = { x: start.x + TAP_PIXELS, y: start.y };
    const moved = gestureAt(gestureOf(start, pose, size), pose, size, now);
    expect(moved.tap).toBe(false);
    expect(moved.pose).not.toBe(pose);
    near(groundAt(moved.pose, size, now) as Vec3, gestureOf(start, pose, size).grab as Vec3, 0.01);
  });

  it("stays a gesture when the pointer comes back to where it began", () => {
    const { pose, size } = home(1);
    const start = { x: 200, y: size.h * 0.8 };
    const far = gestureAt(gestureOf(start, pose, size), pose, size, { x: 260, y: start.y });
    const back = gestureAt({ ...gestureOf(start, pose, size), active: far.active }, far.pose, size, start);
    expect(back.tap).toBe(false);
    near(groundAt(back.pose, size, start) as Vec3, gestureOf(start, pose, size).grab as Vec3, 0.01);
  });
});

describe("What a press does to the camera", () => {
  it("lets the left button of a mouse turn, the right button move the world, and no other button do anything", () => {
    expect(actionOf("mouse", 0, 1)).toBe("turn");
    expect(actionOf("mouse", 2, 1)).toBe("move");
    expect(actionOf("mouse", 1, 1)).toBeNull();
    expect(actionOf("mouse", 3, 1)).toBeNull();
  });

  it("lets one finger turn, two fingers move the world, and three do nothing", () => {
    for (const kind of ["touch", "pen"]) {
      expect(actionOf(kind, 0, 1)).toBe("turn");
      expect(actionOf(kind, 0, 2)).toBe("move");
      expect(actionOf(kind, 0, 3)).toBeNull();
    }
  });
});

describe("The keys of the camera", () => {
  const key = (k: string, code = "") => commandOf({ key: k, code });

  it("move with the arrows, turn with Q and E, come nearer with plus and farther with minus, with no key for a mode", () => {
    expect(key("ArrowUp")).toEqual({ kind: "move", forward: 1, right: 0 });
    expect(key("ArrowDown")).toEqual({ kind: "move", forward: -1, right: 0 });
    expect(key("ArrowLeft")).toEqual({ kind: "move", forward: 0, right: -1 });
    expect(key("ArrowRight")).toEqual({ kind: "move", forward: 0, right: 1 });
    expect(key("q")).toEqual({ kind: "turn", angle: -KEY_TURN });
    expect(key("E")).toEqual({ kind: "turn", angle: KEY_TURN });
    expect(key("+")).toMatchObject({ kind: "zoom" });
    expect((key("+") as { factor: number }).factor).toBeLessThan(1);
    expect((key("-") as { factor: number }).factor).toBeGreaterThan(1);
    expect(key("1")).toBeNull();
    expect(key("2")).toBeNull();
  });

  it("are known by their place on the keyboard, so they work with a Russian layout too", () => {
    expect(key("й", "KeyQ")).toEqual({ kind: "turn", angle: -KEY_TURN });
    expect(key("у", "KeyE")).toEqual({ kind: "turn", angle: KEY_TURN });
    expect(key("Add", "NumpadAdd")).toMatchObject({ kind: "zoom" });
    expect(key("Subtract", "NumpadSubtract")).toMatchObject({ kind: "zoom" });
  });

  it("give nothing with control, command or alt held, and nothing for any other key", () => {
    expect(commandOf({ key: "+", ctrlKey: true })).toBeNull();
    expect(commandOf({ key: "=", metaKey: true })).toBeNull();
    expect(commandOf({ key: "q", altKey: true })).toBeNull();
    for (const other of ["a", "Enter", " ", "Tab", "3", "Escape"]) expect(key(other)).toBeNull();
  });

  it("change the pose as they say: the arrows slide it on the ground, Q and E turn it, plus and minus change the distance", () => {
    const { pose } = home(2);
    const up = applyCommand(pose, { kind: "move", forward: 1, right: 0 }, 1, 100);
    expect(up.position[1]).toBeCloseTo(pose.position[1], 9);
    expect(up.target[1]).toBeCloseTo(pose.target[1], 9);
    expect(Math.hypot(up.position[0] - pose.position[0], up.position[2] - pose.position[2])).toBeGreaterThan(0.1);
    const turned = applyCommand(pose, { kind: "turn", angle: KEY_TURN }, 1, 100);
    expect(turned.target).toEqual(pose.target);
    expect(turned.position).not.toEqual(pose.position);
    const distance = (p: Pose) => Math.hypot(...gap(p.position, p.target));
    expect(distance(applyCommand(pose, { kind: "zoom", factor: 0.5 }, 1, 100))).toBeLessThan(distance(pose));
    expect(distance(applyCommand(pose, { kind: "zoom", factor: 2 }, 1, 100))).toBeGreaterThan(distance(pose));
    expect(distance(applyCommand(pose, { kind: "zoom", factor: 0.0001 }, distance(pose) * 0.5, 100))).toBeCloseTo(distance(pose) * 0.5, 9);
  });

  it("reach the camera only when the focus is on the world or its panel of tools, never on the field of an answer or a button of the task", () => {
    document.body.innerHTML = `
      <div data-slot="stage-world"><canvas id="world"></canvas>
        <div data-slot="${TOOLS_SLOT}"><button id="tool"><span id="icon"></span></button></div>
        <button id="label" data-slot="stage-label"></button></div>
      <section data-slot="task"><input id="answer" /><button id="next"></button></section>`;
    const at = (id: string) => document.getElementById(id) as HTMLElement;
    const world = at("world");
    expect(keysReach(world, world)).toBe(true);
    expect(keysReach(at("tool"), world)).toBe(true);
    expect(keysReach(at("icon"), world)).toBe(true);
    expect(keysReach(at("answer"), world)).toBe(false);
    expect(keysReach(at("next"), world)).toBe(false);
    expect(keysReach(at("label"), world)).toBe(false);
    expect(keysReach(null, world)).toBe(false);
    expect(keysReach(document, world)).toBe(false);
    document.body.innerHTML = "";
  });
});

describe("The room the panel of tools takes", () => {
  it("is kept clear by the camera of the lesson and of the house, on a wide page along the bottom and on a narrow one down the right edge", () => {
    for (const name of ["lesson", "house"] as const) {
      for (const [w, h, narrow] of [[390, 350, true], [760, 780, false], [1200, 800, false]] as const) {
        const reserve = toolsReserve(name, w, h, narrow);
        const aspect = w / h;
        const bare = cameraFor(name, aspect);
        const made = cameraFor(name, aspect, null, reserve);
        // it is no nearer than the bare one, and the boxes it keeps lie clear of the band
        expect(made.distance, `${name} ${w}`).toBeGreaterThanOrEqual(bare.distance - 1e-9);
        const screen = screenOf(made, w, h);
        const keep = name === "lesson" ? [-5.5, 5.5] : [-3.5, 3.5];
        for (const x of keep) {
          for (const y of [0.5, 2]) {
            for (const z of [-0.5, 4.5]) {
              const spot = screen([x, y, z]);
              if (name === "house" || !spot) continue;
              if (narrow) expect(spot.x, `${name} ${w}`).toBeLessThanOrEqual(w - TOOLS_BAND + 1e-6);
              else expect(spot.y, `${name} ${w}`).toBeLessThanOrEqual(h - TOOLS_BAND + 1e-6);
            }
          }
        }
      }
    }
  });

  it("is none for the cameras that hold no task, and none before the page has a size", () => {
    for (const name of ["village", "sandbox"] as const) expect(toolsReserve(name, 390, 350, true)).toEqual({ left: 0, right: 0, top: 0, bottom: 0 });
    expect(toolsReserve("lesson", 0, 0, false)).toEqual({ left: 0, right: 0, top: 0, bottom: 0 });
  });
});
