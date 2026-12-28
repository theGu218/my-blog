import Link from "next/link";
import { PenLine } from "lucide-react";
import { getViewerContext } from "@/lib/auth/server";
import { DEFAULT_SITE_PROFILE, getContentRepository } from "@/lib/content";
import { BeijingClock } from "./BeijingClock";
import { HeaderNavLinks } from "./HeaderNavLinks";
import { ThemeToggle } from "./ThemeToggle";
import { ViewModeSwitch } from "./ViewModeSwitch";

/**
 * 全站吸顶细线导航栏：
 * - 左侧：宋体站名（默认「秋水记」，动态读取自 content/profile.json）；
 * - 右侧：书房 / 项目 / 主页 + 低调细线「主人 / 访客」切换 + 圆形扩散明暗切换 + UTC+8 实时时钟。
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
    <header
      className="sticky top-0 z-30 border-b border-border"
      style={{
        backgroundColor: "var(--bg-header)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
      }}
    >
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link
          href="/"
          className="shrink-0 font-serif text-lg font-semibold tracking-[0.08em] text-foreground transition-colors hover:text-accent"
        >
          {siteTitle}
        </Link>

        <nav
          aria-label="主导航"
          className="flex min-w-0 items-center gap-3 text-xs sm:gap-5 sm:text-sm"
        >
          <HeaderNavLinks />

          {isOwner && (
            <>
              <span className="hidden h-3 w-px bg-border sm:inline-block" aria-hidden="true" />
              <Link
                href="/admin"
                className="text-muted transition-colors hover:text-accent"
              >
                管理
              </Link>
              <Link
                href="/admin/editor"
                className="hidden items-center gap-1 rounded-[2px] border border-border px-2 py-0.5 text-xs text-accent transition-colors hover:border-accent sm:inline-flex"
              >
                <PenLine className="h-3 w-3" aria-hidden="true" />
                写文章
              </Link>
            </>
          )}

          {isAuthenticatedOwner && (
            <div className="hidden sm:block">
              <ViewModeSwitch isVisitorPreview={isVisitorPreview} />
            </div>
          )}

          <ThemeToggle />
          <BeijingClock />
        </nav>
      </div>
    </header>
  );
}
