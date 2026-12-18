import type { ReactNode } from "react";
import { SiteNav } from "./SiteNav";
import { Footer } from "./Footer";

export function SiteShell({
  children,
  inquiry,
}: {
  children: ReactNode;
  inquiry?: { draft: string };
}) {
  return (
    <div className="base-site">
      <SiteNav />
      <main className="flex-1">{children}</main>
      <Footer inquiry={inquiry} />
    </div>
  );
}
