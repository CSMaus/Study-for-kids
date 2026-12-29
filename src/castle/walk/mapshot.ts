import * as THREE from "three";
import { lookMode } from "@/look/mode";
import { asSeenFromAbove } from "@/world/topmap";
import { OUTSIDE_VIEW } from "../kit/outlook";
import { only } from "../kit/prepare";
import * as P from "../palette";
import { MAP_FLOOR_STEP, MAP_RADIUS_ROOM, MAP_RADIUS_WORLD, MAP_SPAN } from "./minimap";

/**
 * the picture of the small map (docs/story-pack-k2-cas-fix/30-GAME-SCREEN.md, section 4): the place seen from straight above, drawn by the page's renderer as the place is drawn on the
 * screen, with its own light, its colours and its pictures. what is above the head (a ceiling, a roof, the crown of a tower) is cut away, and the hero is not in it.
 *
 * it is drawn ONCE for a place, whole, into a picture of the screen's own (a target of the renderer), and again only when the place really changed: another place or floor, the night came or
 * went, the child built or opened something and it stands whole (nothing grows any more). it is never drawn now and then for nothing, and never read back from the screen.
 *
 * the page shows it on a canvas of its own: in the frames after the drawing the picture is laid, a square at a time, on the screen just before the frame's own drawing covers it, and copied
 * from there to a canvas of the page (a copy from one picture to another, which never comes back to the processor); the frame then draws over it as always, so it is never seen there. the
 * target is let go of when the last square is copied. between two drawings a frame costs nothing: the page only moves the square round the hero from the picture of the place to its canvas.
 *
 * the renderer and the scene are learned from a mark that is in the scene shown: the world gives a guest neither, and a room's scene is the stage's.
 */

/** the side of the picture the small map had when it was taken round the hero (points); the picture of the whole place keeps that many points to a unit of the place */
const MAP_SIDE = 512;
const PER_UNIT_WORLD = MAP_SIDE / (2 * MAP_RADIUS_WORLD * MAP_SPAN);
const PER_UNIT_ROOM = MAP_SIDE / (2 * MAP_RADIUS_ROOM * MAP_SPAN);
/** the picture of a place has no more points than this to a side (its points to a unit are fewer for a larger place) */
const MAP_MOST = 4096;
/** how far down from the cut the picture reaches */
const MAP_DEPTH = 120;
/** the side of a square laid on the screen and copied in one frame, at most (points of the screen) */
const SQUARE = 1024;
/** the night is drawn into the picture as day, dusk or night (the light eases between them over seconds; the picture is not drawn in every frame of it) */
const NIGHT_STEPS = 2;
/** the world outside is drawn from above in so many pieces, one in a frame (across, down): whole, with all that stands in it, it held a frame for some 24 ms. a room is one piece */
const PIECES_WORLD = [3, 3] as const;
const PIECES_ROOM = [1, 1] as const;
/** the mark is one triangle of no size: three points of three numbers */
const POINTS = 3;

/**
 * the square of the picture laid on the screen, as the small map always looked: the colours as the screen shows them, brightened once more by the curve of sRGB (the picture of the map
 * was always a little lighter than the scene, which keeps it readable). `twice`: the screen of the world shows the colours through that curve already (a room's raw colours are shown as
 * they are written), so the picture's linear colours go through it twice there (1), or a part of the way: the colours of the new look are light by themselves, and its lamps by night too
 */
const BRIGHTEN = { day: 0.4, night: 0.2 } as const;
const LAY_VERTEX = `
uniform mat3 uvTransform;
varying vec2 vUv;
void main() {
  vUv = (uvTransform * vec3(uv, 1.0)).xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const LAY_FRAGMENT = `
