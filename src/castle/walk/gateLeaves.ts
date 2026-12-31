import * as THREE from "three";
import { leafGeometry } from "@/look/builtHouse";
import { lookMode } from "@/look/mode";
import type { Guest, Tick } from "@/world/guest";
import { faceMaterial } from "@/world/faces";
import { faceTextures } from "@/world/materials";
import { Holding } from "@/world/shared";
import { GATE_OPEN, type Gate } from "./gates";

/**
 * the leaves of the doors of the village as a guest of the world (gates.ts says where they are and what they stop): each leaf is a mesh of its own on its hinge and turns toward open or shut in a
 * quarter of a second (at once with less motion). they are the only things of the village that move, so they stay out of the merged village and cost one call each.
 */

/** how fast a leaf turns: a quarter turn in a quarter of a second */
const GATE_TURN = Math.PI * 2;
/** the leaves were always drawn with the plainest smoothing of their pictures */
const LEAF_ANISOTROPY = 1;

export type GatesGuest = Guest & { set(id: string, open: boolean): void };

export function gatesGuest(gates: readonly Gate[]): GatesGuest {
  const group = new THREE.Group();
  group.name = "village-doors";
  const sides = faceTextures("doorLeaf");
  // the faces of a leaf are the world's own, from the one shelf of the page (world/faces.ts)
  const holding = new Holding();
  const face = faceMaterial(holding, sides.side, LEAF_ANISOTROPY);
  const edge = faceMaterial(holding, sides.top, LEAF_ANISOTROPY);
  // the faces of a box: +x, -x, +y, -y, +z, -z; the two broad faces show the leaf, the edges its top
  const materials = [edge, edge, edge, edge, face, face];
  const boards = lookMode() === "new" ? new THREE.MeshLambertMaterial({ vertexColors: true }) : null;
  const geometries: THREE.BufferGeometry[] = [];
  const leaves = new Map<string, { gate: Gate; pivot: THREE.Group; angle: number; want: number }>();
  for (const gate of gates) {
    const [w, h, t] = gate.size;
    // (in the new look a leaf is of boards with iron bands and a ring, as the shut one of the picture is)
    const geometry = boards ? leafGeometry(gate.size) : new THREE.BoxGeometry(w, h, t);
    geometries.push(geometry);
    const leaf = new THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>(geometry, boards ?? materials);
    leaf.position.set(w / 2, h / 2, -t / 2);
    const pivot = new THREE.Group();
    pivot.position.set(gate.hinge[0], gate.foot, gate.hinge[1]);
    pivot.rotation.y = gate.yaw;
    pivot.add(leaf);
    group.add(pivot);
    leaves.set(gate.id, { gate, pivot, angle: 0, want: 0 });
  }
  return {
    id: "village-doors",
    object: group,
    footprints: [],
    set(id, open) {
      const leaf = leaves.get(id);
      if (leaf) leaf.want = open ? GATE_OPEN : 0;
    },
    advance(tick: Tick) {
      let moved = false;
      for (const leaf of leaves.values()) {
        if (leaf.angle === leaf.want) continue;
        const step = GATE_TURN * tick.dt;
        leaf.angle = tick.still || Math.abs(leaf.want - leaf.angle) <= step ? leaf.want : leaf.angle + Math.sign(leaf.want - leaf.angle) * step;
        leaf.pivot.rotation.y = leaf.gate.yaw + leaf.angle;
        moved = true;
      }
      return moved;
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      boards?.dispose();
      holding.release();
    },
  };
}
