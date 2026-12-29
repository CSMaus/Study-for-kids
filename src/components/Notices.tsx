import { Link, useRouter } from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Notice, Page } from "@kit/index";
import { reloadForPiece } from "@/lib/stalePiece";

/** a page loading: what the router shows in place of a route that takes a moment */
export function PendingNotice() {
  const { t } = useTranslation();
  return (
    <Page>
      <Notice title={t("state.loading.title")} />
    </Page>
  );
}

/** a page that failed: says so in words, and offers to try again or to go back to the village */
export function ErrorNotice({ reset, error }: Partial<ErrorComponentProps>) {
  const { t } = useTranslation();
  const router = useRouter();
  // a piece of the app the site no longer has (it was published again under this page): the page is brought again, once (lib/stalePiece.ts)
  useEffect(() => {
    reloadForPiece(error);
  }, [error]);
  return (
    <Page>
      <Notice
        role="alert"
        tone="destructive"
        title={t("state.error.title")}
        actions={
          <Actions>
            <Button
              onClick={() => {
                reset?.();
                void router.invalidate();
              }}
            >
              {t("state.error.retry")}
            </Button>
            <Button variant="outline" asChild>
              <Link to="/">{t("nav.village")}</Link>
            </Button>
          </Actions>
        }
      >
        {t("state.error.text")}
      </Notice>
    </Page>
  );
}

/** an address the app has no page for */
export function NotFoundNotice() {
  const { t } = useTranslation();
  return (
    <Page>
      <Notice
        title={t("state.notFound.title")}
        actions={
          <Button asChild>
            <Link to="/">{t("nav.village")}</Link>
          </Button>
        }
      >
        {t("state.notFound.text")}
      </Notice>
    </Page>
  );
}
