import {
  StudyWorkspace,
  type StudyPostItem,
} from "@/components/StudyWorkspace";
import { getViewerContext } from "@/lib/auth/server";
import { getContentRepository, getPostTimelineInfo } from "@/lib/content";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams: Promise<{
    q?: string | string[];
    category?: string | string[];
    tag?: string | string[];
    year?: string | string[];
  }>;
}

function firstParam(val: string | string[] | undefined): string {
  if (Array.isArray(val)) return val[0] ?? "";
  return val ?? "";
}

function toPlainSearchText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_`>~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const [{ isAuthenticatedOwner, isVisitorPreview, isOwner, allowedVisibilities }, sp] =
    await Promise.all([getViewerContext(), searchParams]);

  const repo = getContentRepository();
  const fullPosts = await repo.listPostsWithContent(allowedVisibilities);

  const studyPosts: StudyPostItem[] = fullPosts.map(({ content, ...summary }) => ({
    ...summary,
    timeline: getPostTimelineInfo(summary),
    plainBody: toPlainSearchText(content),
  }));

  return (
    <StudyWorkspace
      posts={studyPosts}
      isAuthenticatedOwner={isAuthenticatedOwner}
      isVisitorPreview={isVisitorPreview}
      isOwner={isOwner}
      initialQuery={firstParam(sp.q)}
      initialCategory={firstParam(sp.category)}
      initialTag={firstParam(sp.tag)}
      initialYear={firstParam(sp.year)}
    />
  );
}
