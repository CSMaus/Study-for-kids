import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { Library } from "../kit/library";
import { OUTSIDE_VIEW } from "../kit/outlook";
import { createSurround } from "../surround/surround";
import { createMapShooter } from "./mapshot";

/**
 * the picture of the small map leaves out what is seen behind the glass of the windows, as it leaves out the hero: from above, the world far outside would lie over the ground round the room,
 * and it is the heaviest thing of a room to draw. both are shown again after the picture.
 */

describe("The picture of the small map", () => {
  it("draws the room without the views of its windows and without the hero, and shows them again after", () => {
    const g = globalThis as unknown as { ImageData?: unknown };
    g.ImageData ??= class {
      readonly data: Uint8ClampedArray;
      constructor(
        readonly width: number,
        readonly height: number,
      ) {
        this.data = new Uint8ClampedArray(width * height * 4);
      }
    };
    const lib = new Library();
    const surround = createSurround(lib);
    const scene = new THREE.Scene();
    const grid = { w: 30, h: 24 };
    scene.add(surround.outlook.view({ axis: "z", pos: grid.h / 2, dir: -1, centre: 0, sill: 1, size: [2, 9], shift: 0, faces: "s", room: "vestibule", grid }, [[-1, 0], [-1, 9], [1, 9], [1, 0]]));
    const hero = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    scene.add(hero);
    const views: THREE.Object3D[] = [];
    scene.traverse((o) => void (o.userData[OUTSIDE_VIEW] === true && views.push(o)));
    expect(views).toHaveLength(1);
    let drawnWith: boolean[] = [];
    const renderer = {
      outputColorSpace: THREE.SRGBColorSpace,
      getClearAlpha: () => 1,
      setClearAlpha: () => {},
      getRenderTarget: () => null,
      setRenderTarget: () => {},
      render: () => void (drawnWith = [...views.map((v) => v.visible), hero.visible]),
      readRenderTargetPixels: () => {},
    } as unknown as THREE.WebGLRenderer;
    const map = createMapShooter();
    const probe = map.probe as THREE.Mesh;
    probe.onBeforeRender(renderer, scene, new THREE.PerspectiveCamera(), probe.geometry, probe.material as THREE.Material, null as never);
    expect(map.take({ x: 0, y: 3, z: 0 }, 16, [hero])).toBe(true);
    expect(drawnWith).toEqual([false, false]);
    expect(views.every((v) => v.visible) && hero.visible).toBe(true);
    map.dispose();
    surround.dispose();
    lib.dispose();
  });
});
