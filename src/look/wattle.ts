import * as THREE from "three";

/**
 * the low fences of the village in the new look, as on the page of prototypes (.local/look/village.ts `wattle`): round stakes every half a block, and four rods woven between them, each
 * passing a stake on the other side than the rod over it. it stands where the posts and the rails of the old fence stand and is no wider and no taller, so its body stays the same.
 * the wood is that of look/timber.ts, so the picture lies along each stake and rod.
 */

/** the stakes at the whole blocks are the posts of the fence, those between them are thinner; the sides of a stake and of a rod, and how far a post goes into the ground */
const POST = { radius: 0.085, sides: 8, into: 0.07 } as const;
const STAKE = { radius: 0.06, tall: 0.84, sides: 7 } as const;
const ROD = { radius: 0.036, sides: 5, past: 0.09 } as const;
/** the rods by their heights over the ground, and how much lower they are in a fence that runs along z: at a corner the rods of the two fences pass one over another */
const ROWS = [0.235, 0.41, 0.585, 0.76] as const;
const LOWER = 0.0875;
const EVERY = 0.5;
/** the light, the plain and the dark wood, and the share of the picture's half a rod wears */
const RODS = [[1.04, 0.9, 0.74], [0.82, 0.68, 0.54]] as const;
const BARK = [0.66, 0.53, 0.43] as const;
const PICTURE = { from: 0.05, wide: 0.36 } as const;

const hash = (a: number, b: number): number => {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

class Wood {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly index: number[] = [];

  /** a round stick through these points, `radius` thick at each of them; its ends are closed when their radius is nothing */
  stick(points: readonly THREE.Vector3[], radius: readonly number[], sides: number, paint: readonly number[]): void {
    const first = this.position.length / 3;
    const [way, side, over, n] = [0, 1, 2, 3].map(() => new THREE.Vector3());
    let along = 0;
    points.forEach((p, i) => {
      way.subVectors(points[Math.min(i + 1, points.length - 1)], points[Math.max(i - 1, 0)]).normalize();
      side.crossVectors(Math.abs(way.y) > 0.8 ? n.set(1, 0, 0) : n.set(0, 1, 0), way).normalize();
      over.crossVectors(way, side);
      if (i > 0) along += p.distanceTo(points[i - 1]);
      // (where the stick narrows to its end it looks along itself)
      const narrows = i === 0 ? radius[1] - radius[0] : radius[i - 1] - radius[i];
      const tip = Math.min(1, Math.abs(narrows) / 0.05) * (i === 0 ? -1 : 1);
      for (let k = 0; k <= sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(over, Math.sin(a));
        this.position.push(p.x + n.x * radius[i], p.y + n.y * radius[i], p.z + n.z * radius[i]);
        n.addScaledVector(way, tip).normalize();
        this.normal.push(n.x, n.y, n.z);
        this.uv.push(along, PICTURE.from + (k / sides) * PICTURE.wide);
        this.color.push(paint[0], paint[1], paint[2]);
      }
    });
    const ring = sides + 1;
    for (let i = 0; i + 1 < points.length; i++)
      for (let k = 0; k < sides; k++) {
        const a = first + i * ring + k;
        this.index.push(a, a + 1, a + ring + 1, a, a + ring + 1, a + ring);
      }
  }

  /** how many numbers of the index are laid by now */
  get laid(): number {
    return this.index.length;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));
    g.setIndex(this.index);
    return g;
  }
}

