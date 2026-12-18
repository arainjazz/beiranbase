import type { Canvas, Options } from "./editor";

const locked =
  "script,style,svg,noscript,select,output,.controls,.filters,#pages,#matches,#eco-tip,#net-count,#records,#eco-net,#route-summary,[aria-hidden=true]";

function textNodes(section: HTMLElement) {
  const walker = section.ownerDocument.createTreeWalker(section, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.data.trim() && !node.parentElement?.closest(locked)) nodes.push(node);
  }
  return nodes;
}

function changeSource(img: HTMLImageElement, src: string) {
  img.setAttribute("src", src);
  img.removeAttribute("srcset");
  img.closest("a[data-photo]")?.setAttribute("href", src);
}

// Keep an untouched copy for publication. UI state (the active slide, open
// details and selection) must never become part of the saved template.
export function editTemplate({ doc, section, update, imageIndex }: Options): Canvas {
  const original = section.cloneNode(true) as HTMLElement;
  const fields = textNodes(section).map((node) => {
    const parent = node.parentElement!;
    const field = doc.createElement("pond-text");
    field.contentEditable = "plaintext-only";
    field.setAttribute("role", "textbox");
    field.setAttribute(
      "aria-label",
      parent.closest("h1,h2,h3,h4")
        ? "标题"
        : parent.closest("figcaption")
          ? "图片说明"
          : parent.closest("a,button")
            ? "链接或按钮文字"
            : "正文",
    );
    field.textContent = node.data.trim();
    const [left, right] = [node.data.match(/^\s*/)?.[0] ?? "", node.data.match(/\s*$/)?.[0] ?? ""];
    node.replaceWith(left, field, right);
    return field;
  });
  const images = Array.from(section.querySelectorAll("img"));
  const slides = Array.from(section.querySelectorAll<HTMLElement>(".slide"));
  const undo: { target: HTMLElement; before: string; after: string }[] = [];
  const redo: typeof undo = [];
  const values = new Map(fields.map((field) => [field, field.textContent!]));
  let selected: HTMLImageElement | undefined;
  const visibleImages = () => images.filter((img) => img.getClientRects().length);
  const refresh = () =>
    update(
      {
        active: [],
        photo: selected && { src: selected.getAttribute("src")!, alt: selected.alt, caption: "" },
        photoCount: visibleImages().length,
        undo: undo.length > 0,
        redo: redo.length > 0,
      },
      undo.length > 0,
    );

  function showSlide(index: number) {
    slides.forEach((el, i) => (el.hidden = i !== index));
    section.querySelector(".step")!.textContent = String(index + 1).padStart(2, "0");
    section.style.setProperty("--progress", ((index + 1) * 100) / slides.length + "%");
  }
  function select(img?: HTMLImageElement) {
    selected?.removeAttribute("data-selected");
    selected = img;
    selected?.setAttribute("data-selected", "");
    refresh();
  }
  function record(target: HTMLElement, before: string, after: string) {
    if (before === after) return;
    undo.push({ target, before, after });
    redo.length = 0;
    refresh();
  }
  function replay(back: boolean) {
    const entry = (back ? undo : redo).pop();
    if (!entry) return;
    (back ? redo : undo).push(entry);
    const { target, before, after } = entry;
    const value = back ? before : after;
    const slide = target.closest<HTMLElement>(".slide");
    if (slide?.hidden) showSlide(slides.indexOf(slide));
    if (target.matches("img")) {
      changeSource(target as HTMLImageElement, value);
      select(target as HTMLImageElement);
    } else {
      target.textContent = value;
      values.set(target, value);
      target.focus();
      doc.getSelection()?.collapse(target, target.childNodes.length);
    }
    refresh();
  }
  section.addEventListener("focusin", (e) => {
    if ((e.target as Element).closest("pond-text")) select();
  });
  section.addEventListener("input", (e) => {
    const field = e.target as HTMLElement;
    if (!values.has(field)) return;
    const value = field.textContent ?? "";
    record(field, values.get(field)!, value);
    values.set(field, value);
  });
  section.addEventListener("beforeinput", (e) => {
    if (["insertParagraph", "insertLineBreak"].includes(e.inputType)) e.preventDefault();
    if (e.inputType.startsWith("history")) {
      e.preventDefault();
      replay(e.inputType === "historyUndo");
    }
  });
  section.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && ["z", "y"].includes(e.key.toLowerCase())) {
      e.preventDefault();
      replay(!e.shiftKey && e.key.toLowerCase() === "z");
    }
  });
  section.addEventListener("click", (e) => {
    const target = e.target as Element;
    const step = target.closest<HTMLElement>("[data-step]");
    if (step && slides.length) {
      const current = slides.findIndex((slide) => !slide.hidden);
      showSlide((current + Number(step.dataset.step) + slides.length) % slides.length);
    }
    if (target.closest("a,button,pond-text")) e.preventDefault();
    const slide = target.closest(".slide");
    const image =
      target.closest("img") ??
      (slide && !target.closest("a,button,pond-text") ? slide.querySelector("img") : null);
    select(image ?? undefined);
  });
  if (imageIndex !== undefined) {
    select(images[imageIndex]);
    selected?.scrollIntoView({ block: "center" });
  }
  refresh();
  return {
    run(action) {
      if (action === "undo" || action === "redo") replay(action === "undo");
    },
    targetDrop(event) {
      const target = event.target as Element;
      select(target.closest("img") ?? target.closest(".slide")?.querySelector("img") ?? undefined);
    },
    setPhoto({ src }) {
      const visible = visibleImages();
      const img = selected ?? (visible.length === 1 ? visible[0] : undefined);
      if (!src || !img) return;
      const old = img.getAttribute("src")!;
      changeSource(img, src);
      record(img, old, src);
      select(img);
    },
    html() {
      const empty = fields.find((field) => !field.textContent?.trim());
      if (empty) {
        const slide = empty.closest<HTMLElement>(".slide");
        if (slide?.hidden) showSlide(slides.indexOf(slide));
        empty.focus();
        return null;
      }
      const output = original.cloneNode(true) as HTMLElement;
      textNodes(output).forEach((text, i) => {
        text.data = text.data.replace(
          /\S[\s\S]*?(?=\s*$)/,
          () => fields[i].textContent?.trim() ?? "",
        );
      });
      output.querySelectorAll("img").forEach((img, i) => {
        const src = images[i].getAttribute("src");
        if (src && src !== img.getAttribute("src")) changeSource(img, src);
      });
      return output.outerHTML;
    },
    destroy() {
      section.remove();
    },
  };
}
