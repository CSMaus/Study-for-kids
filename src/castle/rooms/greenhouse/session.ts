import * as THREE from "three";
import { GLASS } from "../../kit/effects";
import { Library } from "../../kit/library";
import { deepOutlook, skyOutlook, type Outlook } from "../../kit/outlook";
import { PLANTS, type PlantKey } from "./pictures";

/**
 * what the things of the greenhouse that the kit's builder has no word for (the pool, the glass walls, the plants) draw with. the room's builder gives them no
 * library, so they borrow one: a library of the greenhouse's own, with the sky the glass walls show and the materials of the plants. it is made when the first of
 * them is drawn and let go when the last of them is released, so the textures are painted once for the room and freed when the room is left.
 */

export type Held = {
  lib: Library;
  /** the view the glass walls show: the deep outlook of the walk when the room was made with it (kit/outlook.ts, `deepOutlook`), else the kit's stub, as the prototype's walls showed it */
  sky: Outlook;
  /** whether `sky` is the deep outlook, which brings its own night */
  deep: boolean;
  /** the material of a plant: Lambert, with holes (alpha test), both sides seen, and a picture that repeats and has sharp pixels */
  plant(key: PlantKey): THREE.MeshLambertMaterial;
  /** the glints of glass laid over the panes of the walls */
  glass(): THREE.MeshBasicMaterial;
  /** let go; the library is freed when every hold has been given back */
  give(): void;
};

type Open = { lib: Library; sky: Outlook | null; uses: number; plants: Map<PlantKey, THREE.MeshLambertMaterial>; glass: THREE.MeshBasicMaterial | null };
let open: Open | null = null;

export function hold(): Held {
  if (!open) {
    const lib = new Library();
    open = { lib, sky: null, uses: 0, plants: new Map(), glass: null };
  }
  const s = open;
  s.uses++;
  let given = false;
  const deep = deepOutlook();
  return {
    lib: s.lib,
    sky: deep ?? (s.sky ??= skyOutlook(s.lib)),
    deep: deep !== null,
    plant(key) {
      const known = s.plants.get(key);
      if (known) return known;
      const p = PLANTS[key];
      // the picture repeats (a clamped edge gives stripes) and its pixels stay sharp near and far, as the prototype set it
      const map = s.lib.picture(p.id, p.width, p.height, p.paint, { clamp: false, mipmaps: false });
      map.minFilter = THREE.NearestFilter;
      const m = s.lib.keep(new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide }));
      s.plants.set(key, m);
      return m;
    },
    glass() {
      if (!s.glass) {
        const map = s.lib.picture(GLASS.id, GLASS.width, GLASS.height, GLASS.paint, { smooth: false });
        s.glass = s.lib.keep(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
      }
      return s.glass;
    },
    give() {
      if (given) return;
      given = true;
      s.uses--;
      if (s.uses > 0) return;
      s.lib.dispose();
      if (open === s) open = null;
    },
  };
}
