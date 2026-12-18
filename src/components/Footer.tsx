import { useEffect, useState, useCallback, useRef } from "react";
import { Mail } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/useSession";

type FeedbackMsg = {
  id: string;
  name: string | null;
  email: string | null;
  body: string;
  is_read: boolean;
  created_at: string;
};

export function Footer({ inquiry }: { inquiry?: { draft: string } }) {
  const { user, roles } = useSession();
  const isAdmin = roles.includes("owner") || roles.includes("admin");
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [messages, setMessages] = useState<FeedbackMsg[]>([]);
  const [body, setBody] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState(false);
  const lastPrompt = useRef("");
  const [sent, setSent] = useState(false);

  const loadUnread = useCallback(async () => {
    if (!isAdmin) return;
    const { count } = await supabase
      .from("feedback_messages")
      .select("id", { count: "exact", head: true })
      .eq("is_read", false);
    setUnread(count ?? 0);
  }, [isAdmin]);

  const loadMessages = useCallback(async () => {
    if (!isAdmin) return;
    const { data } = await supabase
      .from("feedback_messages")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    setMessages((data ?? []) as FeedbackMsg[]);
  }, [isAdmin]);

  useEffect(() => {
    void loadUnread();
    if (!isAdmin) return;
    const ch = supabase
      .channel("feedback_unread")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "feedback_messages" },
        () => void loadUnread(),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [isAdmin, loadUnread]);

  useEffect(() => {
    if (!inquiry) return;
    if (isAdmin) void loadMessages();
    const previous = lastPrompt.current;
    setBody((current) => (!current.trim() || current === previous ? inquiry.draft : current));
    lastPrompt.current = inquiry.draft;
    setSendError(false);
    setSent(false);
    setOpen(true);
  }, [inquiry, isAdmin, loadMessages]);

  const handleOpen = async () => {
    setSendError(false);
    setSent(false);
    setOpen(true);
    if (isAdmin) await loadMessages();
  };

  const markRead = async (id: string) => {
    await supabase.from("feedback_messages").update({ is_read: true }).eq("id", id);
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, is_read: true } : m)));
    void loadUnread();
  };

  const deleteMsg = async (id: string) => {
    await supabase.from("feedback_messages").delete().eq("id", id);
    setMessages((prev) => prev.filter((m) => m.id !== id));
    void loadUnread();
  };

  const sendMessage = async () => {
    if (sending || !body.trim()) return;
    setSendError(false);
    setSending(true);
    try {
      const { error } = await supabase.from("feedback_messages").insert({
        body: body.trim(),
        name: name.trim() || null,
        email: email.trim() || null,
        user_id: user?.id ?? null,
      });
      if (error) throw error;
      setBody("");
      setName("");
      setEmail("");
      setSent(true);
      void loadUnread();
    } catch {
      setSendError(true);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <footer className="base-footer">
        <div>
          <strong>北然生态基地</strong>
          <p>海南 · 海口&emsp;「北然」在当地方言里是回家的意思。</p>
        </div>
        <button type="button" onClick={handleOpen}>
          <Mail size={19} strokeWidth={1.5} />
          {isAdmin ? `查看留言（${unread}）` : "给北然留言"}
        </button>
      </footer>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          aria-describedby={undefined}
          className="max-w-[min(92vw,620px)] gap-0 border-0 bg-[#fbfaf4] p-0 text-[#143d2c]"
        >
          <DialogTitle className="border-b border-neutral-200 px-5 py-5 font-serif">
            {isAdmin ? `留言收件箱（未读 ${unread}）` : "给北然留言"}
          </DialogTitle>
          <div className="max-h-[70vh] overflow-y-auto p-5">
            {isAdmin ? (
              messages.length === 0 ? (
                <p className="py-10 text-center text-sm text-neutral-500">暂无留言</p>
              ) : (
                <ul className="space-y-3">
                  {messages.map((m) => (
                    <li
                      key={m.id}
                      className={`rounded-lg border p-3 ${m.is_read ? "border-neutral-200 bg-white" : "border-emerald-300 bg-emerald-50/50"}`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs text-neutral-500">
                        <span>
                          {m.name || "匿名"}
                          {m.email ? ` · ${m.email}` : ""}
                        </span>
                        <span>{new Date(m.created_at).toLocaleString("zh-CN")}</span>
                      </div>
                      <p className="my-2 whitespace-pre-wrap text-sm text-neutral-800">{m.body}</p>
                      <div className="flex gap-2 text-xs">
                        {!m.is_read && (
                          <button
                            onClick={() => markRead(m.id)}
                            className="rounded border border-emerald-700 px-2 py-1 text-emerald-800 hover:bg-emerald-50"
                          >
                            标为已读
                          </button>
                        )}
                        <button
                          onClick={() => deleteMsg(m.id)}
                          className="rounded border border-neutral-300 px-2 py-1 text-neutral-600 hover:bg-neutral-100"
                        >
                          删除
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )
            ) : sent ? (
              <div className="py-10 text-center">
                <p className="font-serif text-lg text-emerald-800">留言已送达，谢谢你。</p>
                <button
                  onClick={() => setSent(false)}
                  className="mt-4 text-sm text-emerald-700 underline"
                >
                  再写一条
                </button>
              </div>
            ) : (
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void sendMessage();
                }}
              >
                <p className="text-sm text-neutral-600">
                  留言会发到基地的收件箱。如果希望收到回复，请留下邮箱。
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    aria-label="称呼"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="您的称呼（可选）"
                    className="rounded border border-neutral-300 px-3 py-2 text-sm"
                  />
                  <input
                    aria-label="邮箱"
                    autoComplete="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="邮箱（可选，便于回复）"
                    className="rounded border border-neutral-300 px-3 py-2 text-sm"
                  />
                </div>
                <textarea
                  aria-label="留言内容"
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={6}
                  maxLength={2000}
                  placeholder="想对我们说点什么？"
                  className="w-full rounded border border-neutral-300 px-3 py-2 text-sm"
                />
                <div className="flex items-center justify-between">
                  {sendError && (
                    <span role="alert" className="text-sm text-red-800">
                      暂时没能送达，内容已保留，请重试。
                    </span>
                  )}
                  <span className="text-xs text-neutral-500">{body.length}/2000</span>
                  <button
                    type="submit"
                    disabled={sending || !body.trim()}
                    className="rounded bg-emerald-700 px-4 py-2 text-sm text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {sending ? "发送中…" : "发送"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
