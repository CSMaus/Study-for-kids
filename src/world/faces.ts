import * as THREE from "three";
import { paintedTexture } from "../look/faces";
import { lookMode } from "../look/mode";
import { SEE_THROUGH, TILE, faceTextures, paint } from "./materials";
import * as P from "./palette";
import { lone, pixelTexture, type Holding } from "./shared";

/**
 * the textures and materials of the faces of the world's blocks, on the one shelf of the page (shared.ts): the village's kit, the site of the castle and the doors of the houses ask for a face
 * by its name and get the very texture and material every other one got for it, made the one way the world makes them.
 */

/** how much of a block of water is seen, as the block of the castle's fountains has it (castle/outer/water.ts): its points are partly clear, as in a game of blocks */
export const WATER_OPACITY = 0.8;

/** the texture of a face: its pixels sharp when it is near and smoothed between levels of detail when it is far, so it does not glitter when the camera or a thing moves */
/** the old picture of a face, of pixels, in either look: for what reads the pixels themselves (the tiles of the numbers of the sandbox) */
export function pixelTextureOf(id: string, anisotropy = 1): THREE.DataTexture {
  return pixelTexture(paint(id), TILE, TILE, { clamp: true, srgb: true, anisotropy });
}

export function textureOf(id: string, anisotropy = 1): THREE.Texture {
  // the new look (src/look) has painted pictures of the faces; where it has none, or the look is the old one, the picture is the old one of pixels
  const painted = lookMode() === "new" ? paintedTexture(id, anisotropy) : null;
  return painted ?? pixelTexture(paint(id), TILE, TILE, { clamp: true, srgb: true, anisotropy });
}

const textureKey = (id: string, anisotropy: number): string => `world.texture|${id}|${anisotropy}`;
/** the faces that are seen through: the water */
const seeThrough = new Set(SEE_THROUGH.map((id) => faceTextures(id).side));
const WINDOW = "window";

/** the texture of a face, held by `holding` until it lets go */
export function faceTexture(holding: Holding, id: string, anisotropy: number): THREE.Texture {
  return holding.take(textureKey(id, anisotropy), () => lone(textureOf(id, anisotropy)));
}

/**
 * the material of a face, held by `holding` until it lets go. the panes of a window may shine (by night the world turns their light up), and the water lets what is behind it be drawn.
 * the material holds its texture on the shelf for as long as it is there itself
 */
export function faceMaterial(holding: Holding, id: string, anisotropy: number): THREE.MeshLambertMaterial {
  return holding.take(`world.face|${id}|${anisotropy}`, () => {
    const key = textureKey(id, anisotropy);
    const map = holding.shelf.take(key, () => lone(textureOf(id, anisotropy)));
    const material = new THREE.MeshLambertMaterial({ map });
    if (id === WINDOW) {
      material.emissive = new THREE.Color(P.GLASS_GLOW);
      material.emissiveIntensity = 0;
    }
    if (seeThrough.has(id)) {
      material.transparent = true;
      material.opacity = WATER_OPACITY;
      material.depthWrite = false;
    }
    return {
      value: material,
      dispose: () => {
        material.dispose();
        holding.shelf.give(key);
      },
    };
  });
}
