import { Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Button } from "@kit/index";
import { takeBack } from "@/lib/walkReturn";

/**
 * the link "to the village" of a page the game opened (a training, a house, the sandbox): it goes where the round button of the corner goes, back into the walk or the view from above
 * the child came from, and to the main menu when the page was opened by its address (its address is the game's first page either way)
 */
export function BackToGame({ variant }: { variant?: "default" | "outline" }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Button variant={variant} asChild>
      <Link
        to="/"
        data-game="back"
        onClick={(event) => {
          const back = takeBack();
          if (!back) return;
          event.preventDefault();
          void navigate({ to: "/", search: { back } });
        }}
      >
        {t("nav.village")}
      </Link>
    </Button>
  );
}
