import {
  getPostTimelineInfo,
  matchOnThisDay,
  type Post,
  type PostSummary,
} from "./content/index.ts";

export type ContributionLevel = 0 | 1 | 2 | 3 | 4;

export interface ContributionDay {
  /** YYYY-MM-DD */
  date: string;
  count: number;
  level: ContributionLevel;
  /** 可选附加统计（如当日写作字数） */
  words?: number;
}

export interface ContributionWeek {
  days: ContributionDay[];
}

export interface GitHubContributionCalendar {
  available: boolean;
  username: string;
  totalContributions: number;
  weeks: ContributionWeek[];
}

export interface BlogWritingCalendar {
  totalPosts: number;
  totalMoments: number;
  totalWords: number;
  activeDays: number;
  weeks: ContributionWeek[];
}

export interface MemoryEchoItem {
  kindLabel: "那年今日" | "记忆回响" | "特别珍藏" | "旧文重温";
  displayTime: string;
  post: PostSummary;
}

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const LEVEL_MAP: Record<string, ContributionLevel> = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

function formatUtcDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * 统计纯文本字数（中文字符数 + 英文/数字词数）。
 */
export function countPlainWords(text: string): number {
  if (!text) return 0;
  const cleaned = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#*_`>~$-]/g, " ");
  const cjk = (cleaned.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const latin = (
    cleaned.replace(/[\u4e00-\u9fff]/g, " ").match(/[a-zA-Z0-9]+/g) ?? []
  ).length;
  return cjk + latin;
}

/**
 * 生成以 referenceDate 所在周收尾的标准 52 周（周日 → 周六）空白日历骨架。
 */
export function build52WeekSkeleton(referenceIsoDate?: string): string[][] {
  const base =
    referenceIsoDate && ISO_DAY_RE.test(referenceIsoDate)
      ? new Date(`${referenceIsoDate}T00:00:00Z`)
      : new Date();

  const endUtc = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate()),
  );
  // 对齐到本周周六，保证 52 列每列严格 7 天（周日..周六），最后一周不超过今天
  const dayOfWeek = endUtc.getUTCDay(); // 0=Sun..6=Sat
  const startOfLastWeek = new Date(endUtc);
  startOfLastWeek.setUTCDate(endUtc.getUTCDate() - dayOfWeek);

  const startUtc = new Date(startOfLastWeek);
  startUtc.setUTCDate(startOfLastWeek.getUTCDate() - 51 * 7);

  const weeks: string[][] = [];
  const cursor = new Date(startUtc);
  for (let w = 0; w < 52; w++) {
    const week: string[] = [];
    for (let d = 0; d < 7; d++) {
      if (cursor.getTime() <= endUtc.getTime()) {
        week.push(formatUtcDate(cursor));
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}

function scoreWritingLevel(count: number, words: number): ContributionLevel {
  if (count <= 0 && words <= 0) return 0;
  if (words >= 1800 || count >= 3) return 4;
  if (words >= 900 || count >= 2) return 3;
  if (words >= 300) return 2;
  return 1;
}

export interface ExtraWritingRecord {
  /** YYYY-MM-DD */
  date: string;
  words: number;
}

/**
 * 基于当前可见文章（与可选短动态）聚合博客 52 周写作足迹日历。
 * 注意：调用方必须只传入当前访客/主人视角允许查看的内容，严禁混入未授权私密数据。
 */
export function buildBlogWritingCalendar(
  posts: readonly Post[],
  extraMoments: readonly ExtraWritingRecord[] = [],
  referenceIsoDate?: string,
): BlogWritingCalendar {
  const dailyMap = new Map<string, { count: number; words: number }>();
  let totalWords = 0;

  for (const post of posts) {
    const words = countPlainWords(`${post.title} ${post.content}`);
    totalWords += words;
    const candidateDate = [post.date, post.toldDate, post.eventDate].find(
      (d) => d && ISO_DAY_RE.test(d.trim()),
    );
    if (!candidateDate) continue;
    const key = candidateDate.trim();
    const prev = dailyMap.get(key) ?? { count: 0, words: 0 };
    dailyMap.set(key, { count: prev.count + 1, words: prev.words + words });
  }

  for (const m of extraMoments) {
    totalWords += m.words;
    const key = m.date.slice(0, 10);
    if (!ISO_DAY_RE.test(key)) continue;
    const prev = dailyMap.get(key) ?? { count: 0, words: 0 };
    dailyMap.set(key, {
      count: prev.count + 1,
      words: prev.words + m.words,
    });
  }

  const skeleton = build52WeekSkeleton(referenceIsoDate);
  let activeDays = 0;

  const weeks: ContributionWeek[] = skeleton.map((weekDates) => ({
    days: weekDates.map((date) => {
      const hit = dailyMap.get(date);
      const count = hit?.count ?? 0;
      const words = hit?.words ?? 0;
      if (count > 0) activeDays++;
      return {
        date,
        count,
        words,
        level: scoreWritingLevel(count, words),
      };
    }),
  }));

  return {
    totalPosts: posts.length,
    totalMoments: extraMoments.length,
    totalWords,
    activeDays,
    weeks,
  };
}

interface GitHubGraphQLResponse {
  data?: {
    user?: {
      contributionsCollection?: {
        contributionCalendar?: {
          totalContributions?: number;
          weeks?: {
            contributionDays?: {
              date?: string;
              contributionCount?: number;
              contributionLevel?: string;
            }[];
          }[];
        };
      };
    };
  };
}

export function parseGitHubGraphQLCalendar(
  username: string,
  payload: unknown,
): GitHubContributionCalendar | null {
  if (!payload || typeof payload !== "object") return null;
  const cal = (payload as GitHubGraphQLResponse).data?.user
    ?.contributionsCollection?.contributionCalendar;
  if (!cal || !Array.isArray(cal.weeks) || cal.weeks.length === 0) {
    return null;
  }

  const recentWeeks = cal.weeks.slice(-52);
  const weeks: ContributionWeek[] = recentWeeks.map((w) => ({
    days: (w.contributionDays ?? [])
      .filter((d): d is { date: string; contributionCount?: number; contributionLevel?: string } =>
        Boolean(d?.date && ISO_DAY_RE.test(d.date)),
      )
      .map((d) => {
        const count =
          typeof d.contributionCount === "number" && d.contributionCount >= 0
            ? d.contributionCount
            : 0;
        const mapped = d.contributionLevel
          ? LEVEL_MAP[d.contributionLevel]
          : undefined;
        const fallbackLevel: ContributionLevel =
          count === 0 ? 0 : count >= 10 ? 4 : count >= 6 ? 3 : count >= 3 ? 2 : 1;
        return {
          date: d.date,
          count,
          level: mapped !== undefined ? mapped : fallbackLevel,
        };
      }),
  }));

  return {
    available: true,
    username,
    totalContributions:
      typeof cal.totalContributions === "number" ? cal.totalContributions : 0,
    weeks,
  };
}

/**
 * 从个人主页外链或环境变量提取站长 GitHub 用户名。
 */
export function resolveGitHubUsername(
  profileLinks?: readonly { label: string; url?: string; handle?: string }[],
): string {
  const envOwner = (
    process.env.GITHUB_OWNER ||
    process.env.ADMIN_GITHUB_LOGIN ||
    ""
  ).trim();
  if (envOwner) return envOwner;

  for (const link of profileLinks ?? []) {
    if (link.url) {
      const m = link.url.match(/^https?:\/\/github\.com\/([a-zA-Z0-9-]+)\/?$/i);
      if (m?.[1]) return m[1];
    }
    if (/github/i.test(link.label) && link.handle) {
      const cleaned = link.handle.replace(/^@/, "").trim();
      if (/^[a-zA-Z0-9-]+$/.test(cleaned)) return cleaned;
    }
  }

  return "theGu218";
}

/**
 * 服务端安全获取 GitHub 年度贡献绿格子：
 * - 复用 GITHUB_TOKEN 请求官方 GraphQL 接口（4 秒超时保护，绝不卡死页面）；
 * - 未配置 Token 或网络异常时优雅返回 available: false，不编造假提交数字。
 */
export async function fetchGitHubContributionCalendar(options?: {
  username?: string;
  token?: string;
  fetchImpl?: typeof fetch;
  referenceIsoDate?: string;
}): Promise<GitHubContributionCalendar> {
  const username = (options?.username || resolveGitHubUsername()).trim();
  const token = (options?.token ?? process.env.GITHUB_TOKEN ?? "").trim();
  const fetchFn = options?.fetchImpl ?? fetch;

  const emptyFallback = (): GitHubContributionCalendar => ({
    available: false,
    username,
    totalContributions: 0,
    weeks: build52WeekSkeleton(options?.referenceIsoDate).map((dates) => ({
      days: dates.map((date) => ({ date, count: 0, level: 0 })),
    })),
  });

  if (!username || !token) {
    return emptyFallback();
  }

  const query = `
    query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
                contributionLevel
              }
            }
          }
        }
      }
    }
  `;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetchFn("https://api.github.com/graphql", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          "User-Agent": "qiushui-blog",
        },
        body: JSON.stringify({ query, variables: { login: username } }),
        signal: controller.signal,
        next: { revalidate: 3600 },
      } as RequestInit);

      if (!res.ok) return emptyFallback();
      const json = (await res.json()) as unknown;
      return parseGitHubGraphQLCalendar(username, json) ?? emptyFallback();
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return emptyFallback();
  }
}

