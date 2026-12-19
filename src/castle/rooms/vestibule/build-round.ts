import * as THREE from "three";
import type { Tick } from "@/world/guest";
import { dataTexture, raw } from "../../kit/library";
import { deepOutlook, type Outlook } from "../../kit/outlook";
import { Raster } from "../../kit/raster";
import { GOLD_PLAIN, GOLD_SPECULAR, WHITE } from "../../palette";
import type { Live } from "../../types";
import { data } from "./data";
import * as C from "./palette";
import { DOME_SIZE, SKY_SIZE, STAR_SIZE, paintDome, paintSky, paintStar } from "./pictures";

/**
 * the three things of the vestibule that the builder has no word for: the compass star on the floor (a plane with a picture, cut out round its edge), the
 * dome with its stars (a half sphere seen from inside, with a gold ring at its foot), and the sky seen through the open entrance (two planes, a day one and a
 * night one that fades in with the evening). each makes what it draws with and frees it when the room goes.
 */

/** the compass star: its size on the floor, how high above the floor it lies, and how strongly it shines by itself */
export const STAR = { size: 9.6, lift: 0.025, shine: 0.22, shininess: 60 } as const;
/** the dome: the radius of the half sphere and the height of its foot, the ring at its foot, and how fine the sphere is cut */
export const DOME = { radius: 6.4, height: 12.6, ring: 0.22, across: 28, up: 10, ringAcross: 6, ringAround: 36 } as const;
/** the sky in the entrance: the size of the doorway, how far outside the wall it hangs (the middle of the south wall cell), how far the night plane is in front of the day one, and where the sky picture begins */
export const ENTRANCE = { width: 2, height: 7, middle: 3.5, gap: 0.01, from: 0.5, span: 9 } as const;

const picture = (r: Raster, options: Parameters<typeof dataTexture>[3]): THREE.DataTexture => dataTexture(r.data, r.width, r.height, options);

/** the compass star at (x, z) on the floor */
export function makeStar(x: number, z: number): Live {
  const r = new Raster(STAR_SIZE, STAR_SIZE);
  paintStar(r);
  const map = picture(r, { clamp: true, mipmaps: false });
  const geometry = new THREE.PlaneGeometry(STAR.size, STAR.size);
  const material = new THREE.MeshPhongMaterial({ map, emissive: raw(WHITE), emissiveMap: map, emissiveIntensity: STAR.shine, transparent: true, alphaTest: 0.5, shininess: STAR.shininess, specular: raw(C.STAR.specular) });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, STAR.lift, z);
  return {
    object: mesh,
    release: () => {
      geometry.dispose();
      material.dispose();
      map.dispose();
    },
  };
}

/** the dome over the hall, with the gold ring at its foot, whose middle is at (x, z) */
export function makeDome(x: number, z: number): Live {
  const r = new Raster(DOME_SIZE[0], DOME_SIZE[1]);
  paintDome(r);
  const map = picture(r, { mipmaps: false });
  const group = new THREE.Group();
  const sphere = new THREE.SphereGeometry(DOME.radius, DOME.across, DOME.up, 0, Math.PI * 2, 0, Math.PI / 2);
  const sky = new THREE.MeshBasicMaterial({ map, side: THREE.BackSide });
  const dome = new THREE.Mesh(sphere, sky);
  dome.position.set(x, DOME.height, z);
  const torus = new THREE.TorusGeometry(DOME.radius, DOME.ring, DOME.ringAcross, DOME.ringAround);
  const gold = new THREE.MeshPhongMaterial({ color: raw(GOLD_PLAIN), shininess: 90, specular: raw(GOLD_SPECULAR) });
  const rim = new THREE.Mesh(torus, gold);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(x, DOME.height, z);
  group.add(dome, rim);
  return {
    object: group,
    release: () => {
      for (const t of [sphere, torus, sky, gold, map]) t.dispose();
    },
  };
}

/**
 * the entrance in the walk: the doorway is a window of the castle's deep view, looking south to the court and the gate (the same view the windows of the hall show on that side). the view is
 * told the night and the camera by the room's outlook each frame, so this has no frame of its own; the room's outlook is the one that was lent while the room was made
 */
function deepEntrance(outlook: Outlook, z: number): Live {
  const half = ENTRANCE.width / 2;
  const object = outlook.view({ axis: "z", pos: z, dir: -1, centre: 0, sill: 0, size: [ENTRANCE.width, ENTRANCE.height], shift: 0, faces: "s", room: "vestibule", grid: data.grid }, [
    [-half, 0],
    [-half, ENTRANCE.height],
    [half, ENTRANCE.height],
    [half, 0],
  ]);
  return { object };
}

/** the sky in the entrance, at the south wall: the day plane, and in front of it the night plane that shows as much as the evening is deep */
export function makeEntrance(z: number): Live {
  const deep = deepOutlook();
  if (deep) return deepEntrance(deep, z);
  const day = new Raster(SKY_SIZE[0], SKY_SIZE[1]);
  const night = new Raster(SKY_SIZE[0], SKY_SIZE[1]);
  paintSky(day, false);
  paintSky(night, true);
  const maps = [picture(day, { clamp: false, mipmaps: false }), picture(night, { clamp: false, mipmaps: false })];
  const materials = [new THREE.MeshBasicMaterial({ map: maps[0] }), new THREE.MeshBasicMaterial({ map: maps[1], transparent: true, opacity: 0 })];
  const group = new THREE.Group();
  const geometries = materials.map((_, i) => {
    const geometry = new THREE.PlaneGeometry(ENTRANCE.width, ENTRANCE.height);
    const uv = geometry.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, ENTRANCE.from + (uv.getX(k) * ENTRANCE.width) / ENTRANCE.span);
    const mesh = new THREE.Mesh(geometry, materials[i]);
    mesh.rotation.y = Math.PI;
    mesh.position.set(0, ENTRANCE.middle, z - i * ENTRANCE.gap);
    group.add(mesh);
    return geometry;
  });
  const frame = (tick: Tick): boolean => {
    materials[1].opacity = tick.night;
    return false;
  };
  return {
    object: group,
    frame,
    release: () => {
      for (const t of [...geometries, ...materials, ...maps]) t.dispose();
    },
  };
}
