import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { MAP_ALWAYS, asSeenFromAbove } from "./topmap";

/** the one drawing of the picture from above sees the scene without the hero and with the near wall the camera hid, and leaves the scene as it was */

describe("The scene as the picture from above sees it", () => {
  it("hides what is left out and shows a wall the camera hid, for the drawing only", () => {
    const root = new THREE.Group();
    const hero = new THREE.Group();
    const wall = new THREE.Group();
    wall.userData[MAP_ALWAYS] = true;
    wall.visible = false;
    const gone = new THREE.Group();
    gone.visible = false;
    root.add(hero, wall, gone);
    const during = asSeenFromAbove(root, [hero], () => [hero.visible, wall.visible, gone.visible]);
    expect(during).toEqual([false, true, false]);
    expect([hero.visible, wall.visible, gone.visible]).toEqual([true, false, false]);
  });

  it("puts the scene back as it was when the drawing fails", () => {
    const root = new THREE.Group();
    const hero = new THREE.Group();
    root.add(hero);
    expect(() =>
      asSeenFromAbove(root, [hero], () => {
        throw new Error("the drawing failed");
      }),
    ).toThrow();
    expect(hero.visible).toBe(true);
  });
});
