import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createMapPicture, unasked, type MapWant } from "./mapshot";
import source from "./mapshot.ts?raw";

/**
 * the picture of the small map is the place drawn from straight above by the page's renderer, as it was before; but it is drawn once for a place, and again only when the place really
 * changed (another place or floor, the night, something built that stands whole). while nothing changes nothing is drawn, and nothing is ever read back from the screen.
 */

/** frames a still place is watched for a drawing it should not make */
const QUIET_FRAMES = 600;

/** a room with a floor and the hero, and a renderer that counts the drawings of the room's scene and refuses to read anything back */
function roomOf() {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(12, 1, 12), new THREE.MeshBasicMaterial()));
  const hero = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  scene.add(hero);
  const drawn = { place: 0, heroSeen: 0, read: 0 };
  const renderer = {
    render: (s: THREE.Scene) => {
      if (s !== scene) return;
      drawn.place++;
      if (hero.visible) drawn.heroSeen++;
    },
    readRenderTargetPixels: () => void drawn.read++,
    readRenderTargetPixelsAsync: () => void drawn.read++,
    getRenderTarget: () => null,
    setRenderTarget: () => {},
    getClearAlpha: () => 1,
    getClearColor: (c: THREE.Color) => c,
    setClearColor: () => {},
    getDrawingBufferSize: (v: THREE.Vector2) => v.set(1280, 800),
    getPixelRatio: () => 1,
    getViewport: (v: THREE.Vector4) => v,
    setViewport: () => {},
    outputColorSpace: THREE.SRGBColorSpace,
    capabilities: { maxTextureSize: 4096 },
    domElement: null,
  } as unknown as THREE.WebGLRenderer;
  const want: MapWant = { place: "vestibule", floor: 0, area: { x0: -6, z0: -6, x1: 6, z1: 6 }, cut: 2, world: false, night: 0, leave: [hero] };
  return { scene, hero, renderer, want, drawn };
}

/** a map that knows the room's scene and renderer, as when its mark was drawn in the scene */
function mapIn(room: ReturnType<typeof roomOf>) {
  const map = createMapPicture();
  const probe = map.probe as THREE.Mesh;
  probe.onBeforeRender(room.renderer, room.scene, new THREE.PerspectiveCamera(), probe.geometry, probe.material as THREE.Material, null as never);
  return map;
}

/** frames as the walk has them: the tick, then the drawing of the frame when one is drawn; the frames until a picture is whole, or -1 */
function frames(map: ReturnType<typeof createMapPicture>, room: ReturnType<typeof roomOf>, want: MapWant, most = QUIET_FRAMES, settled = true): number {
  for (let n = 1; n <= most; n++) {
    if (map.tick(want, settled)) return n;
    if (map.busy()) map.draw(room.renderer);
  }
  return -1;
}

