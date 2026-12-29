import Link from "next/link";
import { getViewerContext } from "@/lib/auth/server";
import { DEFAULT_SITE_PROFILE, getContentRepository } from "@/lib/content";
import { ScrollToTopButton } from "./ScrollToTopButton";
import { ViewModeSwitch } from "./ViewModeSwitch";

/**
 * 极简一行页脚：
 * - 左侧：© 2026 顾梣 · 站名 · 公开札记篇数 + 低调后台入口「札」；
 * - 右侧：回到书房 → 与 返回顶部 ↑（游客预览模式下附带一键切回主人视角）。
 */
export async function Footer() {
  const { isVisitorPreview } = await getViewerContext();
  const repo = getContentRepository();

  let siteTitle = DEFAULT_SITE_PROFILE.siteTitle;
  let authorName = DEFAULT_SITE_PROFILE.name;
  let publicCount = 0;

  try {
    const [profile, publicPosts] = await Promise.all([
      repo.getProfile(),
      repo.listPosts(["public"]),
    ]);
    siteTitle = profile.siteTitle || siteTitle;
    authorName = profile.name || authorName;
    publicCount = publicPosts.length;
  } catch {
    // 静态回退或网络异常时优雅降级
  }

  return (
    <footer className="mt-20">
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-6 text-xs text-ink-muted sm:py-8">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              © {new Date().getFullYear()} {authorName} · {siteTitle}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">公开札记 {publicCount} 篇</span>
            <span aria-hidden="true">·</span>
            <Link
              href="/admin"
              className="text-ink-muted/70 transition-colors hover:text-foreground"
              title="主人入口"
            >
              札
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-muted">
            {isVisitorPreview && <ViewModeSwitch isVisitorPreview compact />}
            <Link
              href="/study"
              className="transition-colors hover:text-foreground"
            >
              前往书房 →
            </Link>
            <ScrollToTopButton />
          </div>
        </div>
      </div>
    </footer>
  );
}
