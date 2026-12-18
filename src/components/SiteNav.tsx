import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronDown, Menu, UserRound, X } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSession } from "@/hooks/useSession";

const NAV = [
  { to: "/", cn: "首页", en: "Home" },
  { to: "/story", cn: "阿丰的故事", en: "Our story" },
  { to: "/species", cn: "物种图鉴", en: "Field guide" },
  { to: "/courses", cn: "自然课程", en: "Nature courses" },
  { to: "/ecofarming", cn: "生态种养", en: "Pond life" },
  { to: "/community", cn: "本地社区", en: "Community" },
  { to: "/gifts", cn: "基地物产", en: "Farm produce" },
] as const;

export function SiteNav() {
  const { user, roles, signOut } = useSession();
  const navigate = useNavigate();
  const isAdmin = roles.includes("owner") || roles.includes("admin");
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <nav
      className="base-nav"
      aria-label="主导航"
      onKeyDown={(e) => {
        if (e.key === "Escape") setMenuOpen(false);
      }}
    >
      <div className="base-bar">
        <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
          <img src="/logo.svg" alt="" width="56" height="56" />
          <span>
            北然生态基地<small>Beiran Ecological Base</small>
          </span>
        </Link>
        <div id="site-menu" className={menuOpen ? "base-links is-open" : "base-links"}>
          {NAV.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              activeOptions={{ exact: true }}
              onClick={() => setMenuOpen(false)}
            >
              {n.cn}
              <small lang="en">{n.en}</small>
            </Link>
          ))}
        </div>
        <div className="account-menu">
          <DropdownMenu
            onOpenChange={(open) => {
              if (open) setMenuOpen(false);
            }}
          >
            <DropdownMenuTrigger
              className="flex min-h-11 min-w-10 items-center justify-center gap-1.5 whitespace-nowrap"
              aria-label={user ? "我的账户" : "登录与注册"}
            >
              <UserRound strokeWidth={1.5} size={19} />
              <span className="max-[360px]:hidden">{user ? "账户" : "登录"}</span>
              <ChevronDown className="max-[360px]:hidden" size={14} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40 text-emerald-950">
              {user ? (
                <>
                  <p className="max-w-64 break-words p-2 text-xs">{user.email}</p>
                  {isAdmin ? (
                    <DropdownMenuItem asChild>
                      <Link to="/admin">管理后台</Link>
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem asChild>
                      <Link to="/login" search={{ request: "admin" }}>
                        申请编辑权限
                      </Link>
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    onSelect={async () => {
                      await signOut();
                      navigate({ to: "/" });
                    }}
                  >
                    退出登录
                  </DropdownMenuItem>
                </>
              ) : (
                <>
                  <DropdownMenuItem asChild>
                    <Link to="/login" search={{ mode: "login" }}>
                      登录
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/login" search={{ request: "subscriber", mode: "signup" }}>
                      注册账号
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/login" search={{ request: "admin", mode: "signup" }}>
                      申请编辑权限
                    </Link>
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <button
            className="base-toggle"
            type="button"
            aria-label={menuOpen ? "收起菜单" : "展开菜单"}
            aria-controls="site-menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
    </nav>
  );
}
