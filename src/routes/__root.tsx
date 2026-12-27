import { Outlet, createRootRoute, useBlocker, useNavigate, useRouterState } from "@tanstack/react-router";
import { Suspense, lazy, useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { SkipLink } from "@kit/index";
import { GameHud, GameRound } from "@kit/components/game-menu";
import { lineText } from "@/explain/texts";
import { useGameLook } from "@/lib/gameTheme";
import { ErrorNotice, NotFoundNotice } from "@/components/Notices";
import { PageTurnHint } from "@/components/TurnHint";
import { useMotionAttribute, useReducedMotion } from "@/lib/motion";
import { arriveBack, backToGame, takeBack, type BackTo } from "@/lib/walkReturn";
import { debugAsked } from "@/lib/debugAsked";

/** the plate of diagnostics, brought only when the address asked for it (`?debug=1`): a page that did not ask pays nothing for it */
const DEBUG = debugAsked();
const DebugPlate = lazy(() => import("@/components/DebugPlate").then((m) => ({ default: m.DebugPlate })));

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
  // a page the game opens: the sandbox, a training, a house
  const opened = useRouterState({ select: (s) => /^\/(sandbox|topics\/)/.test(s.location.pathname) });
  const still = useReducedMotion();
  // back into the walk or the view from above: the page's picture falls apart into cubes and the game's is put together (world/travel/handoff.ts); any other page to the main menu at once
  const leave = () => {
    const go = (back: BackTo | null) => void navigate({ to: "/", search: back ? { back } : {} });
    if (opened) backToGame(still, go);
    else go(takeBack());
  };
  // the sandbox is a place of the world (the owner, 24.12.2026): the browser's "back" on its page goes where its round button goes, into the walk at its sign, by the same passage of
  // cubes. the browser has changed the address already; the router waits for the passage before it shows the game, which then takes the way back as it takes `?back=`
  const inSandbox = useRouterState({ select: (s) => /^\/sandbox\/?$/.test(s.location.pathname) });
  const browserBack = useCallback(
    ({ action, next }: { action: string; next: { pathname: string } }) =>
      action === "PUSH" || action === "REPLACE" || !["/", "/castle"].includes(next.pathname)
        ? false
        : new Promise<boolean>((resolve) =>
            backToGame(still, (back) => {
              arriveBack(back);
              resolve(false);
            }),
          ),
    [still],
  );
  useBlocker({ shouldBlockFn: browserBack, disabled: !inSandbox, enableBeforeUnload: false });
  // Escape on a page the game opened does what the round button does, as Escape opens the pause in the game: unless it closes something of the page first (the hint of the camera, a dialogue)
  useEffect(() => {
    if (!opened) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || e.repeat) return;
      if (document.querySelector('[data-slot="tool-help"][data-open], [role="dialog"], [role="alertdialog"]')) return;
      // the press is used up here: the game comes up while the key is still on its way, and its own Escape on the window would take the same press as a step back to the main menu
      e.preventDefault();
      e.stopPropagation();
      leave();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });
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
            onClick={leave}
          />
        </GameHud>
      )}
      <div id="content" tabIndex={-1}>
        <Outlet />
      </div>
      {/* the game is played across: a phone held upright is asked to turn, over whatever page is open */}
      <PageTurnHint />
      {DEBUG ? (
        <Suspense fallback={null}>
          <DebugPlate />
        </Suspense>
      ) : null}
    </>
  );
}
