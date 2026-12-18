import { useEffect, useRef, useState } from "react";

// Keep the original section, including gallery targets, data attributes and
// interaction hooks. Only human-facing copy can change in a template.
function templateFields(html: string) {
  const section = new DOMParser().parseFromString(html, "text/html").body.firstElementChild!;
  const walker = section.ownerDocument.createTreeWalker(section, NodeFilter.SHOW_TEXT);
  const fields: { node: Text; label: string; value: string }[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const parent = node.parentElement!;
    const value = node.data.trim();
    if (
      !value ||
      parent.closest(
        "script,style,svg,noscript,select,output,.filters,#pages,#matches,#eco-tip,#net-count,#records,#route-summary,[aria-hidden=true]",
      )
    )
      continue;
    const label = parent.closest("h1,h2,h3,h4")
      ? "标题"
      : parent.closest("figcaption")
        ? "图片说明"
        : parent.closest("a,button")
          ? "链接或按钮"
          : "文字";
    fields.push({ node, label, value });
  }
  return { section, fields };
}

interface Props {
  html: string;
  title: string;
  onSave: (html: string) => Promise<void>;
  onClose: () => void;
}

export function TemplateEditor({ html, title, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [{ section, fields }] = useState(() => templateFields(html));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setFailed(false);
    setBusy(true);
    const changes = new FormData(event.currentTarget);
    fields.forEach(({ node }, i) => {
      const text = String(changes.get(String(i)) ?? "").trim();
      node.data = node.data.replace(/\S[\s\S]*?(?=\s*$)/, () => text);
    });
    try {
      await onSave(section.outerHTML);
      onClose();
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="edit-heading"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto w-[min(680px,94vw)] rounded-xl bg-[#fafbf7] text-emerald-950 shadow-xl backdrop:bg-emerald-950/50"
    >
      <form className="flex max-h-[86dvh] flex-col" onSubmit={submit}>
        <header className="border-b border-emerald-950/10 p-5">
          <h2 id="edit-heading" className="truncate text-xl font-medium">
            编辑 · {title}
          </h2>
          <p className="mt-2 text-sm">保存后所有访客都能看到修改。原有排版和交互会保留。</p>
        </header>
        <div className="grid gap-4 overflow-auto p-5">
          {fields.map(({ label, value }, i) => (
            <label key={i} className="text-xs text-emerald-900">
              {label} {i + 1}
              <textarea
                name={String(i)}
                required
                rows={Math.min(8, Math.ceil(value.length / 28))}
                defaultValue={value}
                disabled={busy}
                className="mt-1 block w-full resize-y rounded-md border border-emerald-950/20 bg-white p-3 text-base leading-relaxed text-emerald-950 outline-emerald-700"
              />
            </label>
          ))}
          {!fields.length && <p>这个版块没有可编辑的文字。</p>}
        </div>
        {failed && (
          <p role="alert" className="px-5 py-2 text-sm text-red-700">
            未能保存，修改还在。请检查网络和编辑权限后重试。
          </p>
        )}
        <div className="flex justify-end gap-4 border-t border-emerald-950/10 p-4">
          <button type="button" onClick={onClose} disabled={busy} className="px-4">
            取消
          </button>
          <button
            disabled={busy || !fields.length}
            className="rounded-md bg-emerald-900 px-6 py-2 text-white disabled:opacity-60"
          >
            {busy ? "保存中…" : "保存"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
