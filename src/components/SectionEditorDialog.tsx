import { useEffect, useRef, useState } from "react";
import {
  Bold,
  Check,
  Ellipsis,
  ImagePlus,
  ImageUp,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Monitor,
  Redo2,
  Smartphone,
  Strikethrough,
  Table2,
  Trash2,
  Underline,
  Undo2,
  X,
} from "lucide-react";
import { renderSection } from "@/lib/journal";
import { editArticle } from "./section-editor/article";
import { editTemplate } from "./section-editor/template";
import { validUrl, type Action, type Canvas, type Toolbar } from "./section-editor/editor";
import canvasCss from "./section-editor/canvas.css?inline";
import "./section-editor/dialog.css";

interface Props {
  initialHtml: string;
  article: boolean;
  imageIndex?: number;
  guide: boolean;
  onClose: () => void;
  onSave: (html: string) => Promise<void>;
  onDelete?: () => Promise<void>;
}

const tools = [
  ["strong", "加粗", Bold],
  ["em", "斜体", Italic],
  ["underline", "下划线", Underline],
  ["strike", "删除线", Strikethrough],
  ["bullet_list", "项目列表", List],
  ["ordered_list", "编号列表", ListOrdered],
  ["table", "插入表格", Table2],
  ["divider", "分隔线", Minus],
] as const;

function readPhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function SectionEditorDialog({
  initialHtml,
  article,
  imageIndex,
  guide,
  onClose,
  onSave,
  onDelete,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<Canvas | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const append = useRef(false);
  const [frame, setFrame] = useState<Document>();
  const [toolbar, setToolbar] = useState<Toolbar>();
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [phone, setPhone] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [panel, setPanel] = useState<"image" | "link" | null>(null);
  const photo = toolbar?.photo;

  useEffect(() => {
    const el = dialog.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    el.showModal();
    return () => {
      document.body.style.overflow = overflow;
      el.close();
    };
  }, []);

  useEffect(() => {
    if (!frame) return;
    const section = renderSection(
      frame,
      initialHtml || '<section class="lov-saved-section"><h1></h1></section>',
    );
    if (!section) return;
    if (!initialHtml) section.append(frame.createElement("p"));
    frame.querySelector("main")!.replaceChildren(section);
    const edit = article ? editArticle : editTemplate;
    const session = edit({
      doc: frame,
      section,
      imageIndex,
      update: (bar, changed) => {
        setToolbar(bar);
        setDirty(changed);
        setError("");
      },
    });
    canvas.current = session;
    const stay = (event: MouseEvent) => {
      if ((event.target as Element).closest("a,button")) event.preventDefault();
      setPanel(null);
    };
    frame.addEventListener("click", stay);
    return () => {
      frame.removeEventListener("click", stay);
      session.destroy();
      canvas.current = null;
    };
  }, [frame, initialHtml, article, imageIndex]);

  function cancel() {
    if (!busy && (!dirty || window.confirm("还有未发布的修改。确定放弃这些修改吗？"))) onClose();
  }
  async function save(remove = false) {
    if (busy || !canvas.current) return;
    if (remove && (!onDelete || !window.confirm("确定删除整篇文章吗？删除后无法恢复。"))) return;
    setBusy(true);
    try {
      if (remove) await onDelete!();
      else {
        const html = canvas.current.html();
        if (!html) {
          setError(article ? "请先写下内容或插入图片。" : "版块文字不能为空，请补全后再发布。");
          return;
        }
        await onSave(html);
      }
      onClose();
    } catch {
      setError((remove ? "删除失败。" : "保存失败，修改仍在。") + "请检查网络和编辑权限后重试。");
    } finally {
      setBusy(false);
    }
  }

  async function upload(files: File[], insert = false) {
    if (!files.length || busy || !canvas.current) return;
    setBusy(true);
    try {
      const photos = files.filter((file) => file.type.startsWith("image/"));
      if (!photos.length) throw new Error();
      for (const [index, file] of photos.entries()) {
        const src = await readPhoto(file);
        const image = new Image();
        image.src = src;
        await image.decode();
        canvas.current?.setPhoto({ src }, insert || index > 0);
        if (!article) break;
      }
      setPanel(null);
    } catch {
      setError("图片读取失败，请选择有效的图片文件。");
    } finally {
      setBusy(false);
    }
  }
  function choose(insert: boolean) {
    append.current = insert;
    picker.current!.click();
  }

  useEffect(() => {
    if (!frame) return;
    const keys = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (panel) setPanel(null);
        else cancel();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (!panel) void save();
      }
    };
    const files = (e: ClipboardEvent | DragEvent) => {
      const transfer = "clipboardData" in e ? e.clipboardData : e.dataTransfer;
      if (!transfer?.types.includes("Files")) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === "drop" && "dataTransfer" in e) canvas.current?.targetDrop(e);
      if (e.type !== "dragover") void upload(Array.from(transfer.files));
    };
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    frame.addEventListener("keydown", keys);
    document.addEventListener("keydown", keys);
    frame.addEventListener("paste", files, true);
    frame.addEventListener("dragover", files, true);
    frame.addEventListener("drop", files, true);
    window.addEventListener("beforeunload", warn);
    return () => {
      frame.removeEventListener("keydown", keys);
      document.removeEventListener("keydown", keys);
      frame.removeEventListener("paste", files, true);
      frame.removeEventListener("dragover", files, true);
      frame.removeEventListener("drop", files, true);
      window.removeEventListener("beforeunload", warn);
    };
  });

  const imageLabel = article && !photo ? "插入图片" : "更换图片";
  const title = initialHtml ? (article ? "编辑文章" : "编辑版块") : "新建文章";
  const showPhotoTools = article || !!photo || toolbar?.photoCount === 1;
  const run = (action: Action) => {
    setPanel(null);
    canvas.current?.run(action);
  };
  const source =
    '<!doctype html><html lang="zh-CN"><head><link rel="stylesheet" href="/mock/pond.css">' +
    (guide
      ? '<link rel="stylesheet" href="/mock/guide.css"><link rel="stylesheet" href="/mock/specimen.css">'
      : "") +
    "<style>" +
    canvasCss +
    "</style></head><body><main></main></body></html>";

  return (
    <dialog
      ref={dialog}
      aria-label={title}
      className="pond-editor"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <header>
        <div className="pe-name">
          <img src="/logo.svg" width="33" height="33" alt="" />
          <h2>{title}</h2>
          {dirty && <small>未发布</small>}
        </div>
        <div
          className="pe-devices"
          role="group"
          aria-label="画布宽度"
          onMouseDown={(e) => e.preventDefault()}
        >
          <button aria-label="电脑排版" aria-pressed={!phone} onClick={() => setPhone(false)}>
            <Monitor />
            电脑
          </button>
          <button aria-label="手机排版" aria-pressed={phone} onClick={() => setPhone(true)}>
            <Smartphone />
            手机
          </button>
        </div>
        <div className="pe-actions">
          {onDelete && (
            <button
              title="删除整篇文章"
              aria-label="删除整篇文章"
              disabled={busy}
              className="pe-delete"
              onClick={() => void save(true)}
            >
              <Trash2 />
            </button>
          )}
          <button disabled={busy} onClick={cancel}>
            取消
          </button>
          <button
            disabled={busy || !toolbar || !!panel}
            className="pe-publish"
            title="保存后，访客即可看到修改"
            onClick={() => void save()}
          >
            <Check />
            {busy ? "处理中…" : "保存发布"}
          </button>
        </div>
      </header>
      <fieldset
        className="pe-tools"
        data-expanded={expanded}
        disabled={busy || !toolbar}
        aria-label="编辑工具"
        onMouseDown={(e) => {
          if ((e.target as Element).closest("button")) e.preventDefault();
        }}
      >
        <button
          title="撤销"
          aria-label="撤销"
          disabled={!toolbar?.undo}
          onClick={() => run("undo")}
        >
          <Undo2 />
        </button>
        <button
          title="重做"
          aria-label="重做"
          disabled={!toolbar?.redo}
          onClick={() => run("redo")}
        >
          <Redo2 />
        </button>
        <i />
        {article && !photo && (
          <>
            <select
              aria-label="段落样式"
              value={toolbar?.format || "paragraph"}
              onChange={(e) => run(e.target.value as Action)}
            >
              <option value="paragraph">正文</option>
              <option value="title">大标题</option>
              <option value="heading">标题</option>
              <option value="h3">小标题</option>
              <option value="h4">四级标题</option>
              <option value="quote">引用</option>
              <option value="code_block">代码</option>
            </select>
            <i />
            {tools.map(([action, label, Icon]) => (
              <button
                key={action}
                className={action === "strong" || action === "em" ? "pe-common" : "pe-extra"}
                title={label}
                aria-label={label}
                aria-pressed={toolbar?.active.includes(action)}
                onClick={() => run(action)}
              >
                <Icon />
              </button>
            ))}
            <button
              className="pe-extra"
              title="添加或修改链接"
              aria-label="链接"
              aria-pressed={!!toolbar?.link || panel === "link"}
              onClick={() => setPanel(panel === "link" ? null : "link")}
            >
              <Link2 />
            </button>
            <i />
          </>
        )}
        {!article && (
          <span className="pe-tip">
            {photo
              ? "已选中图片"
              : toolbar?.photoCount
                ? "点文字直接修改，点图片可替换"
                : "点文字直接修改"}
          </span>
        )}
        {showPhotoTools && (
          <>
            <button className="pe-photo" aria-label={imageLabel} onClick={() => choose(false)}>
              <ImageUp />
              <span>{imageLabel}</span>
            </button>
            <button
              className={article && !photo ? "pe-extra" : ""}
              title="使用图片网址"
              aria-label="使用图片网址"
              aria-pressed={panel === "image"}
              onClick={() => setPanel(panel === "image" ? null : "image")}
            >
              {photo || !article ? <Link2 /> : "网络图片"}
            </button>
            {article && !photo && (
              <button
                className="pe-expand"
                aria-label="更多工具"
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
              >
                <Ellipsis />
              </button>
            )}
          </>
        )}
        {photo && article && (
          <>
            <button className="pe-photo" aria-label="再加一张" onClick={() => choose(true)}>
              <ImagePlus />
              <span>再加一张</span>
            </button>
            <i />
            <input
              aria-label="图片说明"
              placeholder="添加图片说明"
              value={photo.caption}
              onChange={(e) => canvas.current?.setPhoto({ caption: e.target.value })}
            />
            <button
              className="pe-delete"
              aria-label="删除图片"
              title="删除图片"
              onClick={() => run("removePhoto")}
            >
              <Trash2 />
            </button>
          </>
        )}
      </fieldset>
      <input
        type="file"
        hidden
        ref={picker}
        multiple={article}
        accept="image/*"
        onChange={(e) => {
          void upload(Array.from(e.target.files ?? []), append.current);
          e.target.value = "";
        }}
      />
      {panel && (
        <form
          key={panel}
          className="pe-panel"
          onSubmit={(e) => {
            e.preventDefault();
            const value = String(new FormData(e.currentTarget).get("url")).trim();
            if (!validUrl(value, panel === "image") && (value || panel === "image")) {
              setError("请填写有效的网址。");
              return;
            }
            if (panel === "link") canvas.current?.setLink?.(value);
            else canvas.current?.setPhoto({ src: value });
            setPanel(null);
          }}
        >
          <input
            autoFocus
            name="url"
            aria-label={panel === "link" ? "链接地址" : "图片网址"}
            placeholder={panel === "link" ? "输入链接地址" : "输入图片网址"}
            defaultValue={panel === "link" ? toolbar?.link : ""}
          />
          {panel === "link" && toolbar?.link && (
            <button
              type="button"
              onClick={() => {
                canvas.current?.setLink?.("");
                setPanel(null);
              }}
            >
              移除链接
            </button>
          )}
          <button className="pe-publish">应用</button>
          <button
            aria-label="关闭"
            type="button"
            onClick={() => {
              setPanel(null);
              setError("");
            }}
          >
            <X />
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="pe-workspace" inert={busy}>
        <iframe
          title="页面编辑画布"
          sandbox="allow-same-origin"
          srcDoc={source}
          data-phone={phone}
          onLoad={(event) => setFrame(event.currentTarget.contentDocument ?? undefined)}
        />
      </div>
    </dialog>
  );
}
