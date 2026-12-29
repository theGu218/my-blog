import type { Metadata } from "next";
import { VerticalProjectsView } from "@/components/vertical/VerticalProjectsView";
import { VerticalShell } from "@/components/vertical/VerticalShell";
import { getViewerContext } from "@/lib/auth/server";
import { getContentRepository } from "@/lib/content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "手卷竖读 · 项目原型",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function VerticalSandboxProjectsPage() {
  const { isAuthenticatedOwner, isVisitorPreview, isOwner, allowedVisibilities } =
    await getViewerContext();
  const repo = getContentRepository();
  const [profile, posts] = await Promise.all([
    repo.getProfile(),
    repo.listPosts(allowedVisibilities),
  ]);

  return (
    <VerticalShell
      siteTitle={profile.siteTitle}
      authorName={profile.name}
      isAuthenticatedOwner={isAuthenticatedOwner}
      isVisitorPreview={isVisitorPreview}
      isOwner={isOwner}
    >
      <VerticalProjectsView
        initialProfile={profile}
        isOwner={isOwner}
        availablePosts={posts.map((p) => ({ slug: p.slug, title: p.title }))}
      />
    </VerticalShell>
  );
}
