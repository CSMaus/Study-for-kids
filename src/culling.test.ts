import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createOuterCastle } from "@/castle/outer/castle/castle";
import { PART_IDS } from "@/castle/outer/castle/data";
import { createSite } from "@/castle/outer/site/site";
import { Library } from "@/castle/kit/library";
import { OUTSIDE_VIEW, skyOutlook } from "@/castle/kit/outlook";
import { realizeRoom } from "@/castle/kit/realize";
import { builtRooms, loadRoom } from "@/castle/rooms/registry";

/**
 * what is behind the camera is not drawn: every mesh of the world and of the castle is culled by its bounds (three.js leaves out what is out of the camera's sight), and a batch whose
 * instances move or grow has its bounds counted again from where they stand. only the few things named here are drawn whatever the camera looks at, each for its reason.
 */

/** the files that may draw a thing whatever the camera looks at, how many such things each has, and why */
const DRAWN_ALWAYS: Record<string, { count: number; why: string }> = {
  "./world/view.ts": { count: 1, why: "the clouds: one batch over the whole sky that drifts; it is always partly in sight, and its bounds would be counted again every frame for nothing" },
  "./world/lensPass.ts": { count: 1, why: "the pass of the lens: one plane over the whole screen" },
  "./world/example/debris.ts": { count: 1, why: "the pieces that fly apart in the sandbox's example (its own module)" },
  "./castle/surround/surround.ts": { count: 1, why: "the view of a side behind the windows: far wider than a window, its mask decides whether it is drawn" },
  "./castle/dragon/fire.ts": { count: 1, why: "the dragon's flames fly free of the dragon, every frame anew" },
  "./world/grassView.ts": { count: 1, why: "the grass: its tiles are one pool of meshes moved under the camera every frame, and the field culls its tiles by the camera itself (a tile out of sight is not drawn)" },
  "./castle/walk/mapshot.ts": { count: 1, why: "the mark of no size by which the walk learns the renderer: it must be met in every drawing" },
  "./castle/walk/splash.ts": { count: 1, why: "the drops of a splash fly free of the hero, every frame anew (and none is drawn when there is no splash)" },
  "./castle/outer/dragons/fires.ts": { count: 1, why: "the far tongues of the fires of the dragons: one small batch over the whole mountain; it learns the place of the camera while it is drawn, so it must be met in every drawing" },
  "./castle/burrow/hall/thingsLife.ts": { count: 1, why: "the motes of dust in the beam of the burrow's hall: the vertex shader lifts each along the beam, out of the bounds of where its points lie" },
  "./castle/outer/site/stumpView.ts": { count: 1, why: "the crumbs of bark and the sparks of the old stump: a few small boxes that fly free of where they are kept, there only while they fly (hidden otherwise)" },
  "./lib/build/site.ts": { count: 1, why: "the plot the child builds on: its batches of blocks, its crumbs and its grid are written anew at every move, over one plot the camera stands over; one helper marks them all" },
  "./world/travel/engine.ts": {
    count: 1,
    why: "the passage of cubes: its one batch of blocks, its sparks, the ground behind the whirl, the rune, the portal's ring, the tornado's column and swarm, the hero's figure and the planes of blur and bloom are placed by the vertex shader in the camera's own space (or cover the whole screen); their geometry has no bounds of where they are, and they are drawn only while a passage goes. one helper marks them all",
  },
};

const sources = import.meta.glob<string>(["./**/*.{ts,tsx}", "!./**/*.test.{ts,tsx}"], { query: "?raw", import: "default", eager: true });

/** the meshes under a root that are drawn whatever the camera looks at */
const unculled = (root: THREE.Object3D, allowed: (o: THREE.Object3D) => boolean = () => false): string[] => {
  const out: string[] = [];
  root.traverse((o) => {
    const drawn = (o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints;
    if (drawn && !o.frustumCulled && !allowed(o)) out.push(`${o.type} ${o.name}`);
  });
  return out;
};

/** whether the bounds of a batch hold every instance of it (bounds not yet counted hold them: they are counted when asked for) */
const boundsHold = (mesh: THREE.InstancedMesh): boolean => {
  if (!mesh.boundingSphere) return true;
  const sphere = mesh.boundingSphere;
  const m = new THREE.Matrix4();
  const box = new THREE.Box3();
  mesh.geometry.computeBoundingBox();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    box.copy(mesh.geometry.boundingBox as THREE.Box3).applyMatrix4(m);
    if (box.isEmpty()) continue;
    const corners = [box.min, box.max].flatMap((a) => [box.min, box.max].flatMap((b) => [box.min, box.max].map((c) => new THREE.Vector3(a.x, b.y, c.z))));
    if (corners.some((p) => sphere.distanceToPoint(p) > 1e-3)) return false;
  }
  return true;
};

describe("What is behind the camera", () => {
  it("is drawn by no file but those named, each for its reason", () => {
    const found: Record<string, number> = {};
    for (const [name, text] of Object.entries(sources)) {
      const n = (text.match(/frustumCulled\s*=\s*false/g) ?? []).length;
      if (n > 0) found[name] = n;
    }
    expect(found).toEqual(Object.fromEntries(Object.entries(DRAWN_ALWAYS).map(([k, v]) => [k, v.count])));
  });

  it("is culled in every room of the castle, but the views behind the windows and the dragon's flames", async () => {
    for (const id of builtRooms()) {
      const lib = new Library();
      const scene = realizeRoom(await loadRoom(id), lib, skyOutlook(lib));
      const always = (o: THREE.Object3D): boolean => o.name === "dragon.fire" || o.userData[OUTSIDE_VIEW] === true;
      expect(unculled(scene.root, always), id).toEqual([]);
      scene.dispose();
      lib.dispose();
    }
  });

  it("is culled on the site and on the castle seen from outside, and a part that grows keeps bounds that hold all its blocks", () => {
    const site = createSite();
    const castle = createOuterCastle();
    // (the crumbs and the sparks of the old stump fly free of where they are kept: named in `DRAWN_ALWAYS`)
    expect(unculled(site.object, (o) => o.name === "stump.crumbs" || o.name === "stump.sparks")).toEqual([]);
    castle.setBuilt([...PART_IDS], true);
    const tick = { time: 0, dt: 0.1, still: false, night: 0 };
    for (let n = 0; n < 30; n++) {
      tick.time += tick.dt;
      castle.advance(tick);
      castle.object.traverse((o) => {
        const batch = o as THREE.InstancedMesh;
        if (!batch.isInstancedMesh) return;
        // bounds the screen asked for in a frame before must still hold the blocks where they stand now; then the screen asks for them in this frame
        expect(boundsHold(batch)).toBe(true);
        if (!batch.boundingSphere) batch.computeBoundingSphere();
      });
    }
    expect(unculled(castle.object)).toEqual([]);
    site.dispose();
    castle.dispose();
  });
});
