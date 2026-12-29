import { createContext } from "react";

/**
 * what the page tells the world about the camera without each page passing it down: a number that brings the camera home
 * when it changes (`recall`), and the name of the text that tells a reader of the screen which keys move the camera
 * (`describedBy`). the page that holds the panel of camera buttons gives it.
 */
export type CameraControlState = {
  recall: number;
  describedBy?: string;
  /** told when the player has moved the camera from where it was put, and when it is led or home again: the button that brings the view back is shown by it where it is not always there */
  onMoved?: (moved: boolean) => void;
};

export const CameraControlContext = createContext<CameraControlState>({ recall: 0 });
