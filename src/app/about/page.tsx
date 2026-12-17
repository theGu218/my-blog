import type { Metadata } from "next";
import Link from "next/link";
import { getViewerContext } from "@/lib/auth/server";
import { getContentRepository } from "@/lib/content";
import { siteConfig } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "关于",
  description: `关于 ${siteConfig.author} 与 ${siteConfig.title}。`,
};

export default async function AboutPage() {
  const { isOwner, allowedVisibilities } = await getViewerContext();
  const posts = await getContentRepository().listPosts(allowedVisibilities);
  const publicCount = posts.filter((p) => p.visibility === "public").length;
  const privateCount = posts.filter((p) => p.visibility === "private").length;
  const draftCount = posts.filter((p) => p.visibility === "draft").length;

  return (
    <div className="space-y-8">
      <header className="space-y-2 border-b border-border/80 pb-6">
        <h1 className="font-serif text-2xl font-semibold text-foreground">
          关于
        </h1>
        <p className="text-sm text-muted">
          {siteConfig.title} · {siteConfig.author}
        </p>
      </header>

      <div className="space-y-5 text-base leading-8 text-foreground/90">
        <p>
          你好，我是 <strong>{siteConfig.author}</strong>。这里叫「{siteConfig.title}」，是一个安静用来记录思考过程、随笔与专业学习笔记的地方。
        </p>
        <p>
          比起随手发一条很快被信息流冲走的动态，我更希望在电脑前把一件事情想清楚、写下来。所有文字与配图均以纯文本 Markdown 长期保存在自己的仓库中，期待五年、十年后回看时，能看清当时的思路与心境。
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-6 border-t border-border/80 pt-6 text-xs text-muted">
        <span>公开札记：{publicCount} 篇</span>
        {isOwner && (
          <span className="text-accent">
            私密 {privateCount} 篇 · 草稿 {draftCount} 篇
          </span>
        )}
        <Link href="/archive" className="text-accent hover:underline">
          前往归档翻看 →
        </Link>
      </div>
    </div>
  );
}
