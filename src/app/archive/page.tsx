import type { Metadata } from "next";
import { ArchiveBrowser } from "@/components/ArchiveBrowser";
import { getViewerContext } from "@/lib/auth/server";
import { getContentRepository } from "@/lib/content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "归档",
  description: "按年份、分类、标签浏览与搜索格物札记。",
};

interface ArchivePageProps {
  searchParams: Promise<{
    q?: string | string[];
    category?: string | string[];
    tag?: string | string[];
    focus?: string | string[];
  }>;
}

function firstParam(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0] ?? "";
  return val ?? "";
}

export default async function ArchivePage({ searchParams }: ArchivePageProps) {
  const [{ isOwner, allowedVisibilities }, sp] = await Promise.all([
    getViewerContext(),
    searchParams,
  ]);
  const posts = await getContentRepository().listPosts(allowedVisibilities);

  return (
    <div className="space-y-8">
      <header className="space-y-2 border-b border-border/80 pb-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="font-serif text-2xl font-semibold text-foreground">
            归档与搜索
          </h1>
          {isOwner && (
            <span className="text-xs text-accent">
              已包含私密文章与草稿
            </span>
          )}
        </div>
        <p className="text-sm text-muted">
          按年份翻看旧文，或通过关键词、分类与标签定位当时的思考。
        </p>
      </header>

      <ArchiveBrowser
        posts={posts}
        initialQuery={firstParam(sp.q)}
        initialCategory={firstParam(sp.category)}
        initialTag={firstParam(sp.tag)}
        autoFocusSearch={firstParam(sp.focus) === "search"}
        showVisibilityBadge={isOwner}
      />
    </div>
  );
}
