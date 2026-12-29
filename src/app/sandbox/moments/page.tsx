import type { Metadata } from "next";
import { VerticalMomentsView } from "@/components/vertical/VerticalMomentsView";
import { VerticalShell } from "@/components/vertical/VerticalShell";
import { getViewerContext } from "@/lib/auth/server";
import { getContentRepository, type MomentVisibility } from "@/lib/content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "手卷竖读 · 浮光原型",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function VerticalSandboxMomentsPage() {
  const { isAuthenticatedOwner, isVisitorPreview, isOwner } =
    await getViewerContext();
  const allowedMomentVisibilities: MomentVisibility[] = isOwner
    ? ["public", "private"]
    : ["public"];

  const repo = getContentRepository();
  const [profile, moments] = await Promise.all([
    repo.getProfile(),
    repo.listMoments(allowedMomentVisibilities),
  ]);

  return (
    <VerticalShell
      siteTitle={profile.siteTitle}
      authorName={profile.name}
      isAuthenticatedOwner={isAuthenticatedOwner}
      isVisitorPreview={isVisitorPreview}
      isOwner={isOwner}
    >
      <VerticalMomentsView initialMoments={moments} isOwner={isOwner} />
    </VerticalShell>
  );
}
