import { createFileRoute } from "@tanstack/react-router";
import { Castle } from "./castle";

// the first page is the game: its start screen (the main menu over the picture of the castle). the address is taken as it is, as the page of the castle takes it
export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => search,
  component: Castle,
});