/** a stake from `foot` up to `top`, with a rounded head */
function stake(wood: Wood, x: number, z: number, foot: number, top: number, radius: number, sides: number): void {
  const at = (y: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
  wood.stick([at(foot), at(top - radius * 0.7), at(top - radius * 0.2), at(top)], [radius * 1.08, radius, radius * 0.68, 0], sides, BARK);
}

/** a post of the fence, `tall` from its foot to its head, about its own middle */
export function postGeometry(tall: number): THREE.BufferGeometry {
  const wood = new Wood();
  stake(wood, 0, 0, -tall / 2 - POST.into, tall / 2, POST.radius, POST.sides);
  return wood.geometry();
}

/** the light form of the same fence: three sides to a stick, which is made that much thicker for it, and no point of a rod between two stakes */
const LIGHT = { sides: 3, thick: 1.15 } as const;
/** how far from the camera the whole batch of fences must be for its light form, in blocks */
const LIGHT_FROM = 30;

/**
 * what is between the posts of a fence `long` blocks long: the thinner stakes and the woven rods, about its middle; the ground is at `ground`. the geometry holds the fence twice, whole and
 * then light, and draws the whole one; `lightAfar` chooses
 */
export function wattleGeometry(long: number, alongX: boolean, ground: number): THREE.BufferGeometry {
  const wood = new Wood();
  weave(wood, long, alongX, ground, false);
  const whole = wood.laid;
  weave(wood, long, alongX, ground, true);
  const g = wood.geometry();
  g.setDrawRange(0, whole);
  g.userData.light = { start: whole, count: wood.laid - whole };
  return g;
}

/** a batch of such fences throws the shadow of the light form, and is drawn so from afar; near the camera nothing changes */
export function lightAfar(mesh: THREE.InstancedMesh): void {
  const { geometry } = mesh;
  const whole = { ...geometry.drawRange };
  const light = geometry.userData.light as { start: number; count: number };
  const middle = new THREE.Vector3();
  const back = (): void => geometry.setDrawRange(whole.start, whole.count);
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    if (!mesh.boundingSphere) return;
    middle.copy(mesh.boundingSphere.center).applyMatrix4(mesh.matrixWorld);
    if (middle.distanceTo(camera.position) - mesh.boundingSphere.radius > LIGHT_FROM) geometry.setDrawRange(light.start, light.count);
  };
  mesh.onAfterRender = back;
  mesh.onBeforeShadow = () => geometry.setDrawRange(light.start, light.count);
  mesh.onAfterShadow = back;
}

function weave(wood: Wood, long: number, alongX: boolean, ground: number, light: boolean): void {
  const thick = light ? LIGHT.thick : 1;
  const place = (t: number, y: number, out: number): THREE.Vector3 => (alongX ? new THREE.Vector3(t, y, out) : new THREE.Vector3(out, y, t));
  const n = Math.round(long / EVERY);
  const whole = (i: number): boolean => i % 2 === 0;
  for (let i = 0; i <= n; i++) {
    if (whole(i)) continue;
    const p = place(-long / 2 + i * EVERY, 0, 0);
    stake(wood, p.x, p.z, ground, ground + STAKE.tall + hash(i, long) * 0.05, STAKE.radius * thick, light ? LIGHT.sides : STAKE.sides);
  }
  ROWS.forEach((row, r) => {
    const y = ground + row - (alongX ? 0 : LOWER);
    const points: THREE.Vector3[] = [];
    const reach = (i: number): number => ((i + r) % 2 === 0 ? 1 : -1) * ((whole(i) ? POST.radius : STAKE.radius) * 1.08 + ROD.radius);
    const wave = (i: number): number => (hash(i + r * 7, long) - 0.5) * 0.03;
    points.push(place(-long / 2 - ROD.past, y + wave(0), reach(0)));
    for (let i = 0; i <= n; i++) {
      points.push(place(-long / 2 + i * EVERY, y + wave(i), reach(i)));
      if (i < n && !light) points.push(place(-long / 2 + (i + 0.5) * EVERY, y + (wave(i) + wave(i + 1)) / 2, (reach(i) + reach(i + 1)) / 2));
    }
    points.push(place(long / 2 + ROD.past, y + wave(n), reach(n)));
    const last = points.length - 1;
    wood.stick(points, points.map((_, i) => (i === 0 || i === last ? 0 : ROD.radius * thick)), light ? LIGHT.sides : ROD.sides, RODS[r % 2]);
  });
}
