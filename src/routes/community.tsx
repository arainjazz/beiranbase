import { createFileRoute } from "@tanstack/react-router";
import { MockFrame } from "@/components/MockFrame";

export const Route = createFileRoute("/community")({
  head: () => ({
    meta: [
      { title: "本地社区 | 北然生态基地" },
      { name: "description", content: "来塘边坐坐，和北然分享家乡话、水塘的记忆与自然观察。" },
    ],
  }),
  component: () => <MockFrame src="/mock/community.html" title="本地社区" page="community" />,
});
