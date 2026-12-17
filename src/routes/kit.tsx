import { createFileRoute, redirect } from "@tanstack/react-router";
import { Page } from "@kit/index";
import { Suspense, lazy } from "react";

// the kit preview exists only in development: every element the kit has, under the config as it
// stands. in a build the address sends the reader home.
const Gallery = import.meta.env.DEV ? lazy(() => import("@kit/preview/Gallery").then((m) => ({ default: m.Gallery }))) : () => null;

export const Route = createFileRoute("/kit")({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw redirect({ to: "/" });
  },
  component: KitPreview,
});

function KitPreview() {
  return (
    <Page>
      <Suspense fallback={null}>
        <Gallery />
      </Suspense>
    </Page>
  );
}
