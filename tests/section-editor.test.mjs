import { test } from "node:test";
import assert from "node:assert/strict";
import { EditorState, TextSelection, NodeSelection } from "@tiptap/pm/state";
import { history, redo, undo } from "@tiptap/pm/history";
import { schema } from "../src/components/section-editor/schema.ts";
import { arrange, liveLayout } from "../src/components/section-editor/layout.ts";

const { nodes } = schema;
const p = (text) => nodes.paragraph.create(null, schema.text(text));
const title = nodes.title.create(null, schema.text("鱼养"));
const img = nodes.image.create({ src: "/pond/afeng-net.jpg" });

function init(...blocks) {
  const state = EditorState.create({
    doc: nodes.doc.create(null, blocks),
    plugins: [history(), liveLayout],
  });
  const tr = arrange(state);
  return tr ? state.apply(tr) : state;
}

function groups(state) {
  state.doc.check();
  assert.equal(arrange(state), null, "a layout must stabilize in one pass");
  const kinds = [];
  state.doc.descendants((node) => {
    if (node.type === nodes.layout) kinds.push(node.attrs.kind);
  });
  return kinds;
}

function posOf(state, target) {
  let at;
  state.doc.descendants((node, pos) => {
    if (node === target) at = pos;
  });
  assert.ok(at !== undefined);
  return at;
}

test("typing across the split threshold keeps the cursor, text and undo history", () => {
  const paragraph = p("水".repeat(198));
  let state = init(title, paragraph, img);
  const original = state.doc;
  assert.deepEqual(groups(state), ["split", "text"]);
  const pos = posOf(state, paragraph) + 1 + 42;
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, pos)));
  state = state.apply(state.tr.insertText("塘"));
  assert.deepEqual(groups(state), []);
  assert.equal(state.selection.$from.parentOffset, 43);
  const dispatch = (tr) => (state = state.apply(tr));
  assert.ok(undo(state, dispatch));
  assert.ok(state.doc.eq(original));
  assert.equal(state.selection.$from.parentOffset, 42);
  assert.ok(redo(state, dispatch));
  assert.equal(state.selection.$from.parent.textContent.at(42), "塘");
});

test("the essay illustration stays selected when the layout changes", () => {
  let state = init(p("阿丰"), title, p("开篇"), p("鱼".repeat(210)), p("塘".repeat(210)), img);
  assert.deepEqual(groups(state), ["essay", "intro", "text"]);
  const pos = posOf(state, img);
  const tr = state.tr.setNodeMarkup(pos, undefined, { ...img.attrs, caption: "鱼塘" });
  state = state.apply(tr.setSelection(NodeSelection.create(tr.doc, pos)));
  assert.deepEqual(groups(state), []);
  assert.equal(state.selection.node.attrs.caption, "鱼塘");
  undo(state, (tr) => (state = state.apply(tr)));
  assert.deepEqual(groups(state), ["essay", "intro", "text"]);
  assert.equal(state.doc.lastChild.lastChild.attrs.src, img.attrs.src);
});

test("inserting and removing photos keeps independent galleries in reading order", () => {
  const gap = p("塘边");
  let state = init(title, img, img, gap, img, img);
  assert.deepEqual(groups(state), ["photos", "photos"]);
  const pos = posOf(state, gap);
  state = state.apply(state.tr.delete(pos, pos + gap.nodeSize));
  assert.deepEqual(groups(state), ["photos"]);
  assert.equal(state.doc.lastChild.childCount, 4);
  undo(state, (tr) => (state = state.apply(tr)));
  assert.deepEqual(groups(state), ["photos", "photos"]);
  assert.equal(state.doc.child(2).textContent, "塘边");
});

test("interleaved images and lists remain in place", () => {
  assert.deepEqual(groups(init(title, p("前"), img, p("后"))), []);
  const list = nodes.bullet_list.create(null, nodes.list_item.create(null, p("春天")));
  assert.deepEqual(groups(init(img, title, list)), []);
  assert.deepEqual(groups(init(title, img, p("短文"))), ["split", "text"]);
});
