import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Library } from "./kit/library";
import { skyOutlook } from "./kit/outlook";
import { realizeRoom } from "./kit/realize";
import { builtRooms, loadRoom } from "./rooms/registry";

/**
 * the point lights of a place (docs/story-pack-k2-cas/90-ACCEPTANCE.md, section 7: not more than four a place, as in the prototype after the greenhouse was mended): counted in the drawn scene of
 * each room with all three layers shown, as the child sees it when everything is open; the lights that are switched off do not count.
 */
const MOST = 4;

describe("The point lights of the castle's rooms", () => {
  it.each(builtRooms().map(String))("%s has at most four that shine at once, all layers shown", async (id) => {
    const module = await loadRoom(id as Parameters<typeof loadRoom>[0]);
    const lib = new Library();
    const scene = realizeRoom(module, lib, skyOutlook(lib));
    scene.setLayers({ always: true, set: true, finds: true });
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 10, 20);
    scene.update({ time: 1, dt: 0.016, still: false, night: 0 }, camera);
    let shining = 0;
    scene.root.traverse((o) => {
      let on = (o as THREE.PointLight).isPointLight === true && (o as THREE.PointLight).intensity > 0;
      for (let p: THREE.Object3D | null = o; p && on; p = p.parent) if (!p.visible) on = false;
      if (on) shining++;
    });
    scene.dispose();
    lib.dispose();
    expect(shining, id).toBeLessThanOrEqual(MOST);
  });
});
