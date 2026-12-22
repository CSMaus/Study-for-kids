import * as THREE from "three";
import { OUTSIDE_VIEW } from "../kit/outlook";

/**
 * the picture of the small map (docs/story-pack-k2-cas-fix/30-GAME-SCREEN.md, section 4): the very scene the walk shows (the world outside, or a room), drawn from straight above into a small
 * picture of its own and copied to the canvas of the page. it is a picture of the scene and not a scheme: the floor, the carpets, the furniture, the doors are what the builders made.
 *
 * what is above the head (a ceiling, a roof, a vault, the crown of a tower) is not in it: the camera looks down from a little over the head of the hero, and what is higher is behind it.
 * a wall cut so shows no top, so the ground of the picture is left clear where there is no floor, and the page's dark glass is seen there: the walls and the outside of a room are dark.
 *
 * it draws with the renderer of the page and starts no loop: the walk asks for a picture between two frames of the world (never inside the drawing of one), and only now and then
 * (minimap.ts, `isStale`). the renderer and the scene are learned from a mark that is in the scene shown: the world gives a guest neither, and a room's scene is the stage's.
 */

/** the side of the picture in points; the round window shows the middle half of it */
export const MAP_PIXELS = 512;
/** how far down from the cut the camera sees */
const MAP_DEPTH = 120;
/** the haze of the world is for the walker's eye: for the picture from above it is put far away */
const HAZE_AWAY = 1e7;
const BYTES = 4;
/** the mark is one triangle of no size: three points of three numbers */
const POINTS = 3;

export type MapShooter = {
  /** the mark by which the renderer and the scene are learned: it is put into the scene that is shown */
  probe: THREE.Object3D;
  /** the canvas of the page the picture is copied to (the last picture is copied to a canvas that comes later) */
  attach(canvas: HTMLCanvasElement | null): void;
  /** the scene shown is another: none is known until the mark is drawn in it */
  forget(): void;
  /** the renderer and the scene the mark was last drawn with, or nulls */
  seen(): { renderer: THREE.WebGLRenderer | null; scene: THREE.Scene | null };
  /**
   * a picture of the square of ground round a point, `half` to each side, with all that is above `y` left out and the things named not drawn; false when it cannot be taken now (the scene is
   * not known yet, or the picture before is still on its way). the picture is drawn at once and its pixels come back from the screen later, without the page waiting for them: `done` is called
   * when it is on the canvas (never when the scene was forgotten in the meantime)
   */
  take(at: { x: number; y: number; z: number }, half: number, hidden: readonly THREE.Object3D[], done?: () => void): boolean;
  dispose(): void;
};

export function createMapShooter(): MapShooter {
  const seen: { renderer: THREE.WebGLRenderer | null; scene: THREE.Scene | null } = { renderer: null, scene: null };
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(POINTS * POINTS), POINTS));
  const material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
  const probe = new THREE.Mesh(geometry, material);
  probe.name = "map-probe";
  probe.frustumCulled = false;
  probe.onBeforeRender = (renderer, scene) => {
    seen.renderer = renderer;
    seen.scene = scene;
  };

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, MAP_DEPTH);
  // north (-z) is up on the picture, so the east (+x) is on the right
  camera.up.set(0, 0, -1);
  const bytes = new Uint8Array(MAP_PIXELS * MAP_PIXELS * BYTES);
  let target: THREE.WebGLRenderTarget | null = null;
  let image: ImageData | null = null;
  let canvas: HTMLCanvasElement | null = null;

  /** a picture whose pixels are on their way back from the screen; and the count of the scenes forgotten, so the pixels of a scene that is no longer shown are not put on the canvas */
  let reading = false;
  let forgotten = 0;
  let gone = false;

  const paint = (): void => {
    if (!canvas || !image) return;
    if (canvas.width !== MAP_PIXELS) canvas.width = MAP_PIXELS;
    if (canvas.height !== MAP_PIXELS) canvas.height = MAP_PIXELS;
    canvas.getContext("2d")?.putImageData(image, 0, 0);
  };

  /** the pixels that came back put on the canvas: the rows come from the bottom up */
  const show = (): void => {
    image ??= new ImageData(MAP_PIXELS, MAP_PIXELS);
    const row = MAP_PIXELS * BYTES;
    for (let y = 0; y < MAP_PIXELS; y++) image.data.set(bytes.subarray((MAP_PIXELS - 1 - y) * row, (MAP_PIXELS - y) * row), y * row);
    paint();
  };

  return {
    probe,
    attach(next) {
      canvas = next;
      paint();
    },
    forget() {
      seen.scene = null;
      forgotten++;
    },
    seen: () => ({ renderer: seen.renderer, scene: seen.scene }),
    take(at, half, hidden, done) {
      const { renderer, scene } = seen;
      if (!renderer || !scene || reading) return false;
      if (!target) {
        target = new THREE.WebGLRenderTarget(MAP_PIXELS, MAP_PIXELS, { depthBuffer: true });
        // the picture is drawn as the screen is (the same colours, the same programs of the materials, none made anew for it): three.js does so only for a target marked as a screen's own
        (target as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true;
      }
      target.texture.colorSpace = renderer.outputColorSpace;
      camera.left = -half;
      camera.right = half;
      camera.top = half;
      camera.bottom = -half;
      camera.position.set(at.x, at.y, at.z);
      camera.lookAt(at.x, at.y - 1, at.z);
      camera.updateProjectionMatrix();

      // what is seen behind the glass of the windows is the world far outside: from above it would lie over the ground round the room, so it is left out as the hero is
      const outside: THREE.Object3D[] = [];
      scene.traverseVisible((o) => {
        if (o.userData[OUTSIDE_VIEW] === true) outside.push(o);
      });
      const shown = [...hidden, ...outside].filter((o) => o.visible);
      for (const o of shown) o.visible = false;
      const haze = scene.fog instanceof THREE.Fog ? scene.fog : null;
      const mist = haze ? { near: haze.near, far: haze.far } : null;
      if (haze) {
        haze.near = HAZE_AWAY;
        haze.far = HAZE_AWAY * 2;
      }
      const sky = scene.background;
      scene.background = null;
      const alpha = renderer.getClearAlpha();
      renderer.setClearAlpha(0);
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      // the pixels are asked for and come back when the screen has drawn them (a buffer of the screen and a fence: the page does not stand and wait for the drawing to end); a renderer
      // with no such way (a check's stand-in) gives them at once
      const asked = forgotten;
      const landed = (): void => {
        reading = false;
        if (gone || asked !== forgotten) return;
        show();
        done?.();
      };
      if (typeof renderer.readRenderTargetPixelsAsync === "function") {
        reading = true;
        renderer.readRenderTargetPixelsAsync(target, 0, 0, MAP_PIXELS, MAP_PIXELS, bytes).then(landed, () => {
          reading = false;
        });
      } else {
        renderer.readRenderTargetPixels(target, 0, 0, MAP_PIXELS, MAP_PIXELS, bytes);
        landed();
      }
      renderer.setRenderTarget(before);
      renderer.setClearAlpha(alpha);
      scene.background = sky;
      if (haze && mist) {
        haze.near = mist.near;
        haze.far = mist.far;
      }
      for (const o of shown) o.visible = true;
      return true;
    },
    dispose() {
      gone = true;
      target?.dispose();
      target = null;
      geometry.dispose();
      material.dispose();
      seen.renderer = null;
      seen.scene = null;
      canvas = null;
    },
  };
}
