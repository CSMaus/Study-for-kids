import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { room as bedroom } from "../rooms/bedroom";
import { VIEW_NAMES } from "../types";
import { Library } from "./library";
import { createRoomStage } from "./roomStage";

/** the stage of a room is the world's stage (world/guest.ts): its scene and camera, drawn by the world's one loop; it starts no loop and draws nothing itself */

const make = () => {
  const lib = new Library();
  const stage = createRoomStage(lib);
  return { lib, stage };
};
const tick = (o: Partial<{ time: number; dt: number; still: boolean; night: number }> = {}) => ({ time: 0, dt: 0.016, still: false, night: 0, ...o });

describe("The stage of a room", () => {
  it("is the stage the world draws: a scene, a camera, a density of at most 1.5, colours as they are written", () => {
    const { lib, stage } = make();
    expect(stage.scene).toBeInstanceOf(THREE.Scene);
    expect(stage.camera).toBeInstanceOf(THREE.PerspectiveCamera);
    expect(stage.pixelRatioMax).toBeLessThanOrEqual(1.5);
    expect(stage.raw).toBe(true);
    stage.dispose();
    lib.dispose();
  });

  it("shows a room, with its camera at the main view, and goes to each view of the fly-round at once", () => {
    const { lib, stage } = make();
    const scene = stage.show(bedroom);
    expect(stage.scene.children).toContain(scene.root);
    for (const name of VIEW_NAMES) {
      stage.goTo(name, false);
      const v = bedroom.data.views[name];
      expect(stage.camera.position.toArray(), name).toEqual([...v.position]);
    }
    stage.dispose();
    lib.dispose();
  });

  it("flies to a view in under a second and arrives, and stands still when the story stands", () => {
    const { lib, stage } = make();
    stage.show(bedroom);
    stage.goTo("top", true);
    for (let i = 0; i < 80; i++) stage.advance(tick({ dt: 0.016 }));
    expect(stage.camera.position.y).toBeCloseTo(bedroom.data.views.top.position[1], 1);
    stage.goTo("main", true);
    stage.advance(tick({ still: true }));
    expect(stage.camera.position.toArray()).toEqual([...bedroom.data.views.main.position]);
    expect(stage.advance(tick({ still: true }))).toBe(false);
    expect(stage.advance(tick())).toBe(true);
    stage.dispose();
    lib.dispose();
  });

  it("makes the evening from the night the world gives: the ambient light dims, the moon comes, the background darkens", () => {
    const { lib, stage } = make();
    stage.show(bedroom);
    stage.advance(tick({ night: 0 }));
    const lights = () => stage.scene.children.filter((o) => (o as THREE.Light).isLight) as THREE.Light[];
    const day = lights().map((l) => l.intensity);
    const bg = (stage.scene.background as THREE.Color).getHex();
    stage.advance(tick({ night: 1 }));
    const eve = lights().map((l) => l.intensity);
    expect(eve[0]).toBeLessThan(day[0]);
    expect(eve[2]).toBeGreaterThan(day[2]);
    expect((stage.scene.background as THREE.Color).getHex()).not.toBe(bg);
    stage.dispose();
    lib.dispose();
  });

  it("gives a room its layers, and opens its chest and lets its mark go when the set is shown", () => {
    const { lib, stage } = make();
    const scene = stage.show(bedroom);
    stage.setLayers({ always: true, set: false, finds: false });
    stage.advance(tick());
    const bare = scene.draws();
    stage.setLayers({ always: true, set: true, finds: true }, true);
    for (let i = 0; i < 120; i++) stage.advance(tick({ time: i * 0.016 }));
    expect(scene.draws()).toBeGreaterThan(bare);
    stage.dispose();
    lib.dispose();
  });

  it("hides a wall when the camera is beyond it and shows it again in a walk", () => {
    const { lib, stage } = make();
    const scene = stage.show(bedroom);
    stage.goTo("main", false);
    stage.advance(tick());
    const beyond = scene.draws();
    stage.setCut(false);
    stage.advance(tick());
    expect(scene.draws()).toBeGreaterThan(beyond);
    stage.dispose();
    lib.dispose();
  });

  it("listens to a canvas when it is given one, and lets go of it", () => {
    const { lib, stage } = make();
    stage.show(bedroom);
    const canvas = document.createElement("canvas");
    let asked = 0;
    stage.attach(canvas, () => asked++);
    stage.setSpin(true);
    expect(asked).toBeGreaterThan(0);
    stage.detach();
    stage.dispose();
    lib.dispose();
  });
});
