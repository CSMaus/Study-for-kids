import type * as THREE from "three";

/**
 * the picture of a place from straight above (the small map of the walk): what is shown in it for the one drawing it is made with. the hero is not in it, and a group the camera hides only
 * because it stands between the camera and the hero (`MAP_ALWAYS`, the near wall of a room) is in it all the same, so the picture does not depend on where the camera stood.
 */

/** a mark in `userData`: a group whose being hidden is the camera's doing only (a wall the camera is beyond): the picture from above shows it */
export const MAP_ALWAYS = "mapAlways";
/** a mark in `userData`: a group the picture from above never shows (the blades of grass: from above they would be a noise of points over the ground, and the ground's own picture is the grass there) */
export const MAP_NEVER = "mapNever";

/**
 * runs `draw` with the scene as the picture from above shows it: what is in `leave` hidden, every group marked `MAP_NEVER` hidden, every group marked `MAP_ALWAYS` shown; afterwards
 * everything is as it was. gives what `draw` gives
 */
export function asSeenFromAbove<T>(root: THREE.Object3D, leave: readonly THREE.Object3D[], draw: () => T): T {
  const never: THREE.Object3D[] = [];
  const shown: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (o.userData[MAP_ALWAYS] === true && !o.visible) shown.push(o);
    if (o.userData[MAP_NEVER] === true) never.push(o);
  });
  const hidden = [...leave, ...never].filter((o) => o.visible);
  hidden.forEach((o) => (o.visible = false));
  shown.forEach((o) => (o.visible = true));
  try {
    return draw();
  } finally {
    hidden.forEach((o) => (o.visible = true));
    shown.forEach((o) => (o.visible = false));
  }
}
