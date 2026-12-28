import type { Metadata } from "next";
import { ProfileView } from "@/components/ProfileView";
import { getViewerContext } from "@/lib/auth/server";
import { getContentRepository } from "@/lib/content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "个人主页",
};

export default async function AboutPage() {
  const { isOwner, allowedVisibilities } = await getViewerContext();
  const repo = getContentRepository();
  const [profile, posts] = await Promise.all([
    repo.getProfile(),
    repo.listPosts(allowedVisibilities),
  ]);

  const publicCount = posts.filter((p) => p.visibility === "public").length;
  const privateCount = posts.filter((p) => p.visibility === "private").length;
  const draftCount = posts.filter((p) => p.visibility === "draft").length;

  const visibleProfile = isOwner
    ? profile
    : {
        ...profile,
        sections: profile.sections.filter((s) => s.items.length > 0),
        photos: profile.photos ?? [],
      };

  return (
    <ProfileView
      initialProfile={visibleProfile}
      isOwner={isOwner}
      publicCount={publicCount}
      privateCount={privateCount}
      draftCount={draftCount}
    />
  );
}
