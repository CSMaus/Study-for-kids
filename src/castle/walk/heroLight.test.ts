import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { lightAt } from "@/world/daylight";
import { AMBIENT_DAY_LEVEL, SUN_DAY_LEVEL } from "../kit/roomStage";
import data from "./hero.json";
import { createHeroBody, HERO_ROOM_GAIN } from "./heroBody";

/**
 * the hero in a room is drawn in the world's way by its own material (heroBody.ts): a room writes what a material gives to the screen as it is, so the hero's material turns its colour to the
 * screen's itself, and is lit HERO_ROOM_GAIN more, as the day light of a room is weaker than the village's. the colours of every palette of the editor are held to the village's in
 * src/lib/heroLight.test.ts (the castle does not read the game's files).
 */

/** how far the gain may be from the share of the village's light to the room's, in parts of the share */
const GAIN_WITHIN = 0.1;

describe("The hero's material in a room", () => {
  it("takes the gain of the room as the room's day light is weaker than the village's", () => {
    const day = lightAt(0);
    for (const share of [day.ambient / AMBIENT_DAY_LEVEL, day.sun / SUN_DAY_LEVEL]) expect(Math.abs(HERO_ROOM_GAIN - share) / share).toBeLessThan(GAIN_WITHIN);
  });

  it("turns the colour to the screen's itself in a room only, and its colours are always the world's", () => {
    const shirtHex = data.colours.shirt;
    const body = createHeroBody();
    const materials = new Set<THREE.MeshLambertMaterial>();
    body.object.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.material instanceof THREE.MeshLambertMaterial) materials.add(mesh.material);
    });
    const shirt = [...materials].find((m) => `#${m.color.getHexString(THREE.SRGBColorSpace)}` === shirtHex);
    expect(shirt).toBeDefined();
    const shader = { uniforms: {} as Record<string, { value: number }>, fragmentShader: "void main() {\n#include <colorspace_fragment>\n}", vertexShader: "" };
    shirt?.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, undefined as unknown as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain("sRGBTransferOETF");
    expect(shader.uniforms.heroEncode.value).toBe(0);
    expect(shader.uniforms.heroGain.value).toBe(1);
    body.setRaw(true);
    expect(shader.uniforms.heroEncode.value).toBe(1);
    expect(shader.uniforms.heroGain.value).toBe(HERO_ROOM_GAIN);
    expect(`#${shirt?.color.getHexString(THREE.SRGBColorSpace)}`).toBe(shirtHex);
    body.setRaw(false);
    expect(shader.uniforms.heroEncode.value).toBe(0);
    expect(shader.uniforms.heroGain.value).toBe(1);
    body.dispose();
  });
});