describe("The picture of the small map", () => {
  it("is drawn once for a place, without the hero, and never read back", () => {
    const room = roomOf();
    const map = mapIn(room);
    expect(map.ready("vestibule")).toBe(false);
    expect(frames(map, room, room.want)).toBeGreaterThan(0);
    expect(map.ready("vestibule")).toBe(true);
    expect(room.drawn).toEqual({ place: 1, heroSeen: 0, read: 0 });
    expect(room.hero.visible).toBe(true);
    map.dispose();
  });

  it("draws nothing while the place stays as it is, and once when something was built in it and stands whole", () => {
    const room = roomOf();
    const map = mapIn(room);
    frames(map, room, room.want);
    expect(frames(map, room, room.want)).toBe(-1);
    expect(map.busy()).toBe(false);
    expect(room.drawn.place).toBe(1);
    // something is built and grows up from the floor: nothing is drawn while it grows, however long that is
    map.changed();
    expect(frames(map, room, room.want, QUIET_FRAMES, false)).toBe(-1);
    expect(room.drawn.place).toBe(1);
    // it stands whole: the place is drawn once more, and then no more
    expect(frames(map, room, room.want)).toBeGreaterThan(0);
    expect(frames(map, room, room.want)).toBe(-1);
    expect(room.drawn.place).toBe(2);
    map.dispose();
  });

  it("is drawn anew for another place, another floor and the night, once each", () => {
    const room = roomOf();
    const map = mapIn(room);
    frames(map, room, room.want);
    expect(frames(map, room, { ...room.want, place: "library" })).toBeGreaterThan(0);
    expect(map.ready("library")).toBe(true);
    expect(frames(map, room, { ...room.want, place: "library", floor: 3 })).toBeGreaterThan(0);
    // the night eases in: the picture is drawn when it passes a half and when it is whole, not in every frame of it
    for (let n = 1; n <= 10; n++) frames(map, room, { ...room.want, place: "library", floor: 3, night: n / 10 }, 5);
    expect(room.drawn.place).toBe(5);
    expect(room.drawn.read).toBe(0);
    map.dispose();
  });

  it("draws the world outside a piece in a frame, and the pieces cover the whole of it once, each on its own part of the picture", () => {
    const room = roomOf();
    const area = { x0: -200, z0: -80, x1: 60, z1: 75 };
    let target: THREE.WebGLRenderTarget | null = null;
    const pieces: { port: THREE.Vector4; x0: number; x1: number; z0: number; z1: number }[] = [];
    let inFrame = 0;
    Object.assign(room.renderer, {
      setRenderTarget: (t: THREE.WebGLRenderTarget | null) => void (target = t),
      render: (s: THREE.Scene, c: THREE.OrthographicCamera) => {
        if (s !== room.scene || !target) return;
        inFrame++;
        const { x, z } = c.position;
        pieces.push({ port: target.viewport.clone(), x0: x + c.left, x1: x + c.right, z0: z - c.top, z1: z - c.bottom });
        expect(target.scissorTest).toBe(true);
        expect(target.scissor).toEqual(target.viewport);
      },
    });
    const map = mapIn(room);
    for (let n = 0; n < QUIET_FRAMES; n++) {
      inFrame = 0;
      if (map.tick({ ...room.want, world: true, area }, true)) break;
      if (map.busy()) map.draw(room.renderer);
      expect(inFrame).toBeLessThanOrEqual(1);
    }
    const [wide, deep] = [area.x1 - area.x0, area.z1 - area.z0];
    expect(pieces.length).toBeGreaterThan(1);
    const size = { width: Math.max(...pieces.map((p) => p.port.x + p.port.z)), height: Math.max(...pieces.map((p) => p.port.y + p.port.w)) };
    expect(pieces.reduce((sum, p) => sum + p.port.z * p.port.w, 0)).toBe(size.width * size.height);
    for (const p of pieces) {
      // (the ground of a piece is the ground its points of the picture stand for; the rows are counted from the south)
      expect(p.x0).toBeCloseTo(area.x0 + (p.port.x / size.width) * wide, 6);
      expect(p.x1).toBeCloseTo(area.x0 + ((p.port.x + p.port.z) / size.width) * wide, 6);
      expect(p.z1).toBeCloseTo(area.z1 - (p.port.y / size.height) * deep, 6);
      expect(p.z0).toBeCloseTo(area.z1 - ((p.port.y + p.port.w) / size.height) * deep, 6);
    }
    map.dispose();
  });

  it("asks for the shaders of a kind of things once, and again for what is new or lit anew", () => {
    const { scene } = roomOf();
    const known = new Set<string>();
    const stuff = new THREE.MeshLambertMaterial();
    for (let n = 0; n < 50; n++) scene.add(new THREE.Mesh(new THREE.BoxGeometry(), stuff));
    // the floor, the hero, and one of the fifty
    expect(unasked(scene, known)).toHaveLength(3);
    expect(unasked(scene, known)).toHaveLength(0);
    scene.add(new THREE.InstancedMesh(new THREE.BoxGeometry(), stuff, 2));
    expect(unasked(scene, known)).toHaveLength(1);
    scene.add(new THREE.PointLight());
    expect(unasked(scene, known)).toHaveLength(4);
  });

  it("reads nothing back from the screen in its code", () => {
    for (const word of ["readRenderTargetPixels", "readPixels", "getImageData"]) expect(source.includes(word), word).toBe(false);
  });
});
