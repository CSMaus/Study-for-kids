import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Brand, BrandInner, LanguageSwitch, TopBar, TopBarLink } from "@kit/index";
import { LANGUAGES } from "@/lib/site";

/** the bar across the top of every page: the name of the site (home), the way in to the castle, the way in to the page of the save, the way in to the page for grown-ups, the language */
export function AppBar() {
  const { t, i18n } = useTranslation();
  const onGrownup = useRouterState({ select: (s) => s.location.pathname.startsWith("/grownup") });
  const onSave = useRouterState({ select: (s) => s.location.pathname.startsWith("/save") });
  // the castle's own address only: the pages of development that begin with its name are not it
  const onCastle = useRouterState({ select: (s) => s.location.pathname.replace(/\/$/, "") === "/castle" });
  return (
    <TopBar
      menuLabel={t("nav.menu")}
      navLabel={t("nav.label")}
      brand={
        <Brand asChild>
          <Link to="/">
            <BrandInner>{t("site.name")}</BrandInner>
          </Link>
        </Brand>
      }
      actions={<LanguageSwitch value={i18n.language} options={LANGUAGES} onChange={(code) => void i18n.changeLanguage(code)} label={t("nav.language")} />}
    >
      <TopBarLink asChild active={onCastle}>
        <Link to="/castle">{t("nav.castle")}</Link>
      </TopBarLink>
      <TopBarLink asChild active={onSave}>
        <Link to="/save">{t("nav.save")}</Link>
      </TopBarLink>
      <TopBarLink asChild active={onGrownup}>
        <Link to="/grownup">{t("nav.grownup")}</Link>
      </TopBarLink>
    </TopBar>
  );
}
