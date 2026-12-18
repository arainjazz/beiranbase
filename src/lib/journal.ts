// The reader and the visual editor both work from a flat sequence of article
// blocks. Ranges are half-open, with parent groups before their children.
type Block = { tag: string; text: string; photo: boolean };
export type Group = {
  from: number;
  to: number;
  kind: "essay" | "intro" | "text" | "split" | "photos";
};

export function journalLayout(blocks: Block[]): Group[] {
  const count = blocks.length;
  const photos = blocks.flatMap((block, i) => (block.photo ? [i] : []));
  if (photos.length === 1) {
    const length = blocks
      .map((block) => block.text)
      .join("")
      .trim().length;
    const lead = blocks[0].tag === "p" && blocks[0].text.trim().length <= 36 ? 2 : 1;
    // A single trailing illustration can share the opening of a long essay.
    if (
      length > 400 &&
      photos[0] === count - 1 &&
      blocks[count - 1].tag === "img" &&
      count >= lead + 4 &&
      /^h[12]$/.test(blocks[lead - 1].tag) &&
      blocks[lead].text.length <= 160 &&
      blocks.slice(lead, -1).every((b) => b.tag === "p")
    ) {
      return [
        { from: 0, to: count, kind: "essay" },
        { from: 0, to: lead + 1, kind: "intro" },
        { from: lead + 1, to: count - 1, kind: "text" },
      ];
    }
    const copy = blocks.flatMap((block, i) => (block.photo ? [] : [i]));
    if (copy.length && /^h[1-4]$/.test(blocks[copy[0]].tag)) copy.shift();
    if (
      length <= 200 &&
      copy.length > 0 &&
      copy.length <= 4 &&
      copy.every((index, i) => blocks[index].tag === "p" && index === copy[0] + i)
    ) {
      return [
        { from: 0, to: count, kind: "split" },
        { from: copy[0], to: copy[0] + copy.length, kind: "text" },
      ];
    }
  }
  const groups: Group[] = [];
  for (const i of photos) {
    const last = groups.at(-1);
    if (last?.to === i) last.to++;
    else groups.push({ from: i, to: i + 1, kind: "photos" });
  }
  return groups.filter((group) => group.to - group.from > 1);
}

function group(elements: Element[], layout: string) {
  const wrapper = elements[0].ownerDocument.createElement("div");
  wrapper.dataset.journal = layout;
  elements[0].before(wrapper);
  wrapper.append(...elements);
}

// A short line before the opening heading is a byline or a section label.
export function journalByline(section: Element) {
  const first = section.firstElementChild;
  if (
    first?.matches("p") &&
    first.nextElementSibling?.matches("h1,h2") &&
    (first.textContent?.trim().length ?? 0) <= 36
  )
    return first;
  return null;
}

export function renderSection(doc: Document, html: string) {
  const container = doc.createElement("div");
  container.innerHTML = html;
  const section = container.firstElementChild as HTMLElement | null;
  if (!section?.classList.contains("lov-saved-section")) return section;

  // Older versions wrote a fixed white card onto the section itself.
  section.removeAttribute("style");
  section.querySelectorAll(":scope > p").forEach((p) => {
    if (!p.textContent?.trim() && !p.querySelector("img, video, audio, input, iframe")) p.remove();
  });

  const blocks = Array.from(section.children);
  const photos = blocks.filter((el) => el.matches("img[src], figure:has(> img[src])"));
  const plan = journalLayout(
    blocks.map((el) => ({
      tag: el.localName,
      text: el.textContent ?? "",
      photo: photos.includes(el),
    })),
  );
  for (const { from, to, kind } of plan) group(blocks.slice(from, to), kind);

  for (const photo of photos) {
    const img = (photo.matches("img") ? photo : photo.querySelector("img")) as HTMLImageElement;
    if (!img.getAttribute("src") || !/^(https?:|data:image\/|blob:)/i.test(img.src)) continue;
    const link = doc.createElement("a");
    link.dataset.journal = "zoom";
    link.dataset.photo = "";
    link.className = "enlarge";
    link.href = img.src;
    link.setAttribute("aria-label", "放大照片" + (img.alt ? "，" + img.alt : ""));
    img.before(link);
    link.append(img);
  }
  return section;
}

export function unwrapJournal(section: HTMLElement) {
  if (!section.classList.contains("lov-saved-section")) return;
  if (section.id.startsWith("journal-")) section.removeAttribute("id");
  section.removeAttribute("style");
  section.querySelectorAll("[data-journal]").forEach((el) => el.replaceWith(...el.childNodes));
}
