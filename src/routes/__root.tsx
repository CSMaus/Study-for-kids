import { Outlet, createRootRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { SkipLink } from "@kit/index";
import { AppBar } from "@/components/AppBar";
import { ErrorNotice, NotFoundNotice } from "@/components/Notices";
import { useMotionAttribute } from "@/lib/motion";

export const Route = createRootRoute({
  component: Shell,
  // a failure in the shell itself; a failure in a page is caught by the router's default (src/router.ts), inside the shell
  errorComponent: ErrorNotice,
  notFoundComponent: NotFoundNotice,
});

function Shell() {
  const { t } = useTranslation();
  useMotionAttribute();
  useEffect(() => {
    document.title = t("site.name");
  }, [t]);
  return (
    <>
      <SkipLink>{t("nav.skip")}</SkipLink>
      <AppBar />
      <div id="content" tabIndex={-1}>
        <Outlet />
      </div>
    </>
  );
}
