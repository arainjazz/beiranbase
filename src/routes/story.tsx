import { createFileRoute } from "@tanstack/react-router";
import { MockFrame } from "@/components/MockFrame";

export const Route = createFileRoute("/story")({
  head: () => ({
    meta: [
      { title: "阿丰的故事 | 北然生态基地" },
      {
        name: "description",
        content: "跟着照片走过阿丰在北然巡塘、展网的四十分钟，看看塘埂两边的风景。",
      },
    ],
  }),
  component: () => <MockFrame src="/mock/story.html" title="阿丰的故事" page="story" />,
});
