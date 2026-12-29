import type { Metadata } from "next";
import {
  VerticalHomeView,
  type VerticalHomeRecentPost,
} from "@/components/vertical/VerticalHomeView";
import { VerticalShell } from "@/components/vertical/VerticalShell";
import { getViewerContext } from "@/lib/auth/server";
import {
  getContentRepository,
  getPostTimelineInfo,
  type MomentVisibility,
} from "@/lib/content";
import {
  buildBlogWritingCalendar,
  countPlainWords,
  fetchGitHubContributionCalendar,
  resolveGitHubUsername,
} from "@/lib/github-contributions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "手卷竖读 · 首页原型",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function VerticalSandboxHomePage() {
  const {
    isAuthenticatedOwner,
    isVisitorPreview,
    isOwner,
    allowedVisibilities,
  } = await getViewerContext();
  const allowedMomentVisibilities: MomentVisibility[] = isOwner
    ? ["public", "private"]
    : ["public"];

  const repo = getContentRepository();
  const [profile, fullPosts, moments] = await Promise.all([
    repo.getProfile(),
    repo.listPostsWithContent(allowedVisibilities),
    repo.listMoments(allowedMomentVisibilities),
  ]);

  const ghUsername = resolveGitHubUsername(profile.links);
  const githubCalendar = await fetchGitHubContributionCalendar({
    username: ghUsername,
  });

  const momentWritingRecords = moments.map((m) => ({
    date: m.createdAt.slice(0, 10),
    words: countPlainWords(m.content),
  }));
  const writingCalendar = buildBlogWritingCalendar(
    fullPosts,
    momentWritingRecords,
  );

  const recentPosts: VerticalHomeRecentPost[] = fullPosts
    .slice(0, 3)
    .map(({ content: _c, ...summary }) => {
      void _c;
      return {
        ...summary,
        timeline: getPostTimelineInfo(summary),
      };
    });

  const visibleProfile = isOwner
    ? profile
    : {
        ...profile,
        sections: profile.sections.filter((s) => s.items.length > 0),
        photos: profile.photos ?? [],
      };

  return (
    <VerticalShell
      siteTitle={profile.siteTitle}
      authorName={profile.name}
      isAuthenticatedOwner={isAuthenticatedOwner}
      isVisitorPreview={isVisitorPreview}
      isOwner={isOwner}
    >
      <VerticalHomeView
        initialProfile={visibleProfile}
        isOwner={isOwner}
        githubCalendar={githubCalendar}
        writingCalendar={writingCalendar}
        recentPosts={recentPosts}
      />
    </VerticalShell>
  );
}
