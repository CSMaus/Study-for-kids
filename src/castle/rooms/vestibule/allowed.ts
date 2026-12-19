/**
 * the pairs of things of the vestibule that are meant to enter one another more than 0.02, as "a|b" in any order. each says why:
 *
 *   arch.west|wall, arch.east|wall   the foot of a pilaster of a niche's arch is 0.9 across and stands 0.2 into the wall of the niche beside it, as the prototype places it
 *   arch.east|window.niche-south-east  the east arch stands a block into the niche (the prototype puts it at 25.5, the west one at 4.5), and its pilaster is 0.12 into the
 *                                    frame of the window beside it
 *   door-leaves|wall                 the two leaves of the open entrance stand against the wall, their hinge edge 0.04 in the stone beside the doorway
 *   open.niche-west|seal.niche-west  never shown together: the sealed door is gone when the open one is there
 *   open.niche-east|seal.niche-east  the same on the east niche
 *   planter.west|stair.west          the corner of the leaves of a planter is 0.2 into the inner edge of a step block, as the prototype places the planter
 *   planter.east|stair.east          the same on the east stair
 *   wall|window.entry-west           the frame of a window by the entrance touches the end of the lintel over the doorway by 0.04
 *   wall|window.entry-east           the same on the east side
 */
export const ENTERING: readonly string[] = [
  "arch.west|wall",
  "arch.east|wall",
  "arch.east|window.niche-south-east",
  "door-leaves|wall",
  "open.niche-west|seal.niche-west",
  "open.niche-east|seal.niche-east",
  "planter.west|stair.west",
  "planter.east|stair.east",
  "wall|window.entry-west",
  "wall|window.entry-east",
];
