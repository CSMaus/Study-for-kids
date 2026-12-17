import { createFileRoute } from "@tanstack/react-router";
import { Village } from "@/components/Village";

export const Route = createFileRoute("/")({
  component: Village,
});
