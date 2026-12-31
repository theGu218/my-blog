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

export interface GitHubYearCalendar {
  totalContributions: number;
  weeks: ContributionWeek[];
}

export interface GitHubContributionCalendar {
  available: boolean;
  username: string;
  totalContributions: number;
  weeks: ContributionWeek[];
  /** 可切换的年份列表（倒序，如 [2027, 2026]） */
  years?: number[];
  /** 按自然年索引的完整年度贡献数据 */
  byYear?: Record<string, GitHubYearCalendar>;
}

export interface BlogWritingYearCalendar {
  totalPosts: number;
  totalMoments: number;
  totalWords: number;
  activeDays: number;
  weeks: ContributionWeek[];
}

export interface BlogWritingCalendar {
  totalPosts: number;
  totalMoments: number;
  totalWords: number;
  activeDays: number;
  weeks: ContributionWeek[];
  /** 可切换的年份列表（倒序，如 [2027, 2026]） */
  years?: number[];
  /** 按自然年索引的年度写作统计与 53 周日历 */
  byYear?: Record<string, BlogWritingYearCalendar>;
}

export interface MemoryEchoItem {
  kindLabel: "那年今日" | "记忆回响" | "特别珍藏" | "旧文重温";
  displayTime: string;
  post: PostSummary;
}

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MIN_BLOG_YEAR = 2026;
const MAX_HEATMAP_YEARS = 6;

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
 * 获取北京时间（Asia/Shanghai）的 YYYY-MM-DD，避免元旦零点前后因 UTC 时差滞后一年。
 */
export function getBeijingIsoDate(date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // 极端环境下回退 UTC
  }
  return formatUtcDate(date);
}

/**
 * 归一化需要展示的年份列表（按年份倒序，至少包含当前年与 2026，最多保留最近 6 年防单次查询过重）。
 */
