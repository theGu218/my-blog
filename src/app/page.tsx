import Link from "next/link";
import { PostListItem } from "@/components/PostListItem";
import { ViewModeSwitch } from "@/components/ViewModeSwitch";
import { getViewerContext } from "@/lib/auth/server";
import { getContentRepository } from "@/lib/content";
import { siteConfig } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const {
    isAuthenticatedOwner,
    isVisitorPreview,
    isOwner,
    allowedVisibilities,
  } = await getViewerContext();
  const repo = getContentRepository();
  const posts = await repo.listPosts(allowedVisibilities);

  return (
    <div className="space-y-12">
      {/* 极简标题区 */}
      <section className="border-b border-border/80 pb-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-serif text-3xl font-semibold tracking-wide text-foreground">
            {siteConfig.title}
          </h1>
          {isAuthenticatedOwner && (
            <ViewModeSwitch isVisitorPreview={isVisitorPreview} />
          )}
        </div>
      </section>

      {/* 最新文章列表（访客或游客预览仅见公开，主人视角见全部） */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium tracking-wider text-muted">
            最新札记
            <span className="ml-2 font-mono text-xs opacity-75">
              ({posts.length})
            </span>
          </h2>
          <Link
            href="/archive"
            className="text-xs text-muted transition-colors hover:text-accent"
          >
            归档与搜索 →
          </Link>
        </div>

        {posts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-surface/60 px-6 py-12 text-center">
            <p className="font-serif text-base text-foreground">
              书桌已摆好，尚待落笔。
            </p>
            <p className="mt-2 text-sm text-muted">
              {isOwner
                ? "点击右上角「写文章」即可写下第一篇札记。"
                : "目前还没有公开的札记，写完第一篇公开文章后将在这里展示。"}
            </p>
          </div>
        ) : (
          <div>
            {posts.map((post) => (
              <PostListItem
                key={`${post.visibility}-${post.slug}`}
                post={post}
                showVisibilityBadge={isOwner}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
