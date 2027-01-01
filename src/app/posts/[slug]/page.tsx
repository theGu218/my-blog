import { ViewTransition } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, PenLine } from "lucide-react";
import { ArticleEnhancer } from "@/components/ArticleEnhancer";
import { ArticleToc } from "@/components/ArticleToc";
import { GiscusComments } from "@/components/GiscusComments";
import { RevealBlock, RevealHairline } from "@/components/RevealMotion";
import { PageTransition } from "@/components/vertical/PageTransition";
import { getViewerContext } from "@/lib/auth/server";
import {
  assertValidSlug,
  getPostTimelineInfo,
} from "@/lib/content";
import {
  readPost,
  readPosts,
  readProfile,
} from "@/lib/content/cached-read";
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
  const post = await readPost(slug, allowedVisibilities);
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
  const [post, visiblePosts, profile] = await Promise.all([
    readPost(slug, allowedVisibilities),
    readPosts(allowedVisibilities),
    readProfile(),
  ]);
  if (!post) notFound();

  const { html, toc } = renderMarkdown(post.content);
  const timeline = getPostTimelineInfo(post);

  // 在当前视角允许的可见范围内定位上一篇（较早）与下一篇（较新），严防越权串联私密文章
  const currentIdx = visiblePosts.findIndex((p) => p.slug === post.slug);
  const newerPost = currentIdx > 0 ? visiblePosts[currentIdx - 1] : null;
  const olderPost =
    currentIdx >= 0 && currentIdx < visiblePosts.length - 1
      ? visiblePosts[currentIdx + 1]
      : null;

  return (
    <PageTransition>
    <div
      className={
        toc.length > 0
          ? "grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_184px]"
          : "mx-auto w-full max-w-[720px]"
      }
    >
      <article className="min-w-0 w-full">
        {/* 文章头部元信息：返回书房 + 大号宋体标题 + 等宽元数据 + 1px 细线 */}
        <header className="mb-10 space-y-5">
          <RevealBlock className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/study"
                transitionTypes={["nav-back"]}
                className="inline-flex items-center gap-1.5 border-b border-transparent pb-0.5 font-mono text-xs text-muted transition-colors hover:border-accent hover:text-accent"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                返回书房
              </Link>

              {isOwner && (
                <Link
                  href={`/admin/editor?slug=${encodeURIComponent(post.slug)}&visibility=${post.visibility}`}
                  transitionTypes={["nav-forward"]}
                  className="inline-flex items-center gap-1 border-b border-transparent pb-0.5 font-mono text-xs text-ink-muted transition-colors hover:border-accent hover:text-accent"
                >
                  <PenLine className="h-3 w-3" aria-hidden="true" />
                  编辑
                </Link>
              )}
            </div>

          <ViewTransition
            name={`post-title-${post.slug}`}
            share="qs-title"
            default="none"
          >
            <h1 className="font-serif text-2xl font-semibold leading-[1.32] tracking-wide text-foreground sm:text-4xl">
              {post.title}
            </h1>
          </ViewTransition>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-xs text-ink-muted">
            <span
              className={
                timeline.isFuzzy ? "italic text-accent" : ""
              }
            >
              {timeline.displayDate}
            </span>
            {timeline.subDateLabel && (
              <span
                className={
                  timeline.isMemoryNote ? "italic text-accent" : undefined
                }
              >
                ({timeline.subDateLabel})
              </span>
            )}
            {post.updatedAt && post.updatedAt !== post.date && (
              <span>· 更新于 {post.updatedAt}</span>
            )}
            <span aria-hidden="true">·</span>
            <Link
              href={`/study?category=${encodeURIComponent(post.category)}`}
              transitionTypes={["nav-back"]}
              className="transition-colors hover:text-accent"
            >
              {post.category}
            </Link>
            <span aria-hidden="true">·</span>
            <span>约 {post.readingMinutes} 分钟读完</span>
            {isOwner && post.visibility !== "public" && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-accent">
                  {post.visibility === "private" ? "仅自己可见" : "草稿"}
                </span>
              </>
            )}
            {isOwner && post.source === "chatgpt" && (
              <>
                <span aria-hidden="true">·</span>
                <span>来自 ChatGPT</span>
              </>
            )}
            {isOwner && post.starred && (
              <span className="text-accent">★ 珍藏</span>
            )}
          </div>

          {post.tags.length > 0 && (
            <div className="flex flex-wrap gap-3 font-mono text-xs text-ink-muted">
              {post.tags.map((tag) => (
                <Link
                  key={tag}
                  href={`/study?tag=${encodeURIComponent(tag)}`}
                  transitionTypes={["nav-back"]}
                  className="transition-colors hover:text-accent"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}
        </RevealBlock>

        <RevealHairline />
      </header>

      {/* 顶部阅读进度条 + 代码一键复制 + 正文图片高清灯箱 */}
      <ArticleEnhancer containerId="gewu-article-body" />

      {/* 移动端与平板顶部折叠目录 */}
      <ArticleToc items={toc} variant="mobile" />

      {/* Markdown 正文 */}
      <RevealBlock delay={1}>
        <div
          id="gewu-article-body"
          className="prose-gewu"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </RevealBlock>

      {/* 上一篇 / 下一篇串联（无方框细线风格） */}
      {(olderPost || newerPost) && (
        <nav
          aria-label="相邻札记导航"
          className="mt-12 grid grid-cols-1 gap-6 border-t border-border pt-8 sm:grid-cols-2"
        >
          {olderPost ? (
            <Link
              href={`/posts/${encodeURIComponent(olderPost.slug)}`}
              transitionTypes={["nav-back"]}
              className="group block space-y-1 transition-colors"
            >
              <span className="font-mono text-xs text-ink-muted">← 上一篇</span>
              <p className="line-clamp-1 font-serif text-sm font-semibold text-foreground transition-colors group-hover:text-accent">
                {olderPost.title}
              </p>
            </Link>
          ) : (
            <div className="hidden sm:block" />
          )}

          {newerPost ? (
            <Link
              href={`/posts/${encodeURIComponent(newerPost.slug)}`}
              transitionTypes={["nav-forward"]}
              className="group block space-y-1 transition-colors sm:text-right"
            >
              <span className="font-mono text-xs text-ink-muted">下一篇 →</span>
              <p className="line-clamp-1 font-serif text-sm font-semibold text-foreground transition-colors group-hover:text-accent">
                {newerPost.title}
              </p>
            </Link>
          ) : null}
        </nav>
      )}

      {/* 公开文章底部表情共鸣与评论区（私密文章与草稿物理隔离不挂载） */}
      {post.visibility === "public" && (
        <GiscusComments
          config={profile.giscus}
          term={post.slug}
          isOwner={isOwner}
        />
      )}

      {/* 文末导航 */}
      <div className="mt-14 flex items-center justify-between border-t border-border pt-6 font-mono text-xs text-muted">
        <Link
          href="/study"
          transitionTypes={["nav-back"]}
          className="inline-flex items-center gap-1.5 transition-colors hover:text-accent"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          返回书房
        </Link>
        <Link
          href="/"
          transitionTypes={["nav-back"]}
          className="transition-colors hover:text-accent"
        >
          返回主页 →
        </Link>
      </div>
    </article>

      {/* 宽屏书卷右侧粘性目录（永不遮挡右侧 76px 书脊） */}
      {toc.length > 0 && <ArticleToc items={toc} variant="sidebar" />}
    </div>
    </PageTransition>
  );
}
