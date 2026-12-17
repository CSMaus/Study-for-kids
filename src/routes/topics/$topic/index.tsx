import { createFileRoute, notFound } from "@tanstack/react-router";
import { TopicPage } from "@/components/TopicPage";
import { plotOf } from "@/lessons/topics/plots";

export const Route = createFileRoute("/topics/$topic/")({
  // an address of a lesson of the plot shows the plot; a name the village has no plot for is no page
  beforeLoad: ({ params }) => {
    if (!plotOf(params.topic)) throw notFound();
  },
  component: Topic,
});

function Topic() {
  const { topic } = Route.useParams();
  const plot = plotOf(topic);
  return plot ? <TopicPage plot={plot} /> : null;
}