export function resolveHeatmapYears(options?: {
  referenceIsoDate?: string;
  extraDates?: readonly string[];
  minStartYear?: number;
}): number[] {
  const refIso =
    options?.referenceIsoDate && ISO_DAY_RE.test(options.referenceIsoDate)
      ? options.referenceIsoDate
      : getBeijingIsoDate();
  const currentYear = Number(refIso.slice(0, 4));
  const safeCurrent =
    Number.isInteger(currentYear) && currentYear >= 2020 && currentYear <= 2100
      ? currentYear
      : 2027;

  let earliest = Math.min(options?.minStartYear ?? MIN_BLOG_YEAR, safeCurrent);
  for (const raw of options?.extraDates ?? []) {
    const m = raw.trim().match(/^(\d{4})-/);
    if (!m) continue;
    const y = Number(m[1]);
    if (Number.isInteger(y) && y >= 2008 && y <= safeCurrent) {
      if (y < earliest) earliest = y;
    }
  }

  const floorYear = Math.max(earliest, safeCurrent - MAX_HEATMAP_YEARS + 1);
  const years: number[] = [];
  for (let y = safeCurrent; y >= floorYear; y -= 1) {
    years.push(y);
  }
  return years;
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
  const refIso =
    referenceIsoDate && ISO_DAY_RE.test(referenceIsoDate)
      ? referenceIsoDate
      : getBeijingIsoDate();
  const base = new Date(`${refIso}T00:00:00Z`);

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

/**
 * 生成指定自然年（YYYY-01-01 至 YYYY-12-31，含闰年 366 天）的完整周列骨架（周日 → 周六，通常 53 列）。
 * 每列仅包含该自然年内的日期，与 GitHub GraphQL contributionCalendar 结构完全一致。
 */
export function buildCalendarYearSkeleton(year: number): string[][] {
  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year, 11, 31));
  const weeks: string[][] = [];

  let currentWeek: string[] = [];
  const cursor = new Date(start);
  while (cursor.getTime() <= end.getTime()) {
    if (cursor.getUTCDay() === 0 && currentWeek.length > 0) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
    currentWeek.push(formatUtcDate(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  if (currentWeek.length > 0) {
    weeks.push(currentWeek);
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

function materializeWritingWeeks(
  skeleton: string[][],
  dailyMap: Map<string, { count: number; words: number }>,
): { weeks: ContributionWeek[]; activeDays: number } {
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
  return { weeks, activeDays };
}

/**
 * 基于当前可见文章（与可选短动态）聚合博客 52 周及各自然年写作足迹日历。
 * 注意：调用方必须只传入当前访客/主人视角允许查看的内容，严禁混入未授权私密数据。
 */
export function buildBlogWritingCalendar(
  posts: readonly Post[],
  extraMoments: readonly ExtraWritingRecord[] = [],
  referenceIsoDate?: string,
  requestedYears?: readonly number[],
): BlogWritingCalendar {
  const dailyMap = new Map<string, { count: number; words: number }>();
  const postDates: string[] = [];
  const perYearStats = new Map<
    string,
    { totalPosts: number; totalMoments: number; totalWords: number }
  >();
  let totalWords = 0;

  const bumpYear = (
    yearKey: string,
    delta: { posts?: number; moments?: number; words: number },
  ) => {
    const prev = perYearStats.get(yearKey) ?? {
      totalPosts: 0,
      totalMoments: 0,
      totalWords: 0,
    };
    perYearStats.set(yearKey, {
      totalPosts: prev.totalPosts + (delta.posts ?? 0),
      totalMoments: prev.totalMoments + (delta.moments ?? 0),
      totalWords: prev.totalWords + delta.words,
    });
  };

  for (const post of posts) {
    const words = countPlainWords(`${post.title} ${post.content}`);
    totalWords += words;
    const candidateDate = [post.date, post.toldDate, post.eventDate].find(
      (d) => d && ISO_DAY_RE.test(d.trim()),
    );
    if (!candidateDate) continue;
    const key = candidateDate.trim();
    postDates.push(key);
    bumpYear(key.slice(0, 4), { posts: 1, words });
    const prev = dailyMap.get(key) ?? { count: 0, words: 0 };
    dailyMap.set(key, { count: prev.count + 1, words: prev.words + words });
  }

  for (const m of extraMoments) {
    totalWords += m.words;
    const key = m.date.slice(0, 10);
    if (!ISO_DAY_RE.test(key)) continue;
    postDates.push(key);
    bumpYear(key.slice(0, 4), { moments: 1, words: m.words });
    const prev = dailyMap.get(key) ?? { count: 0, words: 0 };
    dailyMap.set(key, {
      count: prev.count + 1,
      words: prev.words + m.words,
    });
  }

  const skeleton = build52WeekSkeleton(referenceIsoDate);
  const { weeks, activeDays } = materializeWritingWeeks(skeleton, dailyMap);

  const years =
    requestedYears && requestedYears.length > 0
      ? [...new Set(requestedYears)]
          .filter((y) => Number.isInteger(y) && y >= 2008 && y <= 2100)
          .sort((a, b) => b - a)
      : resolveHeatmapYears({
          referenceIsoDate,
          extraDates: postDates,
        });

  const byYear: Record<string, BlogWritingYearCalendar> = {};
  for (const yr of years) {
    const yrKey = String(yr);
    const yrSkeleton = buildCalendarYearSkeleton(yr);
    const materialized = materializeWritingWeeks(yrSkeleton, dailyMap);
    const stats = perYearStats.get(yrKey) ?? {
      totalPosts: 0,
      totalMoments: 0,
      totalWords: 0,
    };
    byYear[yrKey] = {
      totalPosts: stats.totalPosts,
      totalMoments: stats.totalMoments,
      totalWords: stats.totalWords,
      activeDays: materialized.activeDays,
      weeks: materialized.weeks,
    };
  }

  return {
    totalPosts: posts.length,
    totalMoments: extraMoments.length,
    totalWords,
    activeDays,
    weeks,
    years,
    byYear,
  };
}

interface RawGraphQLCalendarNode {
  totalContributions?: number;
  weeks?: {
    contributionDays?: {
      date?: string;
      contributionCount?: number;
      contributionLevel?: string;
    }[];
  }[];
}

interface RawGraphQLCollectionNode {
  contributionYears?: number[];
  contributionCalendar?: RawGraphQLCalendarNode;
}

interface GitHubGraphQLResponse {
  data?: {
    user?: Record<string, RawGraphQLCollectionNode | undefined>;
  };
}

function parseRawCalendarNode(
  cal: RawGraphQLCalendarNode | undefined,
  sliceTo52: boolean,
): GitHubYearCalendar | null {
  if (!cal || !Array.isArray(cal.weeks) || cal.weeks.length === 0) {
    return null;
  }
  const sourceWeeks = sliceTo52 ? cal.weeks.slice(-52) : cal.weeks;
  const weeks: ContributionWeek[] = sourceWeeks.map((w) => ({
    days: (w.contributionDays ?? [])
      .filter(
        (
          d,
        ): d is {
          date: string;
          contributionCount?: number;
          contributionLevel?: string;
        } => Boolean(d?.date && ISO_DAY_RE.test(d.date)),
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
          count === 0
            ? 0
            : count >= 10
              ? 4
              : count >= 6
                ? 3
                : count >= 3
                  ? 2
                  : 1;
        return {
          date: d.date,
          count,
          level: mapped !== undefined ? mapped : fallbackLevel,
        };
      }),
  }));

  return {
    totalContributions:
      typeof cal.totalContributions === "number" ? cal.totalContributions : 0,
    weeks,
  };
}

/**
 * 解析 GitHub GraphQL 贡献响应（同时兼容单年度旧响应与 recent + yYYYY 多年度别名响应）。
 */
export function parseGitHubGraphQLCalendar(
  username: string,
  payload: unknown,
  requestedYears?: readonly number[],
): GitHubContributionCalendar | null {
  if (!payload || typeof payload !== "object") return null;
  const user = (payload as GitHubGraphQLResponse).data?.user;
  if (!user || typeof user !== "object") return null;

  const recentCollection = user.recent ?? user.contributionsCollection;
  const recentParsed = parseRawCalendarNode(
    recentCollection?.contributionCalendar,
    true,
  );
  if (!recentParsed) return null;

  const byYear: Record<string, GitHubYearCalendar> = {};
  const discoveredYears = new Set<number>();

  for (const [alias, node] of Object.entries(user)) {
    const m = alias.match(/^y(\d{4})$/);
    if (!m || !node) continue;
    const yr = Number(m[1]);
    const parsedYear = parseRawCalendarNode(node.contributionCalendar, false);
    if (parsedYear) {
      byYear[String(yr)] = parsedYear;
      discoveredYears.add(yr);
    }
  }

  for (const yr of requestedYears ?? []) {
    if (!Number.isInteger(yr) || yr < 2008 || yr > 2100) continue;
    discoveredYears.add(yr);
    if (!byYear[String(yr)]) {
      byYear[String(yr)] = {
        totalContributions: 0,
        weeks: buildCalendarYearSkeleton(yr).map((dates) => ({
          days: dates.map((date) => ({ date, count: 0, level: 0 })),
        })),
      };
    }
  }

  const years = [...discoveredYears].sort((a, b) => b - a);

  return {
    available: true,
    username,
    totalContributions: recentParsed.totalContributions,
    weeks: recentParsed.weeks,
    ...(years.length > 0 ? { years, byYear } : {}),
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
 * 服务端安全获取 GitHub 近一年及各自然年贡献绿格子（单次 GraphQL 查询完成，复用 1 小时缓存）：
 * - 复用 GITHUB_TOKEN 请求官方 GraphQL 接口（4 秒超时保护，绝不卡死页面）；
 * - 按北京时间自然年范围（+08:00）拉取各年 53 周完整日历；
 * - 未配置 Token 或网络异常时优雅返回 available: false，不编造假提交数字。
 */
export async function fetchGitHubContributionCalendar(options?: {
  username?: string;
  token?: string;
  fetchImpl?: typeof fetch;
  referenceIsoDate?: string;
  years?: readonly number[];
}): Promise<GitHubContributionCalendar> {
  const username = (options?.username || resolveGitHubUsername()).trim();
  const token = (options?.token ?? process.env.GITHUB_TOKEN ?? "").trim();
  const fetchFn = options?.fetchImpl ?? fetch;

  const years =
    options?.years && options.years.length > 0
      ? [...new Set(options.years)]
          .filter((y) => Number.isInteger(y) && y >= 2008 && y <= 2100)
          .sort((a, b) => b - a)
          .slice(0, MAX_HEATMAP_YEARS)
      : resolveHeatmapYears({ referenceIsoDate: options?.referenceIsoDate });

  const emptyFallback = (): GitHubContributionCalendar => {
    const byYear: Record<string, GitHubYearCalendar> = {};
    for (const yr of years) {
      byYear[String(yr)] = {
        totalContributions: 0,
        weeks: buildCalendarYearSkeleton(yr).map((dates) => ({
          days: dates.map((date) => ({ date, count: 0, level: 0 })),
        })),
      };
    }
    return {
      available: false,
      username,
      totalContributions: 0,
      weeks: build52WeekSkeleton(options?.referenceIsoDate).map((dates) => ({
        days: dates.map((date) => ({ date, count: 0, level: 0 })),
      })),
      years,
      byYear,
    };
  };

  if (!username || !token) {
    return emptyFallback();
  }

  const calendarFields = `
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
  `;

  const yearAliases = years
    .map(
      (yr) => `
      y${yr}: contributionsCollection(from: "${yr}-01-01T00:00:00+08:00", to: "${yr}-12-31T23:59:59+08:00") {
        ${calendarFields}
      }`,
    )
    .join("\n");

  const query = `
    query($login: String!) {
      user(login: $login) {
        recent: contributionsCollection {
          contributionYears
          ${calendarFields}
        }
        ${yearAliases}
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
      return parseGitHubGraphQLCalendar(username, json, years) ?? emptyFallback();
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
      : getBeijingIsoDate();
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
