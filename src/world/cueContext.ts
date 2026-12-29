import { createContext } from "react";
import type { Picture } from "./vocabulary";

/**
 * the picture that is about to be built, given while a right answer is held (cue.ts), and null at every other time: the world lights up the place of what is new in it. whoever runs a lesson
 * gives it, so no page passes it down
 */
export const BuildCueContext = createContext<Picture | null>(null);
