import * as THREE from "three";
import { blockBeasts, type BlockBeast, type BlockBeasts } from "@/look/blockBeast";
import { warmed, type Fires } from "@/look/firelight";
import { byHeight } from "@/look/forms";
import { clearOfHaze } from "@/look/haze";
import { fitTo, model, stand, type Model } from "@/look/models";
import { finer, inWind } from "@/look/wind";
import type { Tick } from "@/world/guest";
import { GROUND_TOP } from "@/world/vocabulary";
import * as P from "../site/palette";
import { createDragonFires } from "./fires";
import { MINE_LANTERNS, MINE_LIGHT, createMine } from "./mine";
import { mountainHigh } from "./mountain";
import { BOWLS, BOWL_SIZE, FIRES, SEATS, SEAT_SIZE, things, xOf, type Thing } from "./plan";
import { rockGeometries, rockMaterial } from "./rock";
import { createSprings } from "./springs";

/** the dwelling of the dragons as it is drawn (the new look only): the mountain (rock.ts), the things as models of the page of prototypes, the fires (fires.ts), and sparks over the bowls */

/** a stuff that shines by itself has this in its name; the eggs that smoulder glow so by day and by night */
const SHINES = "Glow";
const SMOULDER = { stuff: "egg-ember", day: 0.45, night: 1.6 } as const;
/** a bowl and a cave have in their files a flame that is a solid that glows: it is left out, a living fire burns there */
const BURNS = /^dragon-(bowl|cave)$/;
/** the things stand by pieces of the ground this wide: a piece is left out of the picture, and takes its form, as one */
const STOOD = 12;
/** the sparks over a bowl: how many, where they begin, how high they rise, how far they drift, how large and how fast */
const SPARKS = { each: 6, from: 1.5, high: 1.9, drift: 0.28, size: 0.09, rate: 0.45 } as const;

