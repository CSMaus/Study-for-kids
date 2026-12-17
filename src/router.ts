import { createRouter } from "@tanstack/react-router";
import type { RouterHistory } from "@tanstack/react-router";
import { ErrorNotice, PendingNotice } from "@/components/Notices";
import { routeTree } from "@/routeTree.gen";

/**
 * the router of the app, made once by boot.tsx and by each test with a history of its own. the three states a
 * page can be in besides ready (loading, failed, missing) are the router's defaults, so no page has to write them.
 */
export function createAppRouter(options: { history?: RouterHistory; basepath?: string } = {}) {
  return createRouter({
    routeTree,
    defaultPreload: "intent",
    defaultPendingComponent: PendingNotice,
    defaultErrorComponent: ErrorNotice,
    ...options,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
