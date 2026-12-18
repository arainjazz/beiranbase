import { DOMParser, DOMSerializer, type Node } from "@tiptap/pm/model";
import {
  EditorState,
  NodeSelection,
  Selection,
  TextSelection,
  type Command,
} from "@tiptap/pm/state";
import { EditorView } from "@tiptap/pm/view";
import { history, undo, redo, undoDepth, redoDepth } from "@tiptap/pm/history";
import { keymap } from "@tiptap/pm/keymap";
import { baseKeymap, chainCommands, setBlockType, toggleMark } from "@tiptap/pm/commands";
import { liftListItem, splitListItem, wrapInList, sinkListItem } from "@tiptap/pm/schema-list";
import { tableEditing, goToNextCell } from "@tiptap/pm/tables";
import { unwrapJournal } from "@/lib/journal";
import { schema } from "./schema";
import { arrange, liveLayout } from "./layout";
import type { Action, Canvas, Options } from "./editor";

const { nodes, marks } = schema;

function activeLink(state: EditorState) {
  const { $from, from, to, empty } = state.selection;
  const link =
    marks.link.isInSet($from.marks()) ?? marks.link.isInSet($from.nodeAfter?.marks ?? []);
  let start = from,
    end = to;
  // With only a caret inside a link, edit that link as a whole.
  if (empty && link) {
    $from.parent.forEach((node, offset) => {
      if (!link.isInSet(node.marks)) return;
      const pos = $from.start() + offset;
      if (pos <= end && pos + node.nodeSize >= start) {
        start = Math.min(start, pos);
        end = Math.max(end, pos + node.nodeSize);
      }
    });
  }
  return { href: link?.attrs.href, start, end };
}

const nextParagraph: Command = ({ selection: { empty, $from }, tr }, dispatch) => {
  if (
    !empty ||
    !$from.parent.isTextblock ||
    $from.parentOffset !== $from.parent.content.size ||
    $from.parent.type === nodes.paragraph ||
    $from.node(-1).maybeChild($from.index(-1) + 1)?.type !== nodes.paragraph ||
    $from.node(-1).child($from.index(-1) + 1).content.size
  )
    return false;
  dispatch?.(tr.setSelection(TextSelection.create(tr.doc, $from.after() + 1)).scrollIntoView());
  return true;
};

const keys = keymap({
  "Mod-z": undo,
  "Mod-y": redo,
  "Mod-Shift-z": redo,
  "Mod-b": toggleMark(marks.strong),
  "Mod-i": toggleMark(marks.em),
  "Mod-u": toggleMark(marks.underline),
  "Shift-Enter": (state, dispatch) => {
    dispatch?.(state.tr.replaceSelectionWith(nodes.break.create()).scrollIntoView());
    return true;
  },
  Enter: chainCommands(splitListItem(nodes.list_item), nextParagraph),
  Tab: chainCommands(goToNextCell(1), sinkListItem(nodes.list_item)),
  "Shift-Tab": chainCommands(goToNextCell(-1), liftListItem(nodes.list_item)),
});

function insertBlock(block: Node): Command {
  return (state, dispatch) => {
    const tr = state.tr;
    if (state.selection instanceof NodeSelection) tr.insert(state.selection.to, block);
    else tr.replaceSelectionWith(block);
    if (block.type === nodes.image) {
      const pos = tr.doc.resolve(tr.mapping.map(state.selection.from, -1));
      tr.doc.nodesBetween(pos.pos, tr.doc.content.size, (node, offset) => {
        if (node === block) tr.setSelection(NodeSelection.create(tr.doc, offset));
      });
    }
    dispatch?.(tr.scrollIntoView());
    return true;
  };
}

function command(action: Action, active: string[]): Command {
  switch (action) {
    case "undo":
      return undo;
    case "redo":
      return redo;
    case "strong":
    case "em":
    case "underline":
    case "strike":
      return toggleMark(marks[action]);
    case "ordered_list":
    case "bullet_list":
      return active.includes(action) ? liftListItem(nodes.list_item) : wrapInList(nodes[action]);
    case "removePhoto":
      return (state, dispatch) => {
        if (
          !(state.selection instanceof NodeSelection) ||
          state.selection.node.type !== nodes.image
        )
          return false;
        dispatch?.(state.tr.deleteSelection().scrollIntoView());
        return true;
      };
    case "table": {
      const row = nodes.table_row.create(
        null,
        Array.from({ length: 3 }, () => nodes.table_cell.createAndFill()!),
      );
      return insertBlock(nodes.table.create(null, [row, row, row]));
    }
    case "divider":
      return insertBlock(nodes.divider.create());
    default:
      return setBlockType(nodes[action]);
  }
}