uniform sampler2D map;
uniform float twice;
varying vec2 vUv;
vec3 toSrgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
void main() {
  vec4 t = texture2D(map, vUv);
  vec3 shown = mix(t.rgb, toSrgb(t.rgb), twice);
  gl_FragColor = vec4(toSrgb(shown), t.a);
}`;

/** the ground a picture covers, in the units of the place: x to the east, z to the south */
export type MapArea = { x0: number; z0: number; x1: number; z1: number };

/** what the map is to show: the place, the floor the hero stands on, the ground it covers, the cut, whether it is the world outside, the night (0 to 1), and what is left out of it */
export type MapWant = { place: string; floor: number; area: MapArea; cut: number; world: boolean; night: number; leave: readonly THREE.Object3D[] };

export type MapPicture = {
  /** the mark by which the renderer and the scene are learned: it is put into the scene that is shown */
  probe: THREE.Object3D;
  /** the canvas of the page the square round the hero is copied to */
  attach(canvas: HTMLCanvasElement | null): void;
  /** the scene shown is another: none is known until the mark is drawn in it */
  forget(): void;
  /** the renderer and the scene the mark was last drawn with, or nulls */
  seen(): { renderer: THREE.WebGLRenderer | null; scene: THREE.Scene | null };
  /** something in the place was built, opened or let go of: the picture is out of date until it is drawn again from the place as it stands when nothing grows any more */
  changed(): void;
  /**
   * a frame: whether the picture of the place is to be drawn (another place, another floor, the night, a change). `settled`: nothing of the place grows or goes away now, so what is drawn
   * is what will stand; while something grows nothing is drawn, and a drawing begun is begun again. true in the frame a new picture is whole on the page
   */
  tick(want: MapWant | null, settled: boolean): boolean;
  /** the picture is being made: the frames are to be drawn until it is whole */
  busy(): boolean;
  /** just before the frame's own drawing, with the renderer of the page: the place is drawn into the picture, or a square of it is copied to the page */
  draw(renderer: THREE.WebGLRenderer): void;
  /** there is a picture of this place */
  ready(place: string): boolean;
  /** the square of ground round a point, `half` to each side, copied to the canvas from the picture of the place */
  show(at: { x: number; z: number }, half: number): void;
  dispose(): void;
};

/** where a picture lies on the place and how many points it has */
type Laid = { area: MapArea; perUnit: number; width: number; height: number };
/** the picture of a place on the page */
type Sheet = { place: string; floor: number; night: number; laid: Laid; image: HTMLCanvasElement | null };
/** a picture being made: drawn into the target, then copied square by square (`next`) */
/**
 * `warm`: the shaders of the drawing from above (they are not the screen's: a picture drawn into a target is counted in other colours) are being made beside the page ("asked"), or are made
 * ("made"); the drawing waits for them, since making them in it held the frame some 60 to 90 ms
 */
type Making = { want: MapWant; night: number; laid: Laid; target: THREE.WebGLRenderTarget | null; /** how many pieces of it are drawn */ pieces: number; drawn: boolean; next: number; image: HTMLCanvasElement | null; warm: "no" | "asked" | "made" };

/** a renderer that makes shaders beside the page (three.js with KHR_parallel_shader_compile; a check's stand-in has none) */
type Compiles = { compileAsync(scene: THREE.Object3D, camera: THREE.Camera, target?: THREE.Scene | null): Promise<unknown> };

/**
 * the things of a scene whose shaders were not asked for yet, one for each kind (a material, on a thing of the same make, under the same lights), and `known` learns them. three.js goes over
 * every thing of the scene it is given, though a thousand of them share one shader: asked for the whole world at each new floor it held a frame for 24 ms, with nothing new to make
 */
export function unasked(scene: THREE.Scene, known: Set<string>): THREE.Object3D[] {
  let lights = "";
  scene.traverseVisible((o) => {
    if (o instanceof THREE.Light) lights += `${o.type}${o.castShadow ? "+" : ""},`;
  });
  const fresh: THREE.Object3D[] = [];
  scene.traverse((o) => {
    const { material, geometry } = o as THREE.Mesh;
    if (!material) return;
    const mesh = o as THREE.InstancedMesh & THREE.SkinnedMesh & THREE.BatchedMesh;
    const make = [o.type, mesh.isInstancedMesh, mesh.isSkinnedMesh, mesh.isBatchedMesh, Boolean(mesh.instanceColor), o.receiveShadow, geometry ? Object.keys(geometry.attributes).sort().join() : ""].join();
    let asked = true;
    for (const m of Array.isArray(material) ? material : [material]) {
      const kind = `${m.uuid}:${m.version}|${make}|${lights}`;
      if (known.has(kind)) continue;
      known.add(kind);
      asked = false;
    }
    if (!asked) fresh.push(o);
  });
  return fresh;
}

/** the night of a want as the picture is drawn for it: the day, the night, or the dusk between them (drawn once as it begins, and again when the night or the day is whole) */
const nightOf = (night: number): number => (night <= 0 ? 0 : night >= 1 ? 1 : 1 / NIGHT_STEPS);

function laidOf(want: MapWant, most: number): Laid {
  const w = want.area.x1 - want.area.x0;
  const h = want.area.z1 - want.area.z0;
  const perUnit = Math.min(want.world ? PER_UNIT_WORLD : PER_UNIT_ROOM, most / Math.max(w, h));
  return { area: want.area, perUnit, width: Math.max(1, Math.ceil(w * perUnit)), height: Math.max(1, Math.ceil(h * perUnit)) };
}

function canvasOf(laid: Laid): HTMLCanvasElement {
  const image = document.createElement("canvas");
  image.width = laid.width;
  image.height = laid.height;
  return image;
}

export function createMapPicture(): MapPicture {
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

  /** the camera from above: north (-z) is up in the picture */
  const above = new THREE.OrthographicCamera();
  above.up.set(0, 0, -1);
  /** the square of the picture laid on the screen: a plane over the whole of what the screen shows, the picture on it, the dark glass of the map where the picture has nothing */
  const layCamera = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  const layMaterial = new THREE.ShaderMaterial({
    vertexShader: LAY_VERTEX,
    fragmentShader: LAY_FRAGMENT,
    uniforms: { map: { value: null }, uvTransform: { value: new THREE.Matrix3() }, twice: { value: 0 } },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const layPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), layMaterial);
  layPlane.position.set(1 / 2, 1 / 2, 0);
  const layScene = new THREE.Scene();
  layScene.add(layPlane);
  const glass = new THREE.Color();
  const kept = { viewport: new THREE.Vector4(), size: new THREE.Vector2(), clear: new THREE.Color() };

  /** the kinds of things whose shaders were asked for already, by their scene */
  const asks = new WeakMap<THREE.Scene, Set<string>>();

  let canvas: HTMLCanvasElement | null = null;
  let sheet: Sheet | null = null;
  let making: Making | null = null;
  /** the place changed since the picture (or the making) was begun */
  let stale = false;
  /** a new picture became whole since the last frame */
  let fresh = false;
  let shown: { x: number; z: number; half: number } | null = null;

  const paint = (): void => {
    if (!canvas || !shown || !sheet?.image) return;
    const { laid } = sheet;
    const side = Math.max(1, Math.round(shown.half * 2 * laid.perUnit));
    if (canvas.width !== side) canvas.width = side;
    if (canvas.height !== side) canvas.height = side;
    const pen = canvas.getContext("2d");
    if (!pen) return;
    pen.clearRect(0, 0, side, side);
    // the corner of the square in points of the picture of the place: the picture is laid so that the square is on the canvas, and what is beyond the place stays clear
    pen.drawImage(sheet.image, Math.round((laid.area.x0 - (shown.x - shown.half)) * laid.perUnit), Math.round((laid.area.z0 - (shown.z - shown.half)) * laid.perUnit));
  };

  const drop = (): void => {
    making?.target?.dispose();
    making = null;
  };

  const near = (a: { place: string; floor: number; night: number } | null, want: MapWant): boolean =>
    a !== null && a.place === want.place && Math.abs(a.floor - want.floor) <= MAP_FLOOR_STEP && a.night === nightOf(want.night);

  /**
   * the shaders of the drawing are asked of the screen to be made beside the page, as the drawing will ask for them (into the target): the drawing waits until they are made. a renderer
   * that cannot make them beside the page makes them in the drawing, as before
   */
  const warmPlace = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, m: Making): void => {
    const compiles = renderer as THREE.WebGLRenderer & Partial<Compiles>;
    if (typeof compiles.compileAsync !== "function" || !renderer.extensions.has("KHR_parallel_shader_compile")) {
      m.warm = "made";
      return;
    }
    const known = asks.get(scene) ?? new Set<string>();
    asks.set(scene, known);
    const fresh = unasked(scene, known);
    if (fresh.length === 0) {
      m.warm = "made";
      return;
    }
    m.target ??= new THREE.WebGLRenderTarget(m.laid.width, m.laid.height, { depthBuffer: true });
    const before = renderer.getRenderTarget();
    let asked: Promise<unknown>;
    try {
      renderer.setRenderTarget(m.target);
      asked = compiles.compileAsync(only(fresh), above, scene);
    } finally {
      renderer.setRenderTarget(before);
    }
    m.warm = "asked";
    const made = (): void => {
      m.warm = "made";
    };
    asked.then(made, made);
  };

  /** the next piece of the drawing of the place, into the target; the place is drawn when it was the last */
  const drawPlace = (renderer: THREE.WebGLRenderer, scene: THREE.Scene, m: Making): void => {
    const { area, width, height } = m.laid;
    m.target ??= new THREE.WebGLRenderTarget(width, height, { depthBuffer: true });
    const [across, down] = m.want.world ? PIECES_WORLD : PIECES_ROOM;
    // the piece in whole points of the picture, from its north-west corner, so the pieces meet with no seam
    const [i, j] = [m.pieces % across, Math.floor(m.pieces / across)];
    const [px0, px1] = [Math.round((width * i) / across), Math.round((width * (i + 1)) / across)];
    const [py0, py1] = [Math.round((height * j) / down), Math.round((height * (j + 1)) / down)];
    // (the rows of the target are counted from its south)
    m.target.viewport.set(px0, height - py1, px1 - px0, py1 - py0);
    m.target.scissor.copy(m.target.viewport);
    m.target.scissorTest = true;
    const [wide, deep] = [area.x1 - area.x0, area.z1 - area.z0];
    above.left = (px0 / width - 1 / 2) * wide;
    above.right = (px1 / width - 1 / 2) * wide;
    above.top = (1 / 2 - py0 / height) * deep;
    above.bottom = (1 / 2 - py1 / height) * deep;
    above.near = 0;
    above.far = MAP_DEPTH;
    above.position.set((area.x0 + area.x1) / 2, m.want.cut, (area.z0 + area.z1) / 2);
    above.lookAt((area.x0 + area.x1) / 2, m.want.cut - 1, (area.z0 + area.z1) / 2);
    above.updateProjectionMatrix();
    above.updateMatrixWorld();
    const before = renderer.getRenderTarget();
    const background = scene.background;
    const clearAlpha = renderer.getClearAlpha();
    renderer.getClearColor(kept.clear);
    // where nothing is, the picture is clear: the dark glass of the map is laid there
    scene.background = null;
    renderer.setClearColor(kept.clear, 0);
    // what is seen behind the glass of the windows and the doors (the world far outside) would lie over the ground round a room seen from above: it is not in the picture
    const leave = [...m.want.leave];
    scene.traverse((o) => void (o.userData[OUTSIDE_VIEW] === true && leave.push(o)));
    try {
      renderer.setRenderTarget(m.target);
      asSeenFromAbove(scene, leave, () => renderer.render(scene, above));
    } finally {
      renderer.setRenderTarget(before);
      renderer.setClearColor(kept.clear, clearAlpha);
      scene.background = background;
    }
    m.pieces++;
    if (m.pieces < across * down) return;
    m.drawn = true;
    m.image = typeof document === "undefined" ? null : canvasOf(m.laid);
  };

  /** lays the next square of the picture on the screen and copies it to the page's picture of the place; true when it was the last */
  const copySquare = (renderer: THREE.WebGLRenderer, m: Making): boolean => {
    const target = m.target;
    const pen = m.image?.getContext("2d");
    if (!target || !m.image || !pen) return true;
    renderer.getDrawingBufferSize(kept.size);
    const side = Math.max(1, Math.floor(Math.min(SQUARE, kept.size.x, kept.size.y)));
    const across = Math.ceil(m.laid.width / side);
    const total = across * Math.ceil(m.laid.height / side);
    const x = (m.next % across) * side;
    const y = Math.floor(m.next / across) * side;
    const w = Math.min(side, m.laid.width - x);
    const h = Math.min(side, m.laid.height - y);
    // the picture's first row is its south (the target is laid as the screen is, from the bottom): the square from the top of the page's picture is that far from the target's top
    const texture = target.texture;
    texture.repeat.set(w / m.laid.width, h / m.laid.height);
    texture.offset.set(x / m.laid.width, (m.laid.height - y - h) / m.laid.height);
    texture.updateMatrix();
    layMaterial.uniforms.map.value = texture;
    layMaterial.uniforms.uvTransform.value.copy(texture.matrix);
    const share = lookMode() === "new" ? BRIGHTEN.day + (BRIGHTEN.night - BRIGHTEN.day) * m.night : 1;
    layMaterial.uniforms.twice.value = renderer.outputColorSpace === THREE.SRGBColorSpace ? share : 0;
    layScene.background = glass.setHex(P.MAP_GLASS, renderer.outputColorSpace);
    const ratio = renderer.getPixelRatio();
    renderer.getViewport(kept.viewport);
    renderer.setViewport(0, 0, w / ratio, h / ratio);
    renderer.render(layScene, layCamera);
    renderer.setViewport(kept.viewport);
    pen.drawImage(renderer.domElement, 0, kept.size.y - h, w, h, x, y, w, h);
    m.next++;
    return m.next >= total;
  };

  return {
    probe,
    attach(next) {
      canvas = next;
      paint();
    },
    forget() {
      seen.scene = null;
      drop();
    },
    seen: () => ({ renderer: seen.renderer, scene: seen.scene }),
    changed() {
      stale = true;
    },
    tick(want, settled) {
      const done = fresh;
      fresh = false;
      if (!want || !seen.scene) return done;
      // what grows is not yet what will stand: a drawing of it would show it half made
      if (!settled) {
        if (making) stale = true;
        drop();
        return done;
      }
      if (stale || (!near(sheet, want) && !(making && near({ place: making.want.place, floor: making.want.floor, night: making.night }, want)))) {
        stale = false;
        drop();
        making = { want, night: nightOf(want.night), laid: laidOf(want, Math.min(MAP_MOST, seen.renderer?.capabilities.maxTextureSize ?? MAP_MOST)), target: null, pieces: 0, drawn: false, next: 0, image: null, warm: "no" };
      }
      return done;
    },
    busy: () => making !== null,
    draw(renderer) {
      const m = making;
      const scene = seen.scene;
      if (!m || !scene) return;
      if (!m.drawn) {
        if (m.warm === "no") warmPlace(renderer, scene, m);
        if (m.warm !== "made") return;
        drawPlace(renderer, scene, m);
        return;
      }
      if (!copySquare(renderer, m)) return;
      sheet = { place: m.want.place, floor: m.want.floor, night: m.night, laid: m.laid, image: m.image };
      drop();
      fresh = true;
      paint();
    },
    ready: (place) => sheet?.place === place,
    show(at, half) {
      shown = { x: at.x, z: at.z, half };
      paint();
    },
    dispose() {
      drop();
      geometry.dispose();
      material.dispose();
      layPlane.geometry.dispose();
      layMaterial.dispose();
      seen.renderer = null;
      seen.scene = null;
      canvas = null;
      sheet = null;
    },
  };
}
