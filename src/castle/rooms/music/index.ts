import type { RoomModule } from "../../types";
import { build } from "./build";
import { data } from "./data";

export const room: RoomModule = { data, build };