export function editArticle({ doc, section, imageIndex, update }: Options): Canvas {
  unwrapJournal(section);
  let state = EditorState.create({
    doc: DOMParser.fromSchema(schema).parse(section),
    plugins: [keys, keymap(baseKeymap), history(), tableEditing(), liveLayout],
  });
  const layout = arrange(state);
  if (layout) state = state.apply(layout);
  const original = state.doc;
  const active = () => {
    const { $from, from, to, empty } = state.selection;
    const names = Object.keys(marks).filter((name) =>
      empty
        ? marks[name].isInSet(state.storedMarks ?? $from.marks())
        : state.doc.rangeHasMark(from, to, marks[name]),
    );
    for (let i = 1; i <= $from.depth; i++) names.push($from.node(i).type.name);
    return names;
  };
  function refresh() {
    const sel = state.selection;
    const photo =
      sel instanceof NodeSelection && sel.node.type === nodes.image ? sel.node.attrs : undefined;
    update(
      {
        active: active(),
        format: sel.$from.parent.type.name,
        link: activeLink(state).href,
        photo: photo ? { src: photo.src, alt: photo.alt, caption: photo.caption } : undefined,
        undo: undoDepth(state) > 0,
        redo: redoDepth(state) > 0,
      },
      !original.eq(state.doc),
    );
  }
  const view: EditorView = new EditorView(
    { mount: section },
    {
      state,
      attributes: {
        class: "lov-saved-section",
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": "文章内容",
      },
      dispatchTransaction(tr) {
        state = state.apply(tr);
        view.updateState(state);
        refresh();
      },
      handleClickOn(view, _pos, node, nodePos, _event, direct) {
        if (!direct || node.type !== nodes.image) return false;
        view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, nodePos)));
        view.focus();
        return true;
      },
    },
  );
  if (imageIndex !== undefined) {
    let i = 0;
    state.doc.descendants((node, pos) => {
      if (node.type === nodes.image && i++ === imageIndex)
        view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, pos)).scrollIntoView());
    });
  }
  view.focus();
  refresh();

  return {
    html() {
      const output = doc.createElement("section");
      output.className = "lov-saved-section";
      output.append(
        DOMSerializer.fromSchema(schema).serializeFragment(state.doc.content, { document: doc }),
      );
      unwrapJournal(output);
      output.querySelectorAll(":scope > :is(p,h1,h2,h3,h4)").forEach((el) => {
        if (!el.textContent?.trim()) el.remove();
      });
      if (!output.textContent?.trim() && !output.querySelector("img,video,audio,hr,table"))
        return null;
      return output.outerHTML;
    },
    run(action) {
      command(action, active())(state, view.dispatch, view);
      view.focus();
    },
    targetDrop(event) {
      const hit = view.posAtCoords({ left: event.clientX, top: event.clientY });
      if (!hit) return;
      const selection =
        hit.inside >= 0 && state.doc.nodeAt(hit.inside)?.type === nodes.image
          ? NodeSelection.create(state.doc, hit.inside)
          : Selection.near(state.doc.resolve(hit.pos));
      view.dispatch(state.tr.setSelection(selection));
    },
    setPhoto(photo, insert) {
      const sel = state.selection;
      if (!insert && sel instanceof NodeSelection && sel.node.type === nodes.image) {
        const attrs = {
          ...sel.node.attrs,
          ...photo,
          width: photo.src ? null : sel.node.attrs.width,
        };
        const tr = state.tr.setNodeMarkup(sel.from, undefined, attrs);
        view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, sel.from)));
      } else if (photo.src) {
        insertBlock(nodes.image.create(photo))(state, view.dispatch);
      }
      if (photo.src) view.focus();
    },
    setLink(href) {
      const { start, end } = activeLink(state);
      const tr = state.tr;
      if (start !== end) tr.removeMark(start, end, marks.link);
      if (href) {
        if (start === end) tr.insertText(href, start);
        tr.addMark(start, start === end ? start + href.length : end, marks.link.create({ href }));
      }
      view.dispatch(tr.scrollIntoView());
      view.focus();
    },
    destroy: () => view.destroy(),
  };
}
