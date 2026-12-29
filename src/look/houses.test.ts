import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { framePanes } from "./houses";
import { nightShine, type Model } from "./models";

const FACES_OF_A_BOX = 36;

function house(): Model {
  const stuff = (name: string, userData = {}) => new THREE.MeshLambertMaterial({ name, userData });
  const wood = new THREE.BoxGeometry(1, 1, 1);
  wood.deleteAttribute("uv");
  wood.setAttribute("color", new THREE.Float32BufferAttribute(new Array(wood.attributes.position.count * 3).fill(1), 3));
  // a window of the front, thin along z
  const glass = new THREE.BoxGeometry(0.86, 1.86, 0.3).translate(2, 2.5, 3.45);
  glass.deleteAttribute("uv");
  const parts = [
    { geometry: wood, material: stuff("flat85") },
    { geometry: glass, material: stuff("paneGlow", { glow: 0.9, glowColor: 0xffe08a }) },
  ];
  return { parts, min: new THREE.Vector3(), max: new THREE.Vector3() };
}

describe("the windows of a house of the new look", () => {
  it("only the two faces of a pane are glass, its four sides belong to the frame, and a second call changes nothing", () => {
    const m = house();
    for (let call = 0; call < 2; call++) {
      framePanes(m);
      expect(m.parts[1].geometry.index?.count).toBe(FACES_OF_A_BOX / 3);
      expect(m.parts[0].geometry.index?.count).toBe(FACES_OF_A_BOX + (FACES_OF_A_BOX * 2) / 3);
    }
  });

  it("shine by night and not by day; what has no light of its own stays dark", () => {
    const m = house();
    const shine = nightShine(m);
    const [wood, glass] = m.parts.map((p) => p.material);
    shine(1);
    expect(glass.emissiveIntensity).toBeCloseTo(0.9);
    expect(glass.emissive.getHex()).toBe(0xffe08a);
    expect(wood.emissive.getHex()).toBe(0);
    shine(0);
    expect(glass.emissiveIntensity).toBe(0);
  });
});
