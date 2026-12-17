import Link from "next/link";
import { PenLine, Search } from "lucide-react";
import { getViewerContext } from "@/lib/auth/server";
import { siteConfig } from "@/lib/site";
import { ThemeToggle } from "./ThemeToggle";

/**
 * 全站顶部导航栏：
 * - 访客视角：极简导航 + 搜索 + 明暗切换（不暴露任何登录或后台按钮）；
 * - 主人视角（登录后）：额外显现「写文章」与「管理」入口。
 */
export async function Header() {
  const { isOwner } = await getViewerContext();

  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur-sm">
      <div className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-6">
        <Link
          href="/"
          className="font-serif text-lg font-semibold tracking-wider text-foreground transition-colors hover:text-accent"
        >
          {siteConfig.title}
        </Link>

        <nav
          aria-label="主导航"
          className="flex items-center gap-3.5 text-sm sm:gap-5"
        >
          {siteConfig.nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-muted transition-colors hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}

          {isOwner && (
            <>
              <Link
                href="/admin"
                className="text-accent transition-colors hover:underline underline-offset-4"
              >
                管理
              </Link>
              <Link
                href="/admin/editor"
                className="hidden items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-2.5 py-1 text-xs font-medium text-accent transition-colors hover:bg-accent/15 sm:inline-flex"
              >
                <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                写文章
              </Link>
            </>
          )}

          <span className="h-3.5 w-px bg-border" aria-hidden="true" />
          <div className="flex items-center gap-1">
            <Link
              href="/archive?focus=search"
              aria-label="搜索文章"
              title="搜索文章"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-subtle hover:text-foreground"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </Link>
            <ThemeToggle />
          </div>
        </nav>
      </div>
    </header>
  );
}
