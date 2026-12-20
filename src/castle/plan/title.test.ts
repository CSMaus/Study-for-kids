import { describe, expect, it } from "vitest";
import { blurOf } from "@/world/lens";
import { inWorld } from "../outer/castle/focus";
import { PLAN } from "./plan";
import { seriesOf, startOf } from "./series";
import { swayAt, TITLE, TITLE_DRAGON, TITLE_LENS, TITLE_PARTS, titleDragonBox, titlePose, titleSpot, type TitleFrame } from "./title";

/** windows of the start screen: the size, and the strip clear above the book (the book is 540 high in a wide window and stands lower in a narrow one) */
const WINDOWS: readonly TitleFrame[] = [
  { width: 480, height: 800, clear: 122 },
  { width: 480, height: 800, clear: 174 },
  { width: 768, height: 1024, clear: 242 },
  { width: 1280, height: 800, clear: 130 },
  { width: 1600, height: 900, clear: 180 },
  { width: 1920, height: 1080, clear: 270 },
];
const name = (w: TitleFrame) => `${w.width}x${w.height}`;

describe("The castle of the title picture", () => {
  it("is the castle built whole: every part that the whole series of the view builds, the dragon's among them", () => {
    const items = seriesOf(PLAN);
    const done = startOf(items, items.length);
    expect([...TITLE_PARTS].sort()).toEqual([...done.built, ...done.annexes].sort());
    expect(TITLE_PARTS).toContain("dragon");
    expect(done.dragonAt).toBe("nest");
  });
});

describe("The camera of the title picture", () => {
  it("puts the dragon in the middle of the window from side to side and in the middle of the strip above the book", () => {
    for (const window of WINDOWS) {
      const spot = titleSpot(TITLE_DRAGON, titlePose(window), window);
      expect(spot.x, name(window)).toBeCloseTo(window.width / 2, 3);
      expect(spot.y, name(window)).toBeCloseTo(window.clear / 2, 3);
    }
  });

  it("keeps the whole dragon in the window and above the book, in a narrow window and in a wide one", () => {
    for (const window of WINDOWS) {
      const pose = titlePose(window);
      for (const corner of titleDragonBox()) {
        const spot = titleSpot(corner, pose, window);
        expect(spot.depth, name(window)).toBeGreaterThan(0);
        expect(spot.x, name(window)).toBeGreaterThan(0);
        expect(spot.x, name(window)).toBeLessThan(window.width);
        expect(spot.y, name(window)).toBeGreaterThan(0);
        expect(spot.y, name(window)).toBeLessThan(window.clear);
      }
    }
  });

  it("shows the dragon large enough to be seen: the box round it is a twelfth of the height of the window and more", () => {
    for (const window of WINDOWS) {
      const pose = titlePose(window);
      const ys = titleDragonBox().map((corner) => titleSpot(corner, pose, window).y);
      expect((Math.max(...ys) - Math.min(...ys)) / window.height, name(window)).toBeGreaterThan(1 / 12);
    }
  });

  it("stands outside the castle on the side of the gate, above the ground, between its nearest and its farthest", () => {
    for (const window of WINDOWS) {
      const { position } = titlePose(window);
      const distance = Math.hypot(position[0] - TITLE_DRAGON[0], position[1] - TITLE_DRAGON[1], position[2] - TITLE_DRAGON[2]);
      expect(distance, name(window)).toBeGreaterThanOrEqual(TITLE.nearest - 0.001);
      expect(distance, name(window)).toBeLessThanOrEqual(TITLE.farthest + 0.001);
      expect(position[1]).toBe(TITLE.eye);
      // south of the moat's outer edge
      expect(position[2], name(window)).toBeGreaterThan(inWorld([0, 0, 36])[2]);
    }
  });

  it("sways a little with the time and holds the dragon in its place while it sways; at the time 0 it has not swayed", () => {
    expect(swayAt(0)).toBe(0);
    const window = WINDOWS[3];
    const rest = titlePose(window);
    let moved = 0;
    for (let time = 0; time < TITLE.sway.seconds; time += 3) {
      const sway = swayAt(time);
      expect(Math.abs(sway)).toBeLessThanOrEqual(1);
      const pose = titlePose(window, sway);
      const spot = titleSpot(TITLE_DRAGON, pose, window);
      expect(spot.x).toBeCloseTo(window.width / 2, 3);
      expect(spot.y).toBeCloseTo(window.clear / 2, 3);
      moved = Math.max(moved, Math.hypot(pose.position[0] - rest.position[0], pose.position[2] - rest.position[2]));
    }
    // it does move, and never far
    expect(moved).toBeGreaterThan(1);
    expect(moved).toBeLessThan(8);
  });

  it("has an answer for a window that is not measured yet or has no strip above the book", () => {
    for (const window of [{ width: 0, height: 0, clear: 0 }, { width: 900, height: 500, clear: 15 }, { width: 1280, height: 800, clear: 0 }]) {
      const pose = titlePose(window);
      for (const n of [...pose.position, ...pose.target]) expect(Number.isFinite(n)).toBe(true);
    }
  });
});

describe("The lens of the title picture", () => {
  const window = WINDOWS[3];
  const pose = titlePose(window);
  const blur = (point: readonly [number, number, number]) => blurOf(titleSpot(point, pose, window).depth, titleSpot(TITLE_DRAGON, pose, window).depth, TITLE_LENS);

  it("keeps the dragon and the castle from the gate to the back wall sharp", () => {
    expect(blur(TITLE_DRAGON)).toBe(0);
    for (const at of [[0, 5, 12], [-18, 10, 12], [18, 10, 12], [0, 5, -12], [-18, 10, -12], [18, 10, -12]] as const) expect(blur(inWorld(at)), at.join()).toBe(0);
  });

  it("blurs the wood before the castle and the land behind it, the more the farther from the castle", () => {
    const wood = blur(inWorld([0, 2, 46]));
    const nearer = blur(inWorld([0, 2, 60]));
    expect(wood).toBeGreaterThan(0);
    expect(nearer).toBeGreaterThanOrEqual(wood);
    const behind = blur(inWorld([0, 2, -70]));
    const far = blur(inWorld([0, 2, -200]));
    expect(behind).toBeGreaterThan(0);
    expect(far).toBeGreaterThan(behind);
  });

  it("is a soft blur: at its widest a seventieth of the height of the picture, so the blocks stay blocks", () => {
    expect(TITLE_LENS.most).toBeLessThanOrEqual(1 / 70);
    expect(TITLE_LENS.most).toBeGreaterThan(0);
  });
});
