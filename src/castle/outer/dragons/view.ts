import * as THREE from "three";
import { blockBeasts, type BlockBeast } from "@/look/blockBeast";
import { dragonLandGeometry } from "@/look/dragonLand";
import { warmed, type Fires } from "@/look/firelight";
import { model, stand, type Model } from "@/look/models";
import { piecesOf } from "@/look/pieces";
import { ridgeMaterial } from "@/look/ridge";
import type { Tick } from "@/world/guest";
import { GROUND_TOP } from "@/world/vocabulary";
import * as P from "../site/palette";
import { BOWLS, BOWL_SIZE, DRAGONS, FIRES, FRONT, ROAD, SEATS, SEAT_SIZE, SNOW_FROM, WAY_WIDE, groundHigh, onRoad, things, xOf } from "./plan";

/** the settlement of the dragons as it is drawn (the new look only): the ground as one shape, the things as models of the page of prototypes, and sparks over the bowls of fire */

/** a model of the page looks toward +z; here everything looks out of the gate, toward +x */
const FACING = Math.PI / 2;
/** a stuff that shines by itself has this in its name; the eggs that smoulder glow so by day and by night */
const SHINES = "Glow";
const SMOULDER = { stuff: "egg-ember", day: 0.45, night: 1.6 } as const;
/** the sparks over a bowl: how many, where they begin, how high they rise, how far they drift, how large and how fast */
const SPARKS = { each: 6, from: 1.5, high: 1.9, drift: 0.28, size: 0.09, rate: 0.45 } as const;

/** a sitting dragon: where its neck begins and becomes its head (blocks of its model), how far and how fast it looks about, how deep it breathes */
const HALF = 1 / 2;
const LIGHT = { day: 0.12, night: 1.7, flicker: 0.12 } as const;
const LIVING = { from: 4.2, to: 6.2, x: 0.6, turn: 0.45, rate: 0.35, breath: 0.006 } as const;

/** the ground is drawn by squares this wide */
const LAND_CELL = 24;

export type DragonsView = { object: THREE.Group; advance(tick: Tick): boolean; dispose(): void };

export function createDragons(): DragonsView {
  const object = new THREE.Group();
  object.name = "dragons";
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(o: T): T => {
    owned.push(o);
    return o;
  };
  let gone = false;

  const fires: Fires = { at: FIRES.map(([u, y, z, reach]) => new THREE.Vector4(xOf(u), GROUND_TOP + y, z, reach)), colour: new THREE.Color(P.FIRE_SPARK), power: { value: 0 } };
  const stone = own(warmed(ridgeMaterial(), fires));
  if (stone.map) own(stone.map);
  const land = own(
    dragonLandGeometry(
      {
        x0: DRAGONS.x0,
        x1: ROAD.x1,
        z0: DRAGONS.z0,
        z1: DRAGONS.z1,
        high: (x, z) => groundHigh(FRONT - x, z),
        // the court is paved as far as the terraces, the road only as wide as it is
        paved: (x, z) => (x < FRONT - 2 ? true : x < FRONT ? Math.abs(z) < WAY_WIDE : onRoad(x, z)),
        snowFrom: SNOW_FROM,
      },
      GROUND_TOP,
    ),
  );
  // (by pieces, so what is behind the camera or out of the shadow of the sun is left out)
  for (const piece of piecesOf(land, LAND_CELL)) {
    const ground = new THREE.Mesh(own(piece), stone);
    ground.name = "dragons.ground";
    object.add(ground);
  }

  const lit = new Map<string, THREE.MeshBasicMaterial>();
  const embers: THREE.MeshLambertMaterial[] = [];
  const dressed = (m: Model): Model => ({
    ...m,
    parts: m.parts.map((part) => {
      const { name, color } = part.material;
      if (!name.includes(SHINES)) {
        const material = own(warmed(part.material.clone(), fires));
        if (name.startsWith(SMOULDER.stuff)) embers.push(material);
        return { geometry: part.geometry, material };
      }
      const made = lit.get(name) ?? own(new THREE.MeshBasicMaterial({ color }));
      lit.set(name, made);
      return { geometry: part.geometry, material: made as unknown as THREE.MeshLambertMaterial };
    }),
  });
  const byModel = new Map<string, ReturnType<typeof things>>();
  for (const t of things()) byModel.set(t.model, [...(byModel.get(t.model) ?? []), t]);
  for (const [name, list] of byModel)
    model(name, (m) => {
      if (gone) return;
      for (const mesh of stand(dressed(m), list.map((t) => ({ at: [xOf(t.u), GROUND_TOP + t.y, t.z] as const, scale: t.scale, turn: FACING })))) {
        own(mesh);
        object.add(mesh);
      }
    });

  // the dragons on the perches: they sit still, breathe and look about
  const sitting: BlockBeast[] = [];
  model("dragon-sit", (m) => {
    if (gone) return;
    const kind = own(blockBeasts(m, LIVING, (stuff) => warmed(stuff, fires)));
    SEATS.forEach(({ u, y, z, turn }, n) => {
      const beast = kind.stand([xOf(u), GROUND_TOP + y, z], SEAT_SIZE, turn, n * 2.1);
      sitting.push(beast);
      object.add(beast.object);
    });
  });

  const sparks = own(new THREE.InstancedMesh(own(new THREE.OctahedronGeometry(1)), own(new THREE.MeshBasicMaterial({ color: P.FIRE_SPARK })), BOWLS.length * SPARKS.each));
  sparks.name = "dragons.sparks";
  object.add(sparks);
  const dummy = new THREE.Object3D();
  const rise = (time: number): void => {
    BOWLS.forEach(([u, z], b) => {
      const foot = GROUND_TOP + groundHigh(u, z) + SPARKS.from * BOWL_SIZE;
      for (let k = 0; k < SPARKS.each; k++) {
        const n = b * SPARKS.each + k;
        const up = (time * SPARKS.rate + k / SPARKS.each + b * 0.37) % 1;
        dummy.position.set(xOf(u) + Math.sin(n * 2.2 + up * 3) * SPARKS.drift, foot + up * SPARKS.high, z + Math.cos(n * 1.7 + up * 2) * SPARKS.drift);
        dummy.scale.setScalar(Math.max(0.001, SPARKS.size * (1 - up)));
        dummy.updateMatrix();
        sparks.setMatrixAt(n, dummy.matrix);
      }
    });
    sparks.instanceMatrix.needsUpdate = true;
  };
  rise(0);
  sparks.computeBoundingSphere();
  if (sparks.boundingSphere) sparks.boundingSphere.radius += SPARKS.high;

  return {
    object,
    advance(tick) {
      for (const e of embers) e.emissiveIntensity = SMOULDER.day + (SMOULDER.night - SMOULDER.day) * tick.night;
      // the light of the fires is seen by night, and it flickers
      const now = tick.still ? 0 : tick.time;
      fires.power.value = (LIGHT.day + (LIGHT.night - LIGHT.day) * tick.night) * (1 + LIGHT.flicker * (Math.sin(now * 7.3) + Math.sin(now * 11.9 + 1)) * HALF);
      for (const beast of sitting) beast.live(tick.still ? 0 : tick.time, tick.night);
      if (tick.still) return false;
      rise(tick.time);
      return true;
    },
    dispose() {
      gone = true;
      object.removeFromParent();
      owned.forEach((o) => o.dispose());
    },
  };
}
