import { redirect } from "next/navigation";
import { PageTransition } from "@/components/vertical/PageTransition";
import {
  VerticalHomeView,
  type VerticalHomeRecentPost,
} from "@/components/vertical/VerticalHomeView";
import { getViewerContext } from "@/lib/auth/server";
import {
  getPostTimelineInfo,
  type MomentVisibility,
} from "@/lib/content";
import {
  readMoments,
  readPostsWithContent,
  readProfile,
} from "@/lib/content/cached-read";
import {
  buildBlogWritingCalendar,
  countPlainWords,
  fetchGitHubContributionCalendar,
  getBeijingIsoDate,
  resolveGitHubUsername,
  resolveHeatmapYears,
} from "@/lib/github-contributions";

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

export default async function HomePage({ searchParams }: HomePageProps) {
  const sp = await searchParams;
  const q = firstParam(sp.q);
  const category = firstParam(sp.category);
  const tag = firstParam(sp.tag);
  const year = firstParam(sp.year);

  // 兼容旧版首页筛选书签与外链，自动平滑跳转至 /study 书房
  if (q || category || tag || year) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (category) params.set("category", category);
    if (tag) params.set("tag", tag);
    if (year) params.set("year", year);
    redirect(`/study?${params.toString()}`);
  }

  const { isOwner, allowedVisibilities } = await getViewerContext();
  const allowedMomentVisibilities: MomentVisibility[] = isOwner
    ? ["public", "private"]
    : ["public"];

  const [profile, fullPosts, moments] = await Promise.all([
    readProfile(),
    readPostsWithContent(allowedVisibilities),
    readMoments(allowedMomentVisibilities),
  ]);

  const momentWritingRecords = moments.map((m) => ({
    date: m.createdAt.slice(0, 10),
    words: countPlainWords(m.content),
  }));
  const todayBeijing = getBeijingIsoDate();
  const heatmapYears = resolveHeatmapYears({
    referenceIsoDate: todayBeijing,
    extraDates: [
      ...fullPosts.map((p) => p.date),
      ...momentWritingRecords.map((m) => m.date),
    ],
  });

  const ghUsername = resolveGitHubUsername(profile.links);
  const githubCalendar = await fetchGitHubContributionCalendar({
    username: ghUsername,
    referenceIsoDate: todayBeijing,
    years: heatmapYears,
  });

  const writingCalendar = buildBlogWritingCalendar(
    fullPosts,
    momentWritingRecords,
    todayBeijing,
    heatmapYears,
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
    <PageTransition>
      <VerticalHomeView
        initialProfile={visibleProfile}
        isOwner={isOwner}
        githubCalendar={githubCalendar}
        writingCalendar={writingCalendar}
        recentPosts={recentPosts}
      />
    </PageTransition>
  );
}
