import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, PenLine } from "lucide-react";
import { ArticleToc } from "@/components/ArticleToc";
import { getViewerContext } from "@/lib/auth/server";
import {
  assertValidSlug,
  getContentRepository,
  getPostTimelineInfo,
} from "@/lib/content";
import { renderMarkdown } from "@/lib/markdown-render";

export const dynamic = "force-dynamic";

interface PostPageProps {
  params: Promise<{ slug: string }>;
}

function safeDecodeSlug(rawSlug: string): string | null {
  try {
    return assertValidSlug(decodeURIComponent(rawSlug));
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: PostPageProps): Promise<Metadata> {
  const { slug: rawSlug } = await params;
  const slug = safeDecodeSlug(rawSlug);
  if (!slug) return { title: "未找到文章" };

  const { allowedVisibilities } = await getViewerContext();
  const repo = getContentRepository();
  const post = await repo.getPost(slug, allowedVisibilities);
  if (!post) return { title: "未找到文章" };

  return {
    title: post.title,
    description: post.summary,
  };
}

export default async function PostPage({ params }: PostPageProps) {
  const { slug: rawSlug } = await params;
  const slug = safeDecodeSlug(rawSlug);
  if (!slug) notFound();

  const { isOwner, allowedVisibilities } = await getViewerContext();
  const repo = getContentRepository();
  const post = await repo.getPost(slug, allowedVisibilities);
  if (!post) notFound();

  const { html, toc } = renderMarkdown(post.content);
  const timeline = getPostTimelineInfo(post);

  return (
    <article className="relative">
      {/* 文章头部元信息 */}
      <header className="mb-10 space-y-4 border-b border-border/80 pb-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <span
              className={
                timeline.isFuzzy
                  ? "italic font-medium text-accent"
                  : "font-mono"
              }
            >
              {timeline.displayDate}
            </span>
            {timeline.subDateLabel && (
              <span className="opacity-80">({timeline.subDateLabel})</span>
            )}
            {post.updatedAt && post.updatedAt !== post.date && (
              <span className="font-mono">更新于 {post.updatedAt}</span>
            )}
            <Link
              href={`/?category=${encodeURIComponent(post.category)}`}
              className="transition-colors hover:text-accent"
            >
              {post.category}
            </Link>
            <span>约 {post.readingMinutes} 分钟读完</span>
            {isOwner && post.visibility !== "public" && (
              <span className="rounded border border-accent/35 bg-accent/10 px-1.5 py-0.5 text-[11px] leading-none text-accent">
                {post.visibility === "private" ? "仅自己可见" : "草稿"}
              </span>
            )}
            {isOwner && post.source === "chatgpt" && (
              <span className="rounded border border-border bg-surface px-1.5 py-0.5 text-[11px] leading-none text-muted">
                来自 ChatGPT
              </span>
            )}
            {isOwner && post.starred && (
              <span className="text-amber-600 dark:text-amber-400">
                ★ 珍藏
              </span>
            )}
          </div>

          {isOwner && (
            <Link
              href={`/admin/editor?slug=${encodeURIComponent(post.slug)}&visibility=${post.visibility}`}
              className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs text-muted transition-colors hover:border-accent hover:text-accent"
            >
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
              编辑
            </Link>
          )}
        </div>

        <h1 className="font-serif text-2xl font-semibold leading-snug tracking-wide text-foreground sm:text-3xl">
          {post.title}
        </h1>

        {post.tags.length > 0 && (
          <div className="flex flex-wrap gap-2.5 pt-1">
            {post.tags.map((tag) => (
              <Link
                key={tag}
                href={`/?tag=${encodeURIComponent(tag)}`}
                className="text-xs text-muted transition-colors hover:text-accent"
              >
                #{tag}
              </Link>
            ))}
          </div>
        )}
      </header>

      {/* 移动端顶部折叠目录 / 桌面端右侧悬浮目录 */}
      <ArticleToc items={toc} />

      {/* Markdown 正文 */}
      <div
        className="prose-gewu"
        dangerouslySetInnerHTML={{ __html: html }}
      />

      {/* 文末导航 */}
      <footer className="mt-14 flex items-center justify-between border-t border-border/80 pt-6 text-sm text-muted">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 transition-colors hover:text-accent"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          返回双栏书房
        </Link>
        <Link
          href="/about"
          className="transition-colors hover:text-accent"
        >
          查看个人主页 →
        </Link>
      </footer>
    </article>
  );
}
