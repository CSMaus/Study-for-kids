import { createContext } from "react";

/**
 * what the page tells the world about the camera without each page passing it down: a number that brings the camera home
 * when it changes (`recall`), and the name of the text that tells a reader of the screen which keys move the camera
 * (`describedBy`). the page that holds the panel of camera buttons gives it.
 */
export type CameraControlState = {
  recall: number;
  describedBy?: string;
};

export const CameraControlContext = createContext<CameraControlState>({ recall: 0 });
