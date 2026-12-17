import { useMemo } from "react";
import { parseProgress } from "@/lessons/engine";
import type { Progress } from "@/lessons/engine";
import { PROGRESS_NAME } from "@/lib/lessons";
import { useStore } from "@/lib/store";

/** the record of lessons and houses as the store holds it, read again whenever it changes, with whatever is wrong in it dropped */
export function useProgress(): Progress {
  const raw = useStore((s) => s.progress[PROGRESS_NAME]);
  return useMemo(() => parseProgress(raw), [raw]);
}
