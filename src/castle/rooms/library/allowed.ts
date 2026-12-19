/**
 * the pairs of things of the library that are meant to enter one another more than 0.02, as "a|b" in any order. the list is short, and each pair says why:
 *
 *   door-leaves|wall          the two leaves of the open door stand against the wall, their hinge edge 0.05 in it
 *   wall|window.south         the gold lines of the south wall run across the window and through its lattice
 *   window-seat|window.north  the curtain of the bay window hangs behind the end of the seat, 0.05 into it
 *   fireplace|wall            the dark back of the fireplace is 0.05 into the west wall behind it
 */
export const ENTERING: readonly string[] = ["door-leaves|wall", "wall|window.south", "window-seat|window.north", "fireplace|wall"];
