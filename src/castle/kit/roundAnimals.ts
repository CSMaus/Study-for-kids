import * as THREE from "three";
import { roundPet, type RoundPet } from "@/look/roundPets";
import type { Live } from "../types";

/** a round cat or rabbit of a room: where its feet are, which way it looks (0 is along +z, a quarter turn along +x), and how large it is against the ones outside */
export type RoomAnimal = Omit<RoundPet, "raw"> & { at: readonly [number, number, number]; turn: number; scale: number };

/** the coats of white and cream that have no file of their own */
export const WHITE_CAT = { kind: "cat", coat: "white", fur: 0xfffaf3 } as const;
export const CREAM_CAT = { kind: "cat", coat: "cream", fur: 0xf3dcb4 } as const;
export const WHITE_RABBIT = { kind: "bunny", coat: "white", pose: "sit" } as const;

/** the still animals of a room in the new look, one mesh each; a room draws its colours as they are written, so theirs are made so too */
export function roundAnimals(list: readonly RoomAnimal[]): Live {
  const object = new THREE.Group();
  const stuff = new THREE.MeshLambertMaterial({ vertexColors: true });
  const shapes: THREE.BufferGeometry[] = [];
  let left = false;
  for (const { at, turn, scale, ...pet } of list)
    roundPet({ ...pet, raw: true }, (shape) => {
      if (left) return shape.dispose();
      shapes.push(shape);
      const mesh = new THREE.Mesh(shape, stuff);
      mesh.position.set(...at);
      mesh.rotation.y = turn;
      mesh.scale.setScalar(scale);
      object.add(mesh);
    });
  return {
    object,
    release() {
      left = true;
      shapes.forEach((s) => s.dispose());
      stuff.dispose();
    },
  };
}
