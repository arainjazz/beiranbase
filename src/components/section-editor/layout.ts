import { NodeRange, type Node } from "@tiptap/pm/model";
import { Plugin, type EditorState } from "@tiptap/pm/state";
import { journalLayout, type Group } from "../../lib/journal.ts";

// Treat layout as presentation. Lift and wrap only when the plan changes,
// so selection, composition and undo stay attached to the original blocks.
function inspect(doc: Node) {
  const blocks: { node: Node; pos: number }[] = [];
  const groups: (Group & { pos: number; size: number })[] = [];
  doc.descendants((node, pos) => {
    if (node.type.name !== "layout") {
      blocks.push({ node, pos });
      return false;
    }
    groups.push({ from: blocks.length, to: 0, kind: node.attrs.kind, pos, size: node.nodeSize });
  });
  for (const group of groups) {
    const next = blocks.findIndex((block) => block.pos >= group.pos + group.size);
    group.to = next === -1 ? blocks.length : next;
  }
  return { blocks, groups };
}

const tags: Record<string, string> = { paragraph: "p", title: "h1", heading: "h2" };
export function arrange(state: EditorState) {
  const { blocks, groups } = inspect(state.doc);
  const plan = journalLayout(
    blocks.map(({ node }) => {
      const photo = node.type.name === "image";
      return {
        photo,
        tag: photo
          ? node.attrs.caption
            ? "figure"
            : "img"
          : (tags[node.type.name] ?? node.type.name),
        text: photo ? node.attrs.caption : node.textContent,
      };
    }),
  );
  if (
    plan.length === groups.length &&
    plan.every(
      ({ kind, from, to }, i) =>
        groups[i].kind === kind && groups[i].from === from && groups[i].to === to,
    )
  )
    return null;

  const tr = state.tr;
  for (const { pos, size } of groups.reverse()) {
    const start = tr.doc.resolve(tr.mapping.map(pos + 1));
    const end = tr.doc.resolve(tr.mapping.map(pos + size - 1));
    tr.lift(new NodeRange(start, end, start.depth), start.depth - 1);
  }
  for (const { from, to, kind } of plan) {
    const last = blocks[to - 1];
    const start = tr.doc.resolve(tr.mapping.map(blocks[from].pos, 1));
    const end = tr.doc.resolve(tr.mapping.map(last.pos + last.node.nodeSize, -1));
    tr.wrap(new NodeRange(start, end, start.depth), [
      { type: state.schema.nodes.layout, attrs: { kind } },
    ]);
  }
  return tr.setMeta("addToHistory", false);
}

export const liveLayout = new Plugin({
  appendTransaction(transactions, _prev, state) {
    return transactions.some((tr) => tr.docChanged) ? arrange(state) : null;
  },
});
