import * as THREE from "three";
import { lone, pixelTexture, type Holding } from "./shared";
import { WIND_SIDE, WIND_TIME, windPixels } from "./wind";

/** the picture of the wind (wind.ts) on the one shelf of the page: smooth, repeated over the ground */
export function windMapOf(holding: Holding): THREE.DataTexture {
  return holding.take("world.wind", () => lone(pixelTexture(windPixels(), WIND_SIDE, WIND_SIDE, { smooth: true, mipmaps: false })));
}

/** the uniforms a material that leans in the wind gives its shader (WIND_GLSL): the picture, and the one time of the page */
export function windUniforms(holding: Holding): { windMap: { value: THREE.Texture }; windTime: { value: number } } {
  return { windMap: { value: windMapOf(holding) }, windTime: WIND_TIME };
}
