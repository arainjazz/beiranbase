import { createFileRoute } from "@tanstack/react-router";
import { MockFrame } from "@/components/MockFrame";
import { FeaturedFromPages } from "@/components/FeaturedFromPages";

export const Route = createFileRoute("/")({
  head: () => ({
    links: [{ rel: "preload", as: "image", href: "/pond/afeng-net.jpg" }],
    meta: [
      { title: "北然生态基地 | 海南海口" },
      {
        name: "description",
        content:
          "跟阿丰走上海口的塘埂，看看地笼、塘虾和水藻。读巡塘图记，翻开海南物种图鉴，试一堂自然观察课。",
      },
      { property: "og:title", content: "北然生态基地" },
      {
        property: "og:description",
        content:
          "跟阿丰走上海口的塘埂，看看地笼、塘虾和水藻。读巡塘图记，翻开海南物种图鉴，试一堂自然观察课。",
      },
    ],
  }),
  component: () => (
    <MockFrame src="/mock/home.html" title="首页" page="home" afterFrame={<FeaturedFromPages />} />
  ),
});
