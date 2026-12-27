import Link from "next/link";
import { PenLine } from "lucide-react";
import { getViewerContext } from "@/lib/auth/server";
import { DEFAULT_SITE_PROFILE, getContentRepository } from "@/lib/content";
import { siteConfig } from "@/lib/site";
import { ThemeToggle } from "./ThemeToggle";
import { ViewModeSwitch } from "./ViewModeSwitch";

/**
 * 全站顶部导航栏：
 * - 站点标题动态读取自 content/profile.json（可在主页后台随时改名）；
 * - 访客视角：极简导航（书房 / 主页）+ 明暗切换；
 * - 主人视角：额外显现「管理」「写文章」与「主人视角 / 游客视角」切换。
 */
export async function Header() {
  const { isAuthenticatedOwner, isVisitorPreview, isOwner } =
    await getViewerContext();

  let siteTitle = DEFAULT_SITE_PROFILE.siteTitle;
  try {
    const profile = await getContentRepository().getProfile();
    siteTitle = profile.siteTitle || siteTitle;
  } catch {
    // 使用默认站点名
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border/80 bg-background/85 backdrop-blur-sm">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-3 px-6">
        <Link
          href="/"
          className="shrink-0 font-serif text-lg font-semibold tracking-wider text-foreground transition-colors hover:text-accent"
        >
          {siteTitle}
        </Link>

        <nav
          aria-label="主导航"
          className="flex items-center gap-3 text-sm sm:gap-5"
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

          {isAuthenticatedOwner && (
            <div className="hidden md:block">
              <ViewModeSwitch isVisitorPreview={isVisitorPreview} />
            </div>
          )}

          <span className="h-3.5 w-px bg-border" aria-hidden="true" />
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
