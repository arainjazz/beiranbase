import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { POND_EDITION } from "@/lib/edition";
import { journalByline } from "@/lib/journal";
import { supabase } from "@/integrations/supabase/client";

const PAGE_META: Record<string, { label: string; to: string }> = {
  species: { label: "物种图鉴", to: "/species" },
  courses: { label: "自然课程", to: "/courses" },
  gifts: { label: "基地物产", to: "/gifts" },
  story: { label: "阿丰的故事", to: "/story" },
  community: { label: "本地社区", to: "/community" },
  ecofarming: { label: "生态种养", to: "/ecofarming" },
};

function preview(row: { id: string; page: string; title: string; body: string }) {
  // An inert template lets us read captions and paragraphs without loading
  // every photo from every story on the homepage.
  const template = document.createElement("template");
  template.innerHTML = row.body;
  const doc = template.content;
  doc
    .querySelectorAll("script, style, [hidden], button, .label, [data-lov-admin]")
    .forEach((el) => el.remove());
  const image = doc.querySelector("img[src]");
  const clean = (value?: string | null) => value?.replace(/\s+/g, " ").trim() ?? "";
  const section = doc.querySelector(".lov-saved-section");
  const byline = section && journalByline(section);
  byline?.remove();
  const paragraphs = Array.from(doc.querySelectorAll("p, li:not(:has(p, li))"), (p) =>
    clean(p.textContent),
  ).filter(Boolean);
  const title =
    clean(doc.querySelector("h1,h2,h3,h4")?.textContent) ||
    (!/^版块\s*\d+$/.test(row.title) && clean(row.title)) ||
    paragraphs[0] ||
    clean(doc.querySelector("figcaption")?.textContent) ||
    image?.getAttribute("alt") ||
    "查看详情";
  const summary = paragraphs.find((p) => p !== title) ?? "";
  return {
    page: row.page,
    hash: section ? section.id || `journal-${row.id}` : undefined,
    title,
    byline: clean(byline?.textContent),
    image: image?.getAttribute("src"),
    summary: summary.length > 120 ? summary.slice(0, 120) + "…" : summary,
  };
}

export function FeaturedFromPages() {
  const [rows, setRows] = useState<ReturnType<typeof preview>[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase
        .from("posts")
        .select("id,page,title,body,updated_at")
        .neq("page", "home")
        .eq("subtitle", POND_EDITION)
        .order("updated_at", { ascending: false })
        .limit(60);
      if (!alive) return;
      const seen = new Map<string, ReturnType<typeof preview>>();
      for (const row of data ?? []) {
        if (!seen.has(row.page)) seen.set(row.page, preview(row));
      }
      setRows(Array.from(seen.values()));
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (rows.length === 0) return null;

  return (
    <section className="journal-updates" aria-labelledby="updates-title">
      <p className="updates-label">最新更新</p>
      <h2 id="updates-title">北然新记</h2>
      <div className="updates-list">
        {rows.map((row) => {
          const meta = PAGE_META[row.page] ?? { label: row.page, to: "/" };
          return (
            <Link key={row.page} to={meta.to} hash={row.hash} className="update-entry">
              <div>
                <span>
                  {meta.label}
                  {row.byline && ` · ${row.byline}`}
                  <ArrowRight aria-hidden size={17} />
                </span>
                <h3 className="line-clamp-2">{row.title}</h3>
                {row.summary && <p className="line-clamp-2">{row.summary}</p>}
              </div>
              {row.image && (
                <img
                  loading="lazy"
                  src={row.image}
                  alt=""
                  onError={(e) => (e.currentTarget.hidden = true)}
                />
              )}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
