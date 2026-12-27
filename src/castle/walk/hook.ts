import * as THREE from "three";
import { CELL } from "../kit/reach";
import { liftOf } from "./driver";
import type { HeroLook } from "./heroBody";
import { routeOver, canStand } from "./grid";
import { inZone, type PlaceId } from "./place";
import type { Session } from "./session";
import { goBy, sitOn } from "./session";
import { BODY_HEIGHT, EYE } from "./tuning";
import { standUp } from "./walker";

/**
 * development only: what the page of the walk tells the scripts. the page gives them no way to know where the child is, so the bot of the browser (scripts/browser/castle-bot.mjs) could only hold a
 * key and turn at random. this is `window.__walk`: where the child is, the doors, seats and chests of the place, a way over the grid from where it stands to a point (the middles of the cells), and,
 * for the sheets, putting the child at a point and turning it. it changes nothing of the walk's own rules: a child put at a point is put where it can stand, and the keys still walk it. a built page
 * has no such hook. the time a door takes is taken by the bot, from the outside, by the phase the hook tells (`where().phase`).
 */

/** by default every this many middles of the cells of a way are given */
const EVERY = 6;

export type HookApi = {
  session: Session;
  /** whether a passage holds the walk: its blocks fly, or the next place is being brought */
  busy?(): { travelling: boolean; loading: boolean };
  /** the child touches the chest of the place, as the button "open" does */
  open(): void;
  /** the rooms whose libraries (their textures) are held now */
  libs(): string[];
  /** how many things the room that is shown asks the screen to draw (more when the set of a chest is shown), 0 in the world */
  draws(): number;
  /** the camera of the last frame (driver.ts) */
  camera(): { mode: string; wanted: string; distance: number; asked: number; position: readonly [number, number, number]; inside: boolean };
  /** the body of the hero in the scene that is shown */
  hero(): THREE.Object3D;
  /** the hero is given a look, as the editor of the hero gives it (scripts/browser/hero-colours.mjs measures its colours in the village and the rooms) */
  look(look: HeroLook): void;
  /** the bodies of the dragon where the hero is, in this frame */
  bodies(): readonly { a: readonly [number, number, number]; b: readonly [number, number, number]; radius: number; part: string }[];
  /** the renderer of the page and the scene it drew last with the hero in it (mapshot.ts learns them), or nulls before the first drawing */
  seen(): { renderer: THREE.WebGLRenderer | null; scene: THREE.Scene | null };
  /** what the old stump does now (its light, how far its slit is open, its mushrooms): scripts/browser/stump-life.mjs reads it beside its frames */
  stump?(): unknown;
};

/** the bytes of a point of a picture, and the share the smaller copies of a picture add to it */
const TEXEL_BYTES = 4;
const MIP_SHARE = 4 / 3;
/** how many of the heaviest meshes are told */
const HEAVY_TOLD = 10;
const CORNERS_PER_TRIANGLE = 3;

/**
 * what the scene that is shown asks of the screen and keeps in memory, counted on its objects: the triangles and meshes that are drawn (shown), the meshes drawn through (transparent),
 * the lights, the materials, the geometries with their bytes, the pictures with their bytes (a point is four bytes, and a third more with smaller copies); and what the renderer holds
 */
function weigh(api: HookApi): Record<string, number | string[]> {
  const { renderer, scene } = api.seen();
  if (!scene) return {};
  let tris = 0;
  let meshes = 0;
  let clear = 0;
  let lights = 0;
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();
  const textures = new Set<THREE.Texture>();
  const take = (value: unknown): void => {
    if ((value as THREE.Texture | null)?.isTexture) textures.add(value as THREE.Texture);
  };
  scene.traverse((o) => {
    if ((o as THREE.Light).isLight) lights++;
    const m = o as THREE.Mesh;
    if (!m.isMesh && !(o as THREE.Points).isPoints && !(o as THREE.Sprite).isSprite) return;
    geometries.add(m.geometry);
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
      materials.add(mat);
      for (const value of Object.values(mat)) take(value);
      const uniforms = (mat as THREE.ShaderMaterial).uniforms;
      if (uniforms) for (const u of Object.values(uniforms)) take(u.value);
    }
  });
  const heavy: { tris: number; what: string }[] = [];
  const p = new THREE.Vector3();
  scene.traverseVisible((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    meshes++;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (mats.some((x) => x.transparent)) clear++;
    const corners = m.geometry.index ? m.geometry.index.count : (m.geometry.getAttribute("position")?.count ?? 0);
    const many = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
    const drawn = (corners / CORNERS_PER_TRIANGLE) * many;
    tris += drawn;
    m.getWorldPosition(p);
    heavy.push({ tris: Math.round(drawn), what: `${m.name || m.geometry.type} x${many} ${mats[0].type}${mats[0].transparent ? " clear" : ""} at ${p.toArray().map((v) => Math.round(v)).join(",")}` });
  });
  heavy.sort((a, b) => b.tris - a.tris);
  let geometryBytes = 0;
  for (const g of geometries) {
    for (const a of Object.values(g.attributes)) geometryBytes += (a as THREE.BufferAttribute).array?.byteLength ?? 0;
    geometryBytes += g.index?.array.byteLength ?? 0;
  }
  let textureBytes = 0;
  for (const t of textures) {
    const image = t.image as { width?: number; height?: number } | null;
    const points = (image?.width ?? 0) * (image?.height ?? 0) * TEXEL_BYTES;
    textureBytes += t.generateMipmaps ? points * MIP_SHARE : points;
  }
  return {
    tris: Math.round(tris),
    meshes,
    clear,
    lights,
    materials: materials.size,
    geometries: geometries.size,
    geometryBytes,
    textures: textures.size,
    textureBytes: Math.round(textureBytes),
    heldGeometries: renderer?.info.memory.geometries ?? 0,
    heldTextures: renderer?.info.memory.textures ?? 0,
    programs: renderer?.info.programs?.length ?? 0,
    heavy: heavy.slice(0, HEAVY_TOLD).map((h) => `${h.tris} ${h.what}`),
  };
}