/** the flags on the wall: the cloth begins at the pole and waves */
const FLAG = { model: "dragon-flag", cell: 0.12, cloth: { from: 0.1, swing: 0.32, rate: 3.6, waves: 4.5 } } as const;
/** the things of which no piece may be left out while it can be seen (look/forms.ts) */
const WHOLE = /^(bunch|mushroom|dragon-flag)/;
/** the lanterns of the mine */
const LANTERN = { high: 2.2, wide: 1.2 } as const;
const HALF = 1 / 2;
const LIGHT = { day: 0.12, night: 1.7, flicker: 0.12 } as const;
/** a sitting dragon: where its neck begins and becomes its head (blocks of its model), how far and how fast it looks about, how deep it breathes */
const LIVING = { from: 4.2, to: 6.2, x: 0.6, turn: 0.45, rate: 0.35, breath: 0.006 } as const;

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

  const fires: Fires = { at: [...FIRES.map((f) => new THREE.Vector4(xOf(f.u), GROUND_TOP + f.y + f.glow, f.z, f.reach)), new THREE.Vector4(...MINE_LIGHT.at, MINE_LIGHT.reach)], colour: new THREE.Color(P.FIRE_SPARK), power: { value: 0 } };
  const stone = rockMaterial();
  const rock = own(clearOfHaze(warmed(stone.material, fires)));
  if (rock.map) own(rock.map);
  for (const g of rockGeometries()) {
    const mesh = new THREE.Mesh(own(g), rock);
    mesh.name = "dragons.rock";
    object.add(mesh);
  }

  const wind = { value: 0 };
  const lit = new Map<string, THREE.MeshBasicMaterial>();
  const embers: THREE.MeshLambertMaterial[] = [];
  const dressed = (name: string, m: Model): Model => ({
    ...m,
    parts: m.parts.flatMap((part) => {
      const { name: stuff, color } = part.material;
      if (!stuff.includes(SHINES)) {
        const material = own(clearOfHaze(warmed(part.material.clone(), fires)));
        if (name === FLAG.model) inWind(material, wind, FLAG.cloth);
        if (stuff.startsWith(SMOULDER.stuff)) embers.push(material);
        return [{ geometry: name === FLAG.model ? own(finer(part.geometry, FLAG.cell, FLAG.cloth.from)) : part.geometry, material }];
      }
      if (BURNS.test(name)) return [];
      const made = lit.get(stuff) ?? own(clearOfHaze(new THREE.MeshBasicMaterial({ color })));
      lit.set(stuff, made);
      return [{ geometry: part.geometry, material: made as unknown as THREE.MeshLambertMaterial }];
    }),
  });
  const byModel = new Map<string, Thing[]>();
  for (const t of things()) byModel.set(t.model, [...(byModel.get(t.model) ?? []), t]);
  for (const [name, list] of byModel)
    model(name, (m) => {
      if (gone) return;
      const largest = Math.max(...list.map((t) => t.scale));
      for (const mesh of stand(dressed(name, m), list.map((t) => ({ at: [xOf(t.u), GROUND_TOP + t.y, t.z] as const, scale: t.scale, turn: t.turn })), STOOD)) {
        mesh.name = name;
        byHeight(mesh, m, largest, { body: WHOLE.test(name) && "seen" });
        own(mesh);
        object.add(mesh);
      }
    });

  // the dragons on the perches: they sit still, breathe and look about
  const sitting: BlockBeast[] = [];
  let kind: BlockBeasts | null = null;
  model("dragon-sit", (m) => {
    if (gone) return;
    kind = own(blockBeasts(m, LIVING, (stuff) => clearOfHaze(warmed(stuff, fires))));
    for (const [n, { u, y, z, turn }] of SEATS.entries()) {
      const beast = kind.stand([xOf(u), GROUND_TOP + y, z], SEAT_SIZE, turn, n * 2.1);
      sitting.push(beast);
      object.add(beast.object);
    }
  });

  const burning = own(createDragonFires());
  const springs = own(createSprings());
  const mine = own(createMine(fires));
  object.add(burning.object, springs.object, mine.object);
  model("lantern", (m) => {
    if (gone) return;
    const scale = fitTo(m, LANTERN.high, LANTERN.wide);
    for (const mesh of stand(dressed("lantern", m), MINE_LANTERNS.map((l) => ({ at: [xOf(l.u), GROUND_TOP + mountainHigh(l.u, l.z), l.z] as const, scale, turn: 0 })), STOOD)) {
      byHeight(mesh, m, scale);
      own(mesh);
      object.add(mesh);
    }
  });

  const sparks = own(new THREE.InstancedMesh(own(new THREE.OctahedronGeometry(1)), own(clearOfHaze(new THREE.MeshBasicMaterial({ color: P.FIRE_SPARK }))), BOWLS.length * SPARKS.each));
  sparks.name = "dragons.sparks";
  object.add(sparks);
  const dummy = new THREE.Object3D();
  const rise = (time: number): void => {
    BOWLS.forEach(([u, z], b) => {
      const foot = GROUND_TOP + mountainHigh(u, z) + SPARKS.from * BOWL_SIZE;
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
      // (the forms of the sitting dragons for afar are made one in a frame)
      kind?.lighten();
      stone.shine(tick.night);
      for (const e of embers) e.emissiveIntensity = SMOULDER.day + (SMOULDER.night - SMOULDER.day) * tick.night;
      // the light of the fires is seen by night, and it flickers
      const now = tick.still ? 0 : tick.time;
      wind.value = now;
      fires.power.value = (LIGHT.day + (LIGHT.night - LIGHT.day) * tick.night) * (1 + LIGHT.flicker * (Math.sin(now * 7.3) + Math.sin(now * 11.9 + 1)) * HALF);
      for (const beast of sitting) beast.live(now, tick.night);
      burning.advance(tick);
      springs.advance(tick);
      mine.advance(tick);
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
