import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ArticleToc } from "@/components/ArticleToc";
import { getViewerContext } from "@/lib/auth/server";
import {
  assertValidSlug,
  getContentRepository,
  getPostTimelineInfo,
} from "@/lib/content";
import { renderMarkdown } from "@/lib/markdown-render";
import { getMcpSandboxPrefix } from "@/lib/mcp/config";

export const dynamic = "force-dynamic";

interface SandboxPostPageProps {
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
}: SandboxPostPageProps): Promise<Metadata> {
  const sandboxPrefix = getMcpSandboxPrefix();
  if (!sandboxPrefix) return { title: "未找到文章" };

  const { isOwner } = await getViewerContext();
  if (!isOwner) return { title: "未找到文章" };

  const { slug: rawSlug } = await params;
  const slug = safeDecodeSlug(rawSlug);
  if (!slug) return { title: "未找到文章" };

  const repo = getContentRepository({ pathPrefix: sandboxPrefix });
  const post = await repo.getPost(slug, ["private", "draft", "public"]);
  if (!post) return { title: "未找到文章" };

  return {
    title: `${post.title}（沙盒测试）`,
  };
}

/**
 * WP01 隔离沙盒手记阅读页：
 * - 未登录访客或游客预览模式一律返回 404；
 * - 仅已登录站长可打开核对通过 ChatGPT 写入沙盒目录的测试手记。
 */
export default async function SandboxPostPage({
  params,
}: SandboxPostPageProps) {
  const sandboxPrefix = getMcpSandboxPrefix();
  if (!sandboxPrefix) notFound();

  const { isOwner } = await getViewerContext();
  if (!isOwner) notFound();

  const { slug: rawSlug } = await params;
  const slug = safeDecodeSlug(rawSlug);
  if (!slug) notFound();

  const repo = getContentRepository({ pathPrefix: sandboxPrefix });
  const post = await repo.getPost(slug, ["private", "draft", "public"]);
  if (!post) notFound();

  const { html, toc } = renderMarkdown(post.content);
  const timeline = getPostTimelineInfo(post);

  return (
    <article className="relative space-y-6">
      <div className="rounded-lg border border-accent/35 bg-accent/10 px-4 py-2.5 text-xs text-accent">
        隔离沙盒测试手记（存储目录：<code className="font-mono">{sandboxPrefix}</code>）· 仅站长登录可见，不影响正式手记。
      </div>

      <header className="mb-8 space-y-4 border-b border-border/80 pb-6">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span
            className={
              timeline.isFuzzy ? "italic font-medium text-accent" : "font-mono"
            }
          >
            {timeline.displayDate}
          </span>
          {timeline.subDateLabel && (
            <span className="opacity-80">({timeline.subDateLabel})</span>
          )}
          <span>{post.category}</span>
          <span className="rounded border border-accent/35 bg-accent/10 px-1.5 py-0.5 text-[11px] leading-none text-accent">
            {post.visibility === "private" ? "仅自己可见" : "草稿"}
          </span>
          {post.source === "chatgpt" && (
            <span className="rounded border border-border bg-surface px-1.5 py-0.5 text-[11px] leading-none text-muted">
              来自 ChatGPT
            </span>
          )}
          {post.starred && (
            <span className="text-amber-600 dark:text-amber-400">★ 珍藏</span>
          )}
        </div>

        <h1 className="font-serif text-2xl font-semibold leading-snug tracking-wide text-foreground sm:text-3xl">
          {post.title}
        </h1>
      </header>

      <ArticleToc items={toc} />

      <div
        className="prose-gewu"
        dangerouslySetInnerHTML={{ __html: html }}
      />

      <footer className="mt-12 border-t border-border/80 pt-6 text-sm text-muted">
        <Link
          href="/study"
          className="inline-flex items-center gap-1.5 transition-colors hover:text-accent"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          返回双栏书房
        </Link>
      </footer>
    </article>
  );
}
