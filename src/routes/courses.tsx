import { createFileRoute } from "@tanstack/react-router";
import { MockFrame } from "@/components/MockFrame";

export const Route = createFileRoute("/courses")({
  head: () => ({
    meta: [
      { title: "自然课程 | 北然生态基地" },
      {
        name: "description",
        content: "从实拍和博物插画开始，练习观察远近、画塘虾、辨认栗喉蜂虎。",
      },
    ],
  }),
  component: () => <MockFrame src="/mock/courses.html" title="自然课程" page="courses" />,
});
