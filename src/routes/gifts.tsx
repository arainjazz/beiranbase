import { createFileRoute } from "@tanstack/react-router";
import { MockFrame } from "@/components/MockFrame";

export const Route = createFileRoute("/gifts")({
  head: () => ({
    meta: [
      { title: "基地物产 | 北然生态基地" },
      { name: "description", content: "看阿丰手里的塘虾和藻类，读虾眼博物笔记，了解北然物产。" },
    ],
  }),
  component: () => <MockFrame src="/mock/gifts.html" title="基地物产" page="gifts" />,
});
