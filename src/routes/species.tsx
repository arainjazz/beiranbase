import { createFileRoute } from "@tanstack/react-router";
import { MockFrame } from "@/components/MockFrame";

export const Route = createFileRoute("/species")({
  head: () => ({
    links: [{ rel: "stylesheet", href: "/mock/specimen.css" }],
    meta: [
      { title: "物种图鉴 | 北然生态基地" },
      {
        name: "description",
        content:
          "翻阅 26 个物种与类群的观察照片和笔记，在可拖动的生命关系网里追踪它们的生境、食物和习性。",
      },
    ],
  }),
  component: () => <MockFrame src="/mock/species.html" title="物种图鉴" page="species" />,
});
