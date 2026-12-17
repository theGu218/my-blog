import Link from "next/link";
import type { PostSummary } from "@/lib/content";

interface PostListItemProps {
  post: PostSummary;
  /** 第 4 块主人登录后设为 true，用于展示私密/草稿小徽章 */
  showVisibilityBadge?: boolean;
}

const VISIBILITY_LABELS = {
  public: null,
  private: {
    text: "私密",
    className:
      "border-accent/35 bg-accent/10 text-accent",
  },
  draft: {
    text: "草稿",
    className:
      "border-border bg-surface-subtle text-muted",
  },
} as const;

/**
 * 单篇文章列表项：简洁清晰，突出标题、日期、摘要与分类。
 */
export function PostListItem({
  post,
  showVisibilityBadge = false,
}: PostListItemProps) {
  const badge = showVisibilityBadge ? VISIBILITY_LABELS[post.visibility] : null;
  const href = `/posts/${encodeURIComponent(post.slug)}`;

  return (
    <article className="group border-b border-border/70 py-6 first:pt-2 last:border-b-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        {post.date && (
          <time dateTime={post.date} className="font-mono tracking-tight">
            {post.date}
          </time>
        )}
        <Link
          href={`/archive?category=${encodeURIComponent(post.category)}`}
          className="transition-colors hover:text-accent"
        >
          {post.category}
        </Link>
        <span>约 {post.readingMinutes} 分钟</span>
        {badge && (
          <span
            className={`rounded border px-1.5 py-0.5 text-[11px] leading-none ${badge.className}`}
          >
            {badge.text}
          </span>
        )}
      </div>

      <h3 className="mt-2 font-serif text-xl font-semibold leading-snug text-foreground">
        <Link
          href={href}
          className="transition-colors group-hover:text-accent"
        >
          {post.title}
        </Link>
      </h3>

      {post.summary && (
        <p className="mt-2 line-clamp-2 text-sm leading-7 text-muted">
          {post.summary}
        </p>
      )}

      {post.tags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {post.tags.map((tag) => (
            <Link
              key={tag}
              href={`/archive?tag=${encodeURIComponent(tag)}`}
              className="text-xs text-muted/85 transition-colors hover:text-accent"
            >
              #{tag}
            </Link>
          ))}
        </div>
      )}
    </article>
  );
}
