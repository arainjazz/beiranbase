import { createFileRoute } from "@tanstack/react-router";
import { MockFrame } from "@/components/MockFrame";

export const Route = createFileRoute("/ecofarming")({
  head: () => ({
    meta: [
      { title: "生态种养 | 北然生态基地" },
      { name: "description", content: "沿北然的草埂观察水色、地笼和藻丛，认识阿丰的池塘。" },
    ],
  }),
  component: () => <MockFrame src="/mock/ecofarming.html" title="生态种养" page="ecofarming" />,
});
