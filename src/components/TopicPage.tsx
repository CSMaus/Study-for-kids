import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Actions, Button, Heading, Lede, Page, Stack, Tag, Text } from "@kit/index";
import { useProgress } from "@/components/VillageProgress";
import { HOUSE_WHICH, houseDone, lessonDone } from "@/lessons/topics/plots";
import type { Plot } from "@/lessons/topics/plots";

/**
 * the page of a theme: its plot as large tiles in the order of the work, numbered from 1, the lessons first, then the
 * house of the lesson, then the house for home, each with one line that says what it is, and what the theme teaches in
 * one line. a tile of what was finished carries a mark. no tile is shut: the child goes where the child likes.
 */
export function TopicPage({ plot }: { plot: Plot }) {
  const { t } = useTranslation();
  const progress = useProgress();
  const mark = <Tag>{t("topic.done")}</Tag>;
  // the tiles in the order of the work; the number of a tile is its place in the order
  const first = plot.lessons.length;
  return (
    <Page>
      <Stack>
        <Heading level={1}>{t(`topic.plot.${plot.id}`)}</Heading>
        <Lede>{t(`topic.about.${plot.id}`)}</Lede>
        {plot.lessons.map((lesson, i) => (
          <Stack key={lesson} data-tile="lesson">
            <Actions>
              <Button size="lg" asChild>
                <Link to="/topics/$topic/lesson" params={{ topic: lesson }}>
                  {i + 1}. {t("topic.tile.lesson", { name: t(`topic.lessonName.${lesson}`) })}
                </Link>
              </Button>
              {lessonDone(progress, lesson) ? mark : null}
            </Actions>
            <Text kind="body" as="p" data-part="tile-note">
              {t("topic.note.lesson")}
            </Text>
          </Stack>
        ))}
        {HOUSE_WHICH.map((which, i) => (
          <Stack key={which} data-tile={`house-${which}`}>
            <Actions>
              <Button size="lg" asChild>
                <Link to="/topics/$topic/house/$which" params={{ topic: plot.houses, which }}>
                  {first + i + 1}. {t(which === "a" ? "topic.tile.houseA" : "topic.tile.houseB")}
                </Link>
              </Button>
              {houseDone(progress, plot, which) ? mark : null}
            </Actions>
            <Text kind="body" as="p" data-part="tile-note">
              {t(which === "a" ? "topic.note.houseA" : "topic.note.houseB")}
            </Text>
          </Stack>
        ))}
        <Actions>
          <Button variant="outline" asChild>
            <Link to="/">{t("nav.village")}</Link>
          </Button>
        </Actions>
      </Stack>
    </Page>
  );
}
