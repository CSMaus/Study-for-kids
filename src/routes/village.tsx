import { createFileRoute } from "@tanstack/react-router";
import { Village } from "@/components/Village";

// the village seen from above with the list of its themes: the first page of the app before the app became the game. no screen of the game leads here; the address is kept for the checks
// of the village's picture and of its labels
export const Route = createFileRoute("/village")({
  component: Village,
});
