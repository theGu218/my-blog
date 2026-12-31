import type { Metadata } from "next";
import { PageTransition } from "@/components/vertical/PageTransition";
import { VerticalProjectsView } from "@/components/vertical/VerticalProjectsView";
import { getViewerContext } from "@/lib/auth/server";
import { readPosts, readProfile } from "@/lib/content/cached-read";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "个人项目",
};

export default async function ProjectsPage() {
  const { isOwner, allowedVisibilities } = await getViewerContext();
  const [profile, posts] = await Promise.all([
    readProfile(),
    readPosts(allowedVisibilities),
  ]);

  return (
    <PageTransition>
      <VerticalProjectsView
        initialProfile={profile}
        isOwner={isOwner}
        availablePosts={posts.map((p) => ({ slug: p.slug, title: p.title }))}
      />
    </PageTransition>
  );
}
