import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/hooks/useSession";

type LoginSearch = {
  request?: "admin" | "subscriber";
  mode?: "signup" | "login";
};
type RequestRole = NonNullable<LoginSearch["request"]>;

export const Route = createFileRoute("/login")({
  head: () => ({ meta: [{ title: "登录与注册 | 北然生态基地" }] }),
  validateSearch: (s: Record<string, unknown>): LoginSearch => ({
    request: s.request === "admin" || s.request === "subscriber" ? s.request : undefined,
    mode: s.mode === "signup" || s.mode === "login" ? s.mode : undefined,
  }),
  component: LoginPage,
});

// Always submit as the authenticated account. Signing up may require an email
// confirmation first, and the same reader can come back to apply after login.
async function requestAccess(userId: string, role: RequestRole, note: string) {
  const { data: held, error: readError } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  if (readError) throw readError;
  if (held.some((r) => r.role === "owner" || r.role === "admin" || r.role === role)) {
    return "当前账号已有相应权限，可返回首页。";
  }
  const { data: pending, error: checkError } = await supabase
    .from("role_requests")
    .select("id")
    .eq("user_id", userId)
    .eq("requested_role", role)
    .eq("status", "pending")
    .limit(1);
  if (checkError) throw checkError;
  if (pending.length) return "申请正在审核中，无需重复提交。";
  const { error } = await supabase.from("role_requests").insert({
    user_id: userId,
    requested_role: role,
    note: note.trim() || null,
  });
  if (error) throw error;
  return role === "admin"
    ? "编辑申请已提交。站点所有者批准后，重新打开网站即可编辑。"
    : "订阅申请已提交，请等待审核。";
}

function LoginPage() {
  const { request, mode: initialMode } = Route.useSearch();
  const navigate = useNavigate();
  const { user, roles, signOut } = useSession();
  const [mode, setMode] = useState<"signup" | "login">(
    initialMode ?? (request ? "signup" : "login"),
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<RequestRole | "none">(request ?? "none");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const canEdit = roles.includes("owner") || roles.includes("admin");
  const applying = Boolean(user) || mode === "signup" || role !== "none";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    let account = user;
    try {
      if (!account && mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo:
              window.location.origin + "/login" + (role === "none" ? "" : "?request=" + role),
            data: { display_name: displayName.trim() || email.split("@")[0] },
          },
        });
        if (error) throw error;
        if (!data.session) {
          setPassword("");
          setMessage(
            "请查收邮箱中的确认链接。完成验证并登录后，可从“账户”提交权限申请。已注册的邮箱可直接登录。",
          );
          return;
        }
        account = data.session.user;
      } else if (!account) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        account = data.user;
      }
      setPassword("");
      if (role === "none" || canEdit) {
        await navigate({ to: "/" });
        return;
      }
      setMessage(await requestAccess(account.id, role, note));
    } catch (err) {
      if (account) setError("已登录，但申请未能提交。请检查网络后重试。");
      else {
        const detail = err instanceof Error ? err.message : "";
        setError(
          /already registered/i.test(detail)
            ? "邮箱已注册，请切换到登录。"
            : /invalid login credentials/i.test(detail)
              ? "邮箱或密码不正确，请重试。"
              : /email not confirmed/i.test(detail)
                ? "请先在邮箱中确认注册。"
                : /rate limit/i.test(detail)
                  ? "尝试过于频繁，请稍后再试。"
                  : detail || "暂时无法登录，请稍后再试。",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  const input =
    "mt-1 w-full rounded-md border border-emerald-950/20 bg-white px-3 py-2.5 text-base outline-emerald-700";
  const button =
    "rounded-md bg-emerald-900 py-3 text-white hover:bg-emerald-800 disabled:opacity-60";
  const title = message
    ? "操作提示"
    : user
      ? canEdit
        ? "我的账户"
        : "申请权限"
      : mode === "signup"
        ? "注册账号"
        : "登录";
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#f5f5ed] p-5 text-emerald-950">
      <section className="w-full max-w-md rounded-2xl border border-emerald-950/10 bg-white p-7 shadow-sm sm:p-9">
        <div className="mb-7 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 font-serif text-lg font-semibold">
            <img src="/logo.svg" width="44" height="44" alt="" />
            北然生态基地
          </Link>
          <Link to="/" className="text-sm hover:underline">
            返回首页
          </Link>
        </div>
        <h1 className="mb-4 text-2xl font-semibold">{title}</h1>
        {user && <p className="mb-4 break-words text-sm text-emerald-950/70">{user.email}</p>}
        {message ? (
          <div className="grid gap-5">
            <p role="status" className="leading-7">
              {message}
            </p>
            <Link to="/" className={button + " text-center"}>
              返回首页
            </Link>
            {!user && (
              <button
                onClick={() => {
                  setMode("login");
                  setMessage("");
                }}
              >
                去登录
              </button>
            )}
          </div>
        ) : user && canEdit ? (
          <div className="grid gap-5">
            <p>打开需要修改的页面，点击版块右上角的“编辑”。</p>
            <Link to="/" className={button + " text-center"}>
              进入网站编辑
            </Link>
            <Link to="/admin" className="text-center underline">
              管理后台
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="grid gap-4 text-sm">
            {!user && (
              <>
                <label>
                  邮箱
                  <input
                    className={input}
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <label>
                  密码
                  <input
                    className={input}
                    required
                    type="password"
                    minLength={6}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                {mode === "signup" && (
                  <label>
                    显示名称（可选）
                    <input
                      className={input}
                      autoComplete="nickname"
                      maxLength={60}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                    />
                  </label>
                )}
              </>
            )}
            {applying && (
              <>
                <label>
                  申请身份
                  <select
                    className={input}
                    value={role}
                    onChange={(e) => setRole(e.target.value as typeof role)}
                  >
                    <option value="none">普通账号</option>
                    <option value="subscriber">订阅用户</option>
                    <option value="admin">管理员（可编辑网站）</option>
                  </select>
                </label>
                {role !== "none" && (
                  <label>
                    申请说明（可选）
                    <textarea
                      rows={2}
                      value={note}
                      maxLength={500}
                      onChange={(e) => setNote(e.target.value)}
                      className={input}
                    />
                  </label>
                )}
                {role === "admin" && (
                  <p className="leading-6 text-emerald-900">
                    编辑权限由站点所有者审批。通过后可修改公开内容，请在说明中注明你的姓名和分工。
                  </p>
                )}
              </>
            )}
            {error && (
              <p role="alert" className="text-red-700">
                {error}
              </p>
            )}
            <button type="submit" disabled={busy} className={button}>
              {busy
                ? "处理中…"
                : user
                  ? role === "none"
                    ? "返回首页"
                    : "提交申请"
                  : (mode === "signup" ? "注册" : "登录") + (role === "none" ? "" : "并提交申请")}
            </button>
            {!user && (
              <button
                type="button"
                disabled={busy}
                className="p-1 text-emerald-800"
                onClick={() => {
                  setError("");
                  setMode(mode === "signup" ? "login" : "signup");
                }}
              >
                {mode === "signup" ? "已有账号？去登录" : "没有账号？去注册"}
              </button>
            )}
          </form>
        )}
        {user && (
          <button
            className="mt-5 w-full text-sm"
            disabled={busy}
            onClick={async () => {
              await signOut();
              setMode("login");
              setError("");
              setMessage("");
            }}
          >
            退出登录
          </button>
        )}
      </section>
    </main>
  );
}
