import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";

const QUERY = "(prefers-reduced-motion: reduce)";

/** whether motion is cut down: the reader's own setting when there is one, else the system's */
export function resolveMotion(setting: boolean | null, system: boolean): boolean {
  return setting ?? system;
}

/** whether the system asks for less motion, kept current as it changes */
function useSystemReduced(): boolean {
  const [reduced, setReduced] = useState(() => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(QUERY).matches : false));
  useEffect(() => {
    if (!window.matchMedia) return;
    const query = window.matchMedia(QUERY);
    const follow = () => setReduced(query.matches);
    follow();
    query.addEventListener("change", follow);
    return () => query.removeEventListener("change", follow);
  }, []);
  return reduced;
}

/**
 * whether the page shows less motion. every moving thing (the camera's sway, a block that falls, an animal that
 * walks) asks this and holds still when it is true; the kit's sheet follows the same answer through data-motion
 * on the html element (useMotionAttribute, called once by the shell).
 */
export function useReducedMotion(): boolean {
  const setting = useStore((s) => s.settings.reducedMotion);
  return resolveMotion(setting, useSystemReduced());
}

/** writes the answer of useReducedMotion onto the html element as data-motion="reduced" or "full", which the kit's sheet follows */
export function useMotionAttribute(): void {
  const reduced = useReducedMotion();
  useEffect(() => {
    document.documentElement.dataset.motion = reduced ? "reduced" : "full";
  }, [reduced]);
}
