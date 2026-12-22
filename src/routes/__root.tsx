import { Outlet, createRootRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { SkipLink } from "@kit/index";
import { GameHud, GameRound } from "@kit/components/game-menu";
import { lineText } from "@/explain/texts";
import { useGameLook } from "@/lib/gameTheme";
import { ErrorNotice, NotFoundNotice } from "@/components/Notices";
import { useMotionAttribute } from "@/lib/motion";
import { takeBack } from "@/lib/walkReturn";

export const Route = createRootRoute({
  component: Shell,
  // a failure in the shell itself; a failure in a page is caught by the router's default (src/router.ts), inside the shell
  errorComponent: ErrorNotice,
  notFoundComponent: NotFoundNotice,
});

function Shell() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  useMotionAttribute();
  useEffect(() => {
    document.title = t("site.name");
  }, [t]);
  // the app is a game: every page wears its look, and no page has the bar of a site. a page that is not the game's own screen has one round button in its corner, the way to the main menu
  useGameLook();
  const inGame = useRouterState({ select: (s) => ["/", "/castle"].includes(s.location.pathname.replace(/(.)\/$/, "$1")) });
  return (
    <>
      <SkipLink>{t("nav.skip")}</SkipLink>
      {inGame ? null : (
        <GameHud corner="top-left" data-home="">
          {/* a page the game opened (a training, the sandbox) leads back to where the child was in the game; any other page to the main menu */}
          <GameRound
            icon="menu"
            data-game="home"
            aria-label={lineText("castle/game", "pause.menu")}
            onClick={() => {
              const back = takeBack();
              void navigate({ to: "/", search: back ? { back } : {} });
            }}
          />
        </GameHud>
      )}
      <div id="content" tabIndex={-1}>
        <Outlet />
      </div>
    </>
  );
}
