/**
 * the app itself, brought in by main.tsx once the catalogue is ready.
 */
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { applyMode, applyPalette, KIT_CASE, kitTheme } from "@kit/index";
import { createAppRouter } from "@/router";
import "@/lib/castle"; // puts the join of the record `castle` in the store of every tab, whichever page it shows (the pure join only: no plan, no rooms, no three)
import "@/lib/build/store"; // the same for the record `sandbox`: what the child built on the plots of the village (the pure join only)
import { givePageClock } from "@/lib/pageClock";

// the clock of the page, for the world and the castle that read none of their own (two small files: no three, no castle of its own)
givePageClock();

// the one case of the kit, which the sheet follows. the page is always light: the dark palette stays in the kit
// and nothing in the app switches to it
document.documentElement.dataset.case = KIT_CASE;
applyMode("light");
if (kitTheme.palettes && kitTheme.palette) applyPalette(kitTheme.palette);

// the site can live under a path, as on GitHub Pages (/Study-for-kids/); vite's base, set by
// VITE_BASE at build time, is the router's base too
const router = createAppRouter({ basepath: import.meta.env.BASE_URL.replace(/\/$/, "") || "/" });

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
}
