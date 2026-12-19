/**
 * the pairs of things of the music room that are meant to enter one another more than 0.02, as "a|b" in any order. the list is short, and each pair says why:
 *
 *   door-leaves|wall          the two leaves of the open door stand against the wall, their hinge edge 0.05 in the stone beside the doorway
 *   tapestry|wall             the knobs of the tapestry's rod are 0.03 into the west wall, as the prototype hangs it
 *   wall|window.north         the gilt line of the north wall (0.07 thick, so that its face is not in the plane of the glass) runs across the window and through its lattice
 *   wall|window.south         the same on the south wall
 *   wall|window.east          the same on the east wall
 */
export const ENTERING: readonly string[] = ["door-leaves|wall", "tapestry|wall", "wall|window.north", "wall|window.south", "wall|window.east"];
