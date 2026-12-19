import type { RoomModule } from "../../types";
import { build } from "./build";
import { data } from "./data";

/** the throne room: what the list of rooms (rooms/registry.ts) takes */
export const room: RoomModule = { data, build };
