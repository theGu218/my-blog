import type { Metadata } from "next";
import { PageTransition } from "@/components/vertical/PageTransition";
import { VerticalMomentsView } from "@/components/vertical/VerticalMomentsView";
import { getViewerContext } from "@/lib/auth/server";
import type { MomentVisibility } from "@/lib/content";
import { readMoments } from "@/lib/content/cached-read";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "浮光",
  description: "随手记下一闪而过的思考、实验小记与日常片段。",
};

export default async function MomentsPage() {
  const { isOwner } = await getViewerContext();
  const allowedMomentVisibilities: MomentVisibility[] = isOwner
    ? ["public", "private"]
    : ["public"];

  const moments = await readMoments(allowedMomentVisibilities);

  return (
    <PageTransition>
      <VerticalMomentsView initialMoments={moments} isOwner={isOwner} />
    </PageTransition>
  );
}
