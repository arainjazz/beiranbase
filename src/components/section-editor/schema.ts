import { Schema, type DOMOutputSpec, type NodeSpec } from "@tiptap/pm/model";
import { bulletList, orderedList, listItem } from "@tiptap/pm/schema-list";
import { tableNodes } from "@tiptap/pm/tables";
import { validUrl } from "./editor.ts";

function textBlock(tag: string): NodeSpec {
  return {
    group: "block",
    content: "inline*",
    attrs: { align: { default: null } },
    parseDOM: [{ tag, getAttrs: (el) => ({ align: el.style.textAlign || null }) }],
    toDOM: (node) => [tag, node.attrs.align ? { style: "text-align:" + node.attrs.align } : {}, 0],
  };
}

const image: NodeSpec = {
  group: "block",
  draggable: true,
  attrs: { src: {}, alt: { default: "" }, caption: { default: "" }, width: { default: null } },
  parseDOM: ["figure", "img[src]"].map((tag) => ({
    tag,
    getAttrs: (el: HTMLElement) => {
      const img = el.matches("img") ? el : el.querySelector("img");
      const src = img?.getAttribute("src");
      if (!img || !src || !validUrl(src, true)) return false;
      return {
        src,
        alt: img.getAttribute("alt") ?? "",
        width: img.getAttribute("width"),
        caption: el.querySelector("figcaption")?.textContent ?? "",
      };
    },
  })),
  toDOM({ attrs: { src, alt, caption, width } }) {
    const link: DOMOutputSpec = [
      "a",
      { "data-journal": "zoom", "data-photo": "", class: "enlarge" },
      ["img", { src, alt, width }],
    ];
    return caption ? ["figure", link, ["figcaption", caption]] : link;
  },
};

function media(tag: string): NodeSpec {
  return {
    group: "block",
    attrs: { src: {} },
    parseDOM: [
      {
        tag: tag + "[src]",
        getAttrs: (el) => {
          const src = el.getAttribute("src")!;
          return validUrl(src, true) ? { src } : false;
        },
      },
    ],
    toDOM: (node) => [tag, { src: node.attrs.src, controls: "" }],
  };
}

export const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: textBlock("p"),
    title: textBlock("h1"),
    heading: textBlock("h2"),
    h3: textBlock("h3"),
    h4: textBlock("h4"),
    h5: textBlock("h5"),
    h6: textBlock("h6"),
    quote: textBlock("blockquote"),
    code_block: {
      group: "block",
      content: "text*",
      marks: "",
      code: true,
      parseDOM: [{ tag: "pre", preserveWhitespace: "full" }],
      toDOM: () => ["pre", ["code", 0]],
    },
    layout: {
      group: "block",
      content: "block+",
      selectable: false,
      toDOM: (node) => ["div", { "data-journal": node.attrs.kind }, 0],
      attrs: { kind: {} },
    },
    bullet_list: { ...bulletList, content: "list_item+", group: "block" },
    ordered_list: { ...orderedList, content: "list_item+", group: "block" },
    list_item: { ...listItem, content: "paragraph block*" },
    ...tableNodes({ tableGroup: "block", cellContent: "block+", cellAttributes: {} }),
    image,
    video: media("video"),
    audio: media("audio"),
    divider: { group: "block", parseDOM: [{ tag: "hr" }], toDOM: () => ["hr"] },
    text: { group: "inline" },
    break: {
      inline: true,
      group: "inline",
      selectable: false,
      parseDOM: [{ tag: "br" }],
      toDOM: () => ["br"],
    },
  },
  marks: {
    strong: {
      parseDOM: [
        { tag: "strong" },
        { tag: "b" },
        { style: "font-weight=bold" },
        { style: "font-weight=700" },
      ],
      toDOM: () => ["strong", 0],
    },
    em: {
      parseDOM: [{ tag: "em" }, { tag: "i" }, { style: "font-style=italic" }],
      toDOM: () => ["em", 0],
    },
    underline: {
      parseDOM: [{ tag: "u" }, { style: "text-decoration=underline" }],
      toDOM: () => ["u", 0],
    },
    strike: { parseDOM: [{ tag: "s" }, { tag: "del" }, { tag: "strike" }], toDOM: () => ["s", 0] },
    code: { parseDOM: [{ tag: "code" }], toDOM: () => ["code", 0] },
    color: {
      attrs: { value: {} },
      parseDOM: [
        {
          style: "color",
          getAttrs: (value) =>
            !value || value === "rgb(0, 0, 0)" || value.startsWith("var(") ? false : { value },
        },
      ],
      toDOM: (mark) => ["span", { style: "color:" + mark.attrs.value }, 0],
    },
    background: {
      attrs: { value: {} },
      parseDOM: [{ style: "background-color", getAttrs: (value) => ({ value }) }],
      toDOM: (mark) => ["span", { style: "background-color:" + mark.attrs.value }, 0],
    },
    link: {
      attrs: { href: {} },
      inclusive: false,
      parseDOM: [
        {
          tag: "a[href]",
          getAttrs: (el) => {
            const href = el.getAttribute("href")!;
            return validUrl(href) ? { href } : false;
          },
        },
      ],
      toDOM: (mark) => ["a", { href: mark.attrs.href, rel: "noopener" }, 0],
    },
  },
});
