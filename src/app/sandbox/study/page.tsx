import type { Metadata } from "next";
import { toPlainSearchText } from "@/app/study/page";
import { VerticalShell } from "@/components/vertical/VerticalShell";
import {
  VerticalStudyView,
  type VerticalStudyPostItem,
} from "@/components/vertical/VerticalStudyView";
import { getViewerContext } from "@/lib/auth/server";
import { getContentRepository, getPostTimelineInfo } from "@/lib/content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "手卷竖读 · 书房原型",
  robots: {
    index: false,
    follow: false,
  },
};

interface SandboxStudyPageProps {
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

export default async function VerticalSandboxStudyPage({
  searchParams,
}: SandboxStudyPageProps) {
  const [
    { isAuthenticatedOwner, isVisitorPreview, isOwner, allowedVisibilities },
    sp,
  ] = await Promise.all([getViewerContext(), searchParams]);

  const repo = getContentRepository();
  const [profile, fullPosts] = await Promise.all([
    repo.getProfile(),
    repo.listPostsWithContent(allowedVisibilities),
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
