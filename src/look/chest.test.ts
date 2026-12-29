import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { chestGeometry } from "./chest";

const FORM = { at: [0, 0, 0] as const, wide: 1.2, deep: 0.8, body: 0.55, lid: 0.35, proud: 0.03, wall: 0.07 };
/** how far the soft edges and the lock may stand out of the room of the chest */
const HAIR = 0.005;
const LOCK = 0.06;

const boundsOf = (g: THREE.BufferGeometry): THREE.Box3 => {
  g.computeBoundingBox();
  return g.boundingBox as THREE.Box3;
};

describe("The chest of the new look", () => {
  it("keeps to the room of its form, is hollow, and its lid thrown back a quarter turn stands behind the rim and goes into nothing", () => {
    const { body, lid } = chestGeometry(THREE, FORM, () => new THREE.Color(1, 1, 1));
    const front = FORM.deep / 2 + FORM.proud;
    const b = boundsOf(body);
    expect([...b.min.toArray(), ...b.max.toArray()].every(Number.isFinite)).toBe(true);
    expect(b.min.y).toBeGreaterThanOrEqual(-HAIR);
    expect(b.max.y).toBeLessThanOrEqual(FORM.body + HAIR);
    expect(b.max.z).toBeLessThanOrEqual(front + LOCK + 0.01 + HAIR);
    // hollow: over its floor nothing is drawn between its walls
    const p = body.attributes.position;
    for (let i = 0; i < p.count; i++) expect(p.getY(i) > FORM.wall + HAIR && Math.abs(p.getX(i)) < FORM.wide / 2 - FORM.wall - HAIR && Math.abs(p.getZ(i)) < FORM.deep / 2 - FORM.wall - HAIR).toBe(false);
    // shut, the lid lies on the rim; it is told from its hinge
    const shut = boundsOf(lid);
    expect(shut.min.y).toBeGreaterThanOrEqual(-HAIR);
    expect(shut.min.z).toBeGreaterThanOrEqual(-HAIR);
    expect(shut.max.y).toBeCloseTo(FORM.lid + FORM.proud, 1);
    // open, it stands over the hinge, all of it behind the rim
    const open = boundsOf(lid.clone().rotateX(-Math.PI / 2));
    expect(open.min.y).toBeGreaterThanOrEqual(-HAIR);
    expect(open.max.z).toBeLessThanOrEqual(HAIR);
    expect(open.max.y).toBeGreaterThan(FORM.deep);
  });
});
