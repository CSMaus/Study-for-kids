import { Link, createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Actions, Button, Heading, Page, Stack } from "@kit/index";
import { GrownupSave } from "@/components/GrownupSave";

export const Route = createFileRoute("/save")({
  component: Save,
});

/**
 * the page of the save, opened from the menu of the app: the way back to the village, the title, and the section that
 * takes the save out and puts it in. there is no question at the door: the child opens the code here by themselves, and
 * a load asks to be confirmed before it changes anything
 */
function Save() {
  const { t } = useTranslation();
  // a save in the address (after the `#`) is handed to the section, which asks about it; it is taken out of the address without a reload once answered
  const hash = useRouterState({ select: (s) => s.location.hash });
  const navigate = useNavigate();
  const clear = useCallback(() => void navigate({ to: "/save", hash: "", replace: true }), [navigate]);
  return (
    <Page>
      <Stack>
        <Actions>
          <Button variant="outline" asChild>
            <Link to="/" data-part="back-start">
              {t("nav.village")}
            </Link>
          </Button>
        </Actions>
        <Heading level={1}>{t("nav.save")}</Heading>
        <GrownupSave incoming={hash || undefined} onAnswered={clear} />
      </Stack>
    </Page>
  );
}