/**
 * 为首页「往昔回响」卡片挑选一篇值得重温的可见文章：
 * 1. 优先命中确切「那年今日」；
 * 2. 其次命中带有模糊记忆时间（eventFuzzyDate）或特别珍藏（starred）的札记；
 * 3. 再次回退到较早的一篇旧札记。
 */
export function pickMemoryEcho(
  posts: readonly PostSummary[],
  todayIsoDate?: string,
): MemoryEchoItem | null {
  if (posts.length === 0) return null;

  const iso =
    todayIsoDate && ISO_DAY_RE.test(todayIsoDate)
      ? todayIsoDate
      : formatUtcDate(new Date());
  const currentYear = iso.slice(0, 4);
  const monthDay = iso.slice(5, 10);

  const onThisDayHits = matchOnThisDay(posts, monthDay, currentYear);
  if (onThisDayHits.length > 0) {
    const chosen = onThisDayHits[0];
    return {
      kindLabel: "那年今日",
      displayTime: getPostTimelineInfo(chosen).displayDate,
      post: chosen,
    };
  }

  const fuzzyHit = posts.find((p) => Boolean(p.eventFuzzyDate?.trim()));
  if (fuzzyHit) {
    return {
      kindLabel: "记忆回响",
      displayTime: getPostTimelineInfo(fuzzyHit).displayDate,
      post: fuzzyHit,
    };
  }

  const starredHit = posts.find((p) => Boolean(p.starred));
  if (starredHit) {
    return {
      kindLabel: "特别珍藏",
      displayTime: getPostTimelineInfo(starredHit).displayDate,
      post: starredHit,
    };
  }

  const olderPost = posts.length >= 2 ? posts[posts.length - 1] : posts[0];
  return {
    kindLabel: "旧文重温",
    displayTime: getPostTimelineInfo(olderPost).displayDate,
    post: olderPost,
  };
}
