import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { TemplateEditor } from "./TemplateEditor";
import { SiteShell } from "./SiteShell";
import { useSession } from "@/hooks/useSession";
import { supabase } from "@/integrations/supabase/client";
import { PhotoViewer, type Gallery } from "./PhotoViewer";
import { POND_EDITION } from "@/lib/edition";

const SectionEditorDialog = lazy(() =>
  import("./SectionEditorDialog").then((m) => ({ default: m.SectionEditorDialog })),
);

export type MockPageKey =
  | "home"
  | "species"
  | "courses"
  | "ecofarming"
  | "community"
  | "gifts"
  | "story";

interface Props {
  src: string;
  title: string;
  page?: MockPageKey;
  afterFrame?: React.ReactNode;
}

type SavedPost = {
  id: string;
  page: string;
  title: string;
  body: string;
  sort_order: number;
};

const EDITABLE_ATTR = "data-lov-block";
const ADMIN_ATTR = "data-lov-admin";

function pickBlocks(doc: Document): HTMLElement[] {
  const main = (doc.querySelector("main") ?? doc.body) as HTMLElement;
  const semantic = Array.from(main.querySelectorAll("section, article")) as HTMLElement[];
  if (semantic.length > 0) {
    return semantic.filter((el) => !el.parentElement?.closest("section, article"));
  }
  const children = Array.from(main.children) as HTMLElement[];
  return children.filter((el) => !["SCRIPT", "STYLE", "TEMPLATE"].includes(el.tagName));
}

async function saveSection(
  page: MockPageKey,
  idx: number,
  title: string,
  body: string,
  saved?: SavedPost,
) {
  const table = supabase.from("posts");
  const mutation = saved
    ? table.update({ body, title, updated_at: new Date().toISOString() }).eq("id", saved.id)
    : table.insert({ page, subtitle: POND_EDITION, sort_order: idx, title, body });
  const { error } = await mutation.select("id").single();
  if (error) throw error;
}

function getHeading(el: HTMLElement) {
  return el.querySelector("h1,h2,h3,h4")?.textContent?.trim() || "";
}

function readImageAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function cleanAdminChrome(el: HTMLElement) {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(`[${ADMIN_ATTR}]`).forEach((node) => node.remove());
  clone.removeAttribute(EDITABLE_ATTR);
  clone.querySelectorAll(`[${EDITABLE_ATTR}]`).forEach((n) => n.removeAttribute(EDITABLE_ATTR));
  clone
    .querySelectorAll("[contenteditable]")
    .forEach((n) => (n as HTMLElement).removeAttribute("contenteditable"));
  // Never store a transient filtered or zoomed view as the next reader's default.
  clone.querySelector("#eco-net")?.replaceChildren();
  clone
    .querySelectorAll("#route-summary, #pages, #from, #to")
    .forEach((node) => node.replaceChildren());
  clone.querySelector("#route-summary")?.setAttribute("hidden", "");
  clone.querySelector("#read-route")?.setAttribute("hidden", "");
  clone.querySelector(".legend")?.removeAttribute("hidden");
  clone.querySelectorAll(".record").forEach((entry) => entry.removeAttribute("hidden"));
  clone.querySelectorAll("details").forEach((entry) => entry.removeAttribute("open"));
  clone.style.removeProperty("opacity");
  return clone.outerHTML;
}

function fitFrame(frame: HTMLIFrameElement, doc: Document) {
  const height = Math.ceil(doc.body.getBoundingClientRect().height);
  if (height && height !== frame.clientHeight) frame.style.height = height + "px";
}

type EditingState =
  | { mode: "edit"; idx: number; html: string; title: string }
  | { mode: "add"; idx: number }
  | null;

