import { Link, useRouter } from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Actions, Button, Notice, Page } from "@kit/index";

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
export function ErrorNotice({ reset }: Partial<ErrorComponentProps>) {
  const { t } = useTranslation();
  const router = useRouter();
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
