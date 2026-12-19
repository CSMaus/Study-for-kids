/**
 * the pairs of things of the bedroom that are meant to enter one another more than 0.02, as "a|b" in any order. the list is short, and each pair says why:
 *
 *   bed|wall                  the stone step of the bed is 0.15 into the west wall, so no seam shows between the step and the wall
 *   flower|wall               the leaves of the flower in the corner reach 0.15 into the south wall
 *   lantern|wall              the base of the lantern in the corner is 0.05 into the south wall
 *   door-leaves|wall          the two leaves of the open door stand against the wall, their hinge edge 0.05 in it
 *   wall|wardrobe             the wardrobe stands against the north wall, the gilt line of the wall (0.07 thick) behind its top 0.10 into it
 *   wall|window.north         the gilt line of the north wall runs across the window and through its lattice
 *   wall|window.west          the same on the west wall
 *   desk|window.north         the curtain of the north window hangs behind the end of the desk, 0.10 into it
 *   wardrobe|window.north     the curtain of the north window hangs behind the end of the wardrobe, 0.10 into it
 *   chest|window.west         the curtain of the west window hangs behind the chest, 0.10 into it
 */
export const ENTERING: readonly string[] = ["bed|wall", "flower|wall", "lantern|wall", "door-leaves|wall", "wall|wardrobe", "wall|window.north", "wall|window.west", "desk|window.north", "wardrobe|window.north", "chest|window.west"];