export function MockFrame({ src, title, page, afterFrame }: Props) {
  const { roles } = useSession();
  const isAdmin = roles.includes("owner") || roles.includes("admin");
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [gallery, setGallery] = useState<Gallery | null>(null);
  const [inquiry, setInquiry] = useState<{ draft: string }>();
  const [savedByOrder, setSavedByOrder] = useState<Map<number, SavedPost>>(new Map());
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState<EditingState>(null);

  const loadSaved = useCallback(async () => {
    if (!page) return new Map<number, SavedPost>();
    const { data } = await supabase
      .from("posts")
      .select("id,page,title,body,sort_order")
      .eq("page", page)
      .eq("subtitle", POND_EDITION)
      .order("sort_order", { ascending: true });
    const map = new Map<number, SavedPost>();
    (data ?? []).forEach((p) => map.set(p.sort_order, p));
    setSavedByOrder(map);
    return map;
  }, [page]);

  useEffect(() => {
    void loadSaved();
  }, [loadSaved]);

  const decorate = useCallback(() => {
    const iframe = iframeRef.current;
    const doc = iframe?.contentDocument;
    if (!iframe || !doc?.body) return;

    let raf = 0;
    const resize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => fitFrame(iframe, doc));
    };

    doc.querySelectorAll(`[${ADMIN_ATTR}]`).forEach((el) => el.remove());

    const blocks = pickBlocks(doc);
    if (savedByOrder.size > 0) {
      blocks.forEach((el, idx) => {
        const saved = savedByOrder.get(idx);
        if (!saved) return;
        const wrap = doc.createElement("div");
        wrap.innerHTML = saved.body;
        const repl = wrap.firstElementChild as HTMLElement | null;
        if (repl) {
          el.replaceWith(repl);
          blocks[idx] = repl;
        }
      });
      const main = (doc.querySelector("main") ?? doc.body) as HTMLElement;
      Array.from(savedByOrder.entries())
        .filter(([order]) => order >= blocks.length)
        .sort((a, b) => a[0] - b[0])
        .forEach(([, saved]) => {
          const wrap = doc.createElement("div");
          wrap.innerHTML = saved.body;
          const el = wrap.firstElementChild as HTMLElement | null;
          if (el) {
            main.appendChild(el);
            blocks.push(el);
          }
        });
      doc.dispatchEvent(new CustomEvent("pond:restore"));
    }

    fitFrame(iframe, doc);
    // Measure the content, not the frame viewport. Collapsing an entry, filtering
    // the guide or moving to a wider screen must also shrink the parent.
    const observer = new ResizeObserver(resize);
    observer.observe(doc.body);
    const stopResize = () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };

    if (!isAdmin || !page) {
      return stopResize;
    }

    // ---- Right-click any image → quick replace (no edit mode required) ----
    const globalFile = doc.createElement("input");
    globalFile.setAttribute(ADMIN_ATTR, "global-file");
    globalFile.type = "file";
    globalFile.accept = "image/*";
    globalFile.style.display = "none";
    doc.body.appendChild(globalFile);
    let pendingImg: HTMLImageElement | null = null;
    const onContext = (e: MouseEvent) => {
      const img = (e.target as Element | null)?.closest?.("img");
      if (!img?.closest(`[${EDITABLE_ATTR}]`)) return;
      e.preventDefault();
      pendingImg = img as HTMLImageElement;
      globalFile.click();
    };
    globalFile.onchange = async () => {
      const file = globalFile.files?.[0];
      globalFile.value = "";
      if (!file || !pendingImg) return;
      try {
        const dataUrl = await readImageAsDataUrl(file);
        pendingImg.src = dataUrl;
        const fullView = pendingImg.closest<HTMLAnchorElement>("a[data-photo]");
        if (fullView) fullView.href = dataUrl;
        pendingImg.removeAttribute("srcset");
        const owner = pendingImg.closest(`[${EDITABLE_ATTR}]`) as HTMLElement | null;
        pendingImg = null;
        if (!owner) return;
        const idx = Number(owner.getAttribute(EDITABLE_ATTR));
        const heading = getHeading(owner) || `版块 ${idx + 1}`;
        const html = cleanAdminChrome(owner);
        await saveSection(page, idx, heading, html, savedByOrder.get(idx));
        await loadSaved();
      } catch {
        window.alert("图片未能保存，请检查图片大小、网络和编辑权限。");
      }
      setRevision((r) => r + 1);
    };
    doc.addEventListener("contextmenu", onContext);

    // ---- Block-level drag reorder ----
    const persistOrder = async (currentBlocks: HTMLElement[]) => {
      // Preserve IDs, comments and other editions when an admin moves sections.
      const rows = currentBlocks.map((el, sort_order) => ({
        id: savedByOrder.get(Number(el.getAttribute(EDITABLE_ATTR)))?.id ?? crypto.randomUUID(),
        page,
        subtitle: POND_EDITION,
        sort_order,
        title: getHeading(el) || `版块 ${sort_order + 1}`,
        body: cleanAdminChrome(el),
      }));
      if (rows.length) {
        const { error } = await supabase.from("posts").upsert(rows);
        if (error) window.alert("未能保存新版块顺序，请重试。");
      }
      await loadSaved();
      setRevision((r) => r + 1);
    };

    let dragSrc: HTMLElement | null = null;

    blocks.forEach((sec, idx) => {
      sec.setAttribute(EDITABLE_ATTR, String(idx));
      if (doc.defaultView?.getComputedStyle(sec).position === "static")
        sec.style.position = "relative";

      // Drag handle (top-left)
      const handle = doc.createElement("div");
      handle.setAttribute(ADMIN_ATTR, "handle");
      handle.draggable = true;
      handle.title = "按住拖动以重排版块";
      handle.innerHTML = "⇕ 拖动排序";
      handle.style.cssText =
        "position:absolute;top:8px;left:8px;z-index:9999;font:600 12px/1 system-ui,sans-serif;padding:7px 11px;border:1px solid #d4d4d4;border-radius:7px;background:#fffffff2;color:#111;cursor:grab;box-shadow:0 2px 8px rgba(0,0,0,.10);user-select:none;";
      handle.addEventListener("dragstart", (e) => {
        dragSrc = sec;
        sec.style.opacity = "0.5";
        e.dataTransfer?.setData("text/plain", String(idx));
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
      });
      handle.addEventListener("dragend", () => {
        sec.style.opacity = "";
      });
      sec.addEventListener("dragover", (e) => {
        if (!dragSrc || dragSrc === sec) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        sec.style.boxShadow = "inset 0 4px 0 #047857";
      });
      sec.addEventListener("dragleave", () => {
        sec.style.boxShadow = "";
      });
      sec.addEventListener("drop", async (e) => {
        e.preventDefault();
        sec.style.boxShadow = "";
        if (!dragSrc || dragSrc === sec) return;
        const r = sec.getBoundingClientRect();
        if (e.clientY < r.top + r.height / 2) sec.before(dragSrc);
        else sec.after(dragSrc);
        dragSrc = null;
        await persistOrder(pickBlocks(doc));
      });
      sec.appendChild(handle);

      // Edit button (top-right)
      const btn = doc.createElement("button");
      btn.setAttribute(ADMIN_ATTR, "edit");
      btn.type = "button";
      btn.textContent = "✏ 编辑";
      btn.style.cssText =
        "position:absolute;top:8px;right:8px;z-index:9999;font:600 12px/1 system-ui,sans-serif;padding:7px 11px;border:1px solid #d4d4d4;border-radius:7px;background:#fffffff2;color:#111;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.10);";
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setEditing({
          mode: "edit",
          idx,
          html: cleanAdminChrome(sec),
          title: getHeading(sec) || `版块 ${idx + 1}`,
        });
      };
      sec.appendChild(btn);
    });

    // "Add new block" bar
    const bar = doc.createElement("div");
    bar.setAttribute(ADMIN_ATTR, "add");
    bar.style.cssText = "max-width:1200px;margin:32px auto 48px;padding:0 24px;";
    const addBtn = doc.createElement("button");
    addBtn.type = "button";
    addBtn.textContent = "+ 添加新内容区块";
    addBtn.style.cssText =
      "width:100%;padding:20px;border:2px dashed rgba(4,120,87,.45);border-radius:10px;background:#fffef9;color:#065f46;font:600 16px/1 ui-serif,Georgia,serif;cursor:pointer;";
    addBtn.onclick = () => {
      const newIdx = pickBlocks(doc).length;
      setEditing({ mode: "add", idx: newIdx });
    };
    bar.appendChild(addBtn);
    doc.body.appendChild(bar);

    resize();
    return () => {
      stopResize();
      doc.removeEventListener("contextmenu", onContext);
    };
  }, [isAdmin, page, savedByOrder, loadSaved]);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    let cleanup: (() => void) | void;
    const run = () => {
      cleanup?.();
      cleanup = decorate();
    };
    iframe.addEventListener("load", run);
    if (
      iframe.contentDocument?.URL !== "about:blank" &&
      iframe.contentDocument?.readyState === "complete"
    )
      run();
    return () => {
      iframe.removeEventListener("load", run);
      cleanup?.();
    };
  }, [decorate, revision]);

  useEffect(() => {
    const frame = iframeRef.current;
    if (!frame) return;
    let activeDoc: Document | null = null;
    let pending = 0;
    const scrollToNote = () => {
      const doc = activeDoc;
      const id = window.location.hash.slice(1);
      if (!doc?.getElementById(id)) return;
      doc.dispatchEvent(new CustomEvent("pond:anchor", { detail: id }));
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(() => {
        const anchor = doc.getElementById(id);
        if (!anchor) return;
        // Layout must have its final height before deep links can scroll past the first screen.
        fitFrame(frame, doc);
        const top = frame.getBoundingClientRect().top + anchor.getBoundingClientRect().top;
        window.scrollBy(0, top);
      });
    };
    const onClick = (event: MouseEvent) => {
      const el = event.target as Element | null;
      const message = el?.closest<HTMLElement>("[data-message]");
      if (message) {
        setInquiry({ draft: message.dataset.message ?? "" });
        return;
      }
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = el?.closest<HTMLAnchorElement>("a");
      if (!anchor || !activeDoc) return;
      if (anchor.hasAttribute("data-photo")) {
        const links = Array.from(activeDoc.querySelectorAll<HTMLAnchorElement>("a[data-photo]"));
        event.preventDefault();
        setGallery({
          index: links.indexOf(anchor),
          photos: links.map((link) => ({
            src: link.querySelector("img")?.src || link.href,
            alt: link.querySelector("img")?.alt ?? "",
            caption: link.closest("figure")?.querySelector("figcaption")?.textContent ?? "",
          })),
        });
      } else if (
        anchor.origin === location.origin &&
        anchor.pathname === location.pathname &&
        anchor.hash
      ) {
        event.preventDefault();
        if (location.hash !== anchor.hash) location.hash = anchor.hash;
        else scrollToNote();
      }
    };
    const bind = () => {
      activeDoc?.removeEventListener("click", onClick);
      activeDoc = frame.contentDocument;
      activeDoc?.addEventListener("click", onClick);
      scrollToNote();
    };
    frame.addEventListener("load", bind);
    if (frame.contentDocument?.readyState === "complete") bind();
    window.addEventListener("hashchange", scrollToNote);
    return () => {
      cancelAnimationFrame(pending);
      frame.removeEventListener("load", bind);
      activeDoc?.removeEventListener("click", onClick);
      window.removeEventListener("hashchange", scrollToNote);
    };
  }, [src, revision]);

  const handleSave = async (html: string) => {
    if (!editing || !page) return;
    const idx = editing.idx;
    const wrap = document.createElement("div");
    wrap.innerHTML = html;
    const heading = wrap.querySelector("h1,h2,h3,h4")?.textContent?.trim() || `版块 ${idx + 1}`;
    await saveSection(
      page,
      idx,
      heading,
      html,
      editing.mode === "edit" ? savedByOrder.get(idx) : undefined,
    );
    await loadSaved();
    setRevision((r) => r + 1);
  };

  const handleDelete = async () => {
    if (!editing || editing.mode !== "edit" || !page) return;
    const saved = savedByOrder.get(editing.idx);
    if (saved) {
      const { error } = await supabase
        .from("posts")
        .delete()
        .eq("id", saved.id)
        .select("id")
        .single();
      if (error) throw error;
    }
    await loadSaved();
    setRevision((r) => r + 1);
  };

  return (
    <SiteShell inquiry={inquiry}>
      <iframe
        ref={iframeRef}
        src={src}
        loading="lazy"
        title={title}
        key={revision}
        className="block h-[1200px] w-full border-0"
      />
      {afterFrame}
      {gallery && <PhotoViewer gallery={gallery} onClose={() => setGallery(null)} />}
      {editing?.mode === "edit" && !editing.html.includes('class="lov-saved-section"') ? (
        <TemplateEditor
          html={editing.html}
          title={editing.title}
          onClose={() => setEditing(null)}
          onSave={handleSave}
        />
      ) : (
        editing && (
          <Suspense fallback={<div role="status">正在打开编辑器…</div>}>
            <SectionEditorDialog
              initialHtml={editing.mode === "edit" ? editing.html : ""}
              title={editing.mode === "edit" ? editing.title : `新版块 ${editing.idx + 1}`}
              onClose={() => setEditing(null)}
              onSave={handleSave}
              onDelete={editing.mode === "edit" ? handleDelete : undefined}
            />
          </Suspense>
        )
      )}
    </SiteShell>
  );
}
