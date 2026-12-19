/**
 * the pairs of things of the kitchen that are meant to enter one another more than 0.02, as "a|b" in any order. the list is short, and each pair says why:
 *
 *   door-leaves|wall        the two leaves of the open door stand against the wall, their hinge edge 0.04 in the stone beside the doorway
 *   sink|window.north       the copper tap of the sink and its spout pass through the gold sill of the window over it, as the prototype places them (0.10)
 */
export const ENTERING: readonly string[] = ["door-leaves|wall", "sink|window.north"];
