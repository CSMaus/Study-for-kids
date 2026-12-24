import { Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@kit/index";
import { useReducedMotion } from "@/lib/motion";
import { leaveByCubes } from "@/lib/travelPages";
import { takeBack } from "@/lib/walkReturn";

/**
 * the link "to the village" of a page the game opened (a training, a house, the sandbox): it goes where the round button of the corner goes, back into the walk or the view from above
 * the child came from, and to the main menu when the page was opened by its address (its address is the game's first page either way). the page's picture falls apart into cubes on the
 * way, and the walk or the view from above is put together (world/travel/handoff.ts)
 */
export function BackToGame({ variant }: { variant?: "default" | "outline" }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const still = useReducedMotion();
  return (
    <Button variant={variant} asChild>
      <Link
        to="/"
        data-game="back"
        onClick={(event) => {
          const back = takeBack();
          if (!back) return;
          event.preventDefault();
          leaveByCubes({ to: back === "walk" ? "walk" : "new", tint: back === "walk" ? "wood" : "moon", way: `page:back:${back}`, still }, () => void navigate({ to: "/", search: { back } }));
        }}
      >
        {t("nav.village")}
      </Link>
    </Button>
  );
}
