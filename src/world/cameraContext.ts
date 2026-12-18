import { createContext } from "react";
import type { CameraTool } from "./cameraMove";

/**
 * what the page tells the world about the camera tools, without each page passing it down: which tool one finger works
 * (`tool`), the call that says the child chose another by a key (`onTool`), a number that brings the camera home when it
 * changes (`recall`), and the name of the text that tells a reader of the screen which keys move the camera (`describedBy`).
 * the page that holds the panel of tools gives it; a world with none about it is turned by one finger.
 */
export type CameraControlState = {
  tool: CameraTool;
  onTool?: (tool: CameraTool) => void;
  recall: number;
  describedBy?: string;
};

export const CameraControlContext = createContext<CameraControlState>({ tool: "rotate", recall: 0 });
