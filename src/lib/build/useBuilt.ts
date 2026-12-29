import { useMemo } from "react";
import { useStore } from "@/lib/store";
import { PLOT_SPECS } from "./ground";
import type { Built, Stock } from "./plots";
import { BUILD_FIELD, SANDBOX_RECORD, builtOf, learntOf, stockOf } from "./record";

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/**
 * what the child built on the plots of the village, as the store holds it. it is the very same object while the text of the record is the same, so the village is not laid again when
 * another record of the game is written (the place of the hero, a lesson)
 */
export function useBuilt(): Built {
  const text = useStore((s) => {
    const record = s.progress[SANDBOX_RECORD];
    return isRecord(record) && typeof record[BUILD_FIELD] === "string" ? record[BUILD_FIELD] : null;
  });
  return useMemo(() => builtOf(text === null ? null : { [BUILD_FIELD]: text }, PLOT_SPECS), [text]);
}

/** the stock of earned materials, as the store holds it (the same object while the text of the record is the same) */
export function useStock(): Stock {
  const text = useStore((s) => {
    const record = s.progress[SANDBOX_RECORD];
    return isRecord(record) && typeof record[BUILD_FIELD] === "string" ? record[BUILD_FIELD] : null;
  });
  return useMemo(() => stockOf(text === null ? null : { [BUILD_FIELD]: text }), [text]);
}

/** what the child has done alone of the things the hand shows, as the store holds it */
export function useLearnt(): readonly string[] {
  const text = useStore((s) => learntOf(s.progress[SANDBOX_RECORD]).join(" "));
  return useMemo(() => (text ? text.split(" ") : []), [text]);
}
