import type { Metadata } from "next";
import { VerticalShell } from "@/components/vertical/VerticalShell";
import {
  VerticalStudyView,
  type VerticalStudyPostItem,
} from "@/components/vertical/VerticalStudyView";
import { getViewerContext } from "@/lib/auth/server";
import { getPostTimelineInfo } from "@/lib/content";
import { readPostsWithContent, readProfile } from "@/lib/content/cached-read";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "书房",
  description: "按时间轴、分类、标签与全文关键词检索札记。",
};

interface StudyPageProps {
  searchParams: Promise<{
    q?: string | string[];
    category?: string | string[];
    tag?: string | string[];
    year?: string | string[];
    view?: string | string[];
  }>;
}

function firstParam(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0] ?? "";
  return val ?? "";
}

export function toPlainSearchText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`>~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export default async function StudyPage({ searchParams }: StudyPageProps) {
  const [
    { isAuthenticatedOwner, isVisitorPreview, isOwner, allowedVisibilities },
    sp,
  ] = await Promise.all([getViewerContext(), searchParams]);

  const [profile, fullPosts] = await Promise.all([
    readProfile(),
    readPostsWithContent(allowedVisibilities),
  ]);

  const studyPosts: VerticalStudyPostItem[] = fullPosts.map(
    ({ content, ...summary }) => ({
      ...summary,
      timeline: getPostTimelineInfo(summary),
      plainBody: toPlainSearchText(content),
    }),
  );

  return (
    <VerticalShell
      siteTitle={profile.siteTitle}
      authorName={profile.name}
      isAuthenticatedOwner={isAuthenticatedOwner}
      isVisitorPreview={isVisitorPreview}
      isOwner={isOwner}
    >
      <VerticalStudyView
        posts={studyPosts}
        isOwner={isOwner}
        initialQuery={firstParam(sp.q)}
        initialCategory={firstParam(sp.category)}
        initialTag={firstParam(sp.tag)}
        initialYear={firstParam(sp.year)}
        initialView={firstParam(sp.view)}
      />
    </VerticalShell>
  );
}