type Pose = { place: PlaceId; x: number; z: number; floor: number; yaw: number; pitch: number; phase: string; fog: number; sitting: string | null; lift: number; gait: string; perched: boolean; rescued: number };

/** how much nearer than the hero a thing must be to be said to hide it, and the part of the hero's height its head is at */
const SIGHT_SLACK = 0.3;
/** how far round the hero the tops of low things are told by default, and how many of them */
const PERCH_WITHIN = 6;
const PERCH_COUNT = 40;
/** the parts of the hero's height the lines of sight go to: the head, the chest, the knees */
const SIGHT_AT: readonly number[] = [0.9, 0.6, 0.25];

/**
 * whether the picture itself shows the hero from the camera: rays through the scene that is drawn (not through the solids the camera was placed by), from the camera to the hero; a mesh
 * that is drawn solid and lies between them hides it. the name of what hides it is told
 */
function sightIn(api: HookApi, lift: number): { clear: boolean; by: string | null } {
  const cam = api.camera();
  const hero = api.hero();
  if (cam.mode !== "third") return { clear: true, by: null };
  let root: THREE.Object3D = hero;
  while (root.parent) root = root.parent;
  const from = new THREE.Vector3(cam.position[0], cam.position[1] + lift, cam.position[2]);
  const feet = hero.getWorldPosition(new THREE.Vector3());
  // only what is drawn as a solid can hide the hero: the meshes (a sprite, a line and a cloud of points are passed by, and a sprite cannot be asked without a camera)
  const meshes: THREE.Object3D[] = [];
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o);
  });
  /** what hides a point of the hero from the camera, or null */
  const hides = (share: number): string | null => {
    const point = feet.clone().add(new THREE.Vector3(0, BODY_HEIGHT * share, 0));
    const ray = new THREE.Raycaster(from, point.clone().sub(from).normalize(), 0, Math.max(0, from.distanceTo(point) - SIGHT_SLACK));
    for (const hit of ray.intersectObjects(meshes, false)) {
      const o = hit.object as THREE.Mesh;
      let own = false;
      let seen = true;
      for (let p: THREE.Object3D | null = o; p; p = p.parent) {
        if (p === hero) own = true;
        if (!p.visible) seen = false;
      }
      const material = (Array.isArray(o.material) ? o.material[0] : o.material) as THREE.Material | undefined;
      if (own || !seen || !material || material.transparent || material.opacity < 1 || material.side === THREE.BackSide) continue;
      let name = o.name;
      for (let p = o.parent; !name && p; p = p.parent) name = p.name;
      return name || o.type;
    }
    return null;
  };
  // a wall hides the whole hero; a small thing that has no body (the head of a lantern, a branch) crosses one line of sight and leaves the hero in the picture: the hero is hidden when its
  // head, its chest and its knees are all hidden
  let by: string | null = null;
  for (const share of SIGHT_AT) {
    by = hides(share);
    if (by === null) return { clear: true, by: null };
  }
  return { clear: false, by };
}

