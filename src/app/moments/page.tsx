import type { Metadata } from "next";
import { MomentsView } from "@/components/MomentsView";
import { getViewerContext } from "@/lib/auth/server";
import { getContentRepository, type MomentVisibility } from "@/lib/content";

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

  const moments = await getContentRepository().listMoments(
    allowedMomentVisibilities,
  );

  return <MomentsView initialMoments={moments} isOwner={isOwner} />;
}
