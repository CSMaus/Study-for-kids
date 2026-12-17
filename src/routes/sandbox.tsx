import { createFileRoute } from "@tanstack/react-router";
import { Sandbox } from "@/components/Sandbox";

export const Route = createFileRoute("/sandbox")({
  component: Sandbox,
});