export function installHook(api: HookApi): () => void {
  const w = window as unknown as { __walk?: unknown };
  const s = (): Session => api.session;
  const pose = (): Pose => {
    const k = s();
    return { place: k.place.id, x: k.walker.x, z: k.walker.z, floor: k.walker.floor, yaw: k.walker.yaw, pitch: k.walker.pitch, phase: k.phase, fog: k.fog, sitting: k.walker.sitting?.seat.id ?? null, lift: k.walker.lift, gait: k.walker.gait, perched: k.walker.perched, rescued: k.rescued };
  };
  w.__walk = {
    where: pose,
    busy: () => api.busy?.() ?? null,
    /** the point the hero is put back at when it is caught: the last safe point of the place, or where one came in */
    safe: () => {
      const k = s();
      const at = k.safe ?? k.home;
      return { place: k.place.id, x: at.x, z: at.z, floor: at.floor, kept: k.safe !== null, standable: canStand(k.place.cells, at.x, at.z, at.floor) };
    },
    /** how high the feet of the hero are above what it stands on */
    heroHeight: () => s().walker.lift,
    /** the tops of low things the hero can jump on that are within `within` blocks of it: the nearest first */
    perches: (within = PERCH_WITHIN) => {
      const k = s();
      const c = k.place.cells;
      const tops = k.place.heights?.perch;
      const out: { x: number; z: number; top: number; far: number }[] = [];
      if (!tops) return out;
      for (let n = 0; n < tops.length; n++) {
        if (tops[n] <= 0) continue;
        const x = c.x0 + ((n % c.w) + 1 / 2) * CELL;
        const z = c.z0 + (Math.floor(n / c.w) + 1 / 2) * CELL;
        const far = Math.hypot(x - k.walker.x, z - k.walker.z);
        if (far <= within) out.push({ x, z, top: tops[n], far });
      }
      return out.sort((a, b) => a.far - b.far).slice(0, PERCH_COUNT);
    },
    /** the camera: the view shown and asked for, the distance, whether it keeps its rule by the solids, and whether the picture itself shows the hero */
    camera: () => {
      const cam = api.camera();
      const sight = sightIn(api, liftOf(s()));
      return { mode: cam.mode, wanted: cam.wanted, distance: cam.distance, asked: cam.asked, inside: cam.inside, sees: sight.clear, hiddenBy: sight.by, heroShown: api.hero().visible };
    },
    cameraInside: () => api.camera().inside && sightIn(api, liftOf(s())).clear,
    /** the bodies of the dragon where the hero is (none when there is no dragon there) */
    dragon: () => api.bodies().map((c) => ({ a: c.a, b: c.b, radius: c.radius, part: c.part })),
    stump: () => api.stump?.() ?? null,
    spawns: () => Object.fromEntries(Object.entries(s().place.spawns).map(([name, p]) => [name, [p.x, p.z, p.floor, p.yaw]])),
    doors: () => s().place.doors.map((d) => ({ id: d.id, to: d.to, state: d.state, at: d.at, zone: d.zone, floor: d.floor, key: d.key === true })),
    /** the signs of the place that take one on with the key of action (the statuette of the dragon): where each is and where it leads */
    signs: () => (s().place.signs ?? []).map((x) => ({ id: x.id, door: x.door, to: x.to, at: x.at })),
    /** the screen of the passage: its thickness and whether it is the cover of a long one */
    passage: () => ({ phase: s().phase, fog: s().fog, cover: s().cover }),
    seats: () => s().place.seats.map((x) => ({ id: x.id, at: x.at, height: x.height })),
    chests: () => s().place.chests.map((c) => ({ id: c.id, at: c.at })),
    /** the way to a point, every `every`-th middle of the cells and the last; null when there is none */
    route: (x: number, z: number, floor: number, every = EVERY) => {
      const k = s();
      // the way keeps out of the doorways but the one the goal is in
      const goalIn = k.place.doors.filter((d) => inZone(d.zone, x, z));
      const keepOff = k.place.doors.filter((d) => !goalIn.includes(d));
      const way = routeOver(k.place.cells, { x: k.walker.x, z: k.walker.z, floor: k.walker.floor }, { x, z, floor }, (px, pz) => keepOff.some((d) => inZone(d.zone, px, pz)));
      if (!way) return null;
      return way.filter((_, i) => i % every === 0 || i === way.length - 1).map((p) => [p.x, p.z, p.floor]);
    },
    put: (x: number, z: number, yaw: number, pitch = 0, floor?: number) => {
      const k = s();
      if (k.walker.sitting) standUp(k.walker);
      const at = floor ?? k.walker.floor;
      if (!canStand(k.place.cells, x, z, at)) return false;
      k.walker.x = x;
      k.walker.z = z;
      k.walker.floor = at;
      k.walker.eye = at + EYE;
      k.walker.yaw = yaw;
      k.walker.pitch = pitch;
      return true;
    },
    turn: (yaw: number, pitch = 0) => {
      s().walker.yaw = yaw;
      s().walker.pitch = pitch;
    },
    sit: (id: string) => {
      const seat = s().place.seats.find((x) => x.id === id);
      return seat ? sitOn(s(), seat) : false;
    },
    stand: () => standUp(s().walker),
    /** the hero goes by a door that is open (or a sign) as if it walked into its doorway; true when it went */
    go: (door: string) => goBy(s(), door, false),
    open: () => api.open(),
    libs: () => api.libs(),
    draws: () => api.draws(),
    weigh: () => weigh(api),
    look: (look: HeroLook) => api.look(look),
  };
  return () => {
    delete w.__walk;
  };
}
