import type { Metadata } from "next";
import { VerticalMomentsView } from "@/components/vertical/VerticalMomentsView";
import { VerticalShell } from "@/components/vertical/VerticalShell";
import { getViewerContext } from "@/lib/auth/server";
import type { MomentVisibility } from "@/lib/content";
import { readMoments, readProfile } from "@/lib/content/cached-read";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "浮光",
  description: "随手记下一闪而过的思考、实验小记与日常片段。",
};

export default async function MomentsPage() {
  const { isAuthenticatedOwner, isVisitorPreview, isOwner } =
    await getViewerContext();
  const allowedMomentVisibilities: MomentVisibility[] = isOwner
    ? ["public", "private"]
    : ["public"];

  const [profile, moments] = await Promise.all([
    readProfile(),
    readMoments(allowedMomentVisibilities),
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
