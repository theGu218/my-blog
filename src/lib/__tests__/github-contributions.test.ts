import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Post } from "../content/index.ts";
import {
  buildBlogWritingCalendar,
  buildCalendarYearSkeleton,
  countPlainWords,
  fetchGitHubContributionCalendar,
  getBeijingIsoDate,
  parseGitHubGraphQLCalendar,
  pickMemoryEcho,
  resolveHeatmapYears,
} from "../github-contributions.ts";

describe("双模式贡献绿格子、多年度切换与往昔回响逻辑", () => {
  it("应正确统计中英文字数并生成 52 周写作足迹日历（严格仅统计传入的可见文章）", () => {
    const publicPosts: Post[] = [
      {
        slug: "2026-12-28-open-source",
        visibility: "public",
        title: "开源，是一种独属于技术世界的浪漫",
        date: "2026-12-28",
        category: "随笔",
        tags: ["GitHub"],
        summary: "关于开源的思考",
        readingMinutes: 3,
        content: "今天写了五个小时代码，测试 Python 与 Next.js 的结合。",
      },
    ];

    const words = countPlainWords("开源 Python Next");
    assert.equal(words, 4);

    const cal = buildBlogWritingCalendar(
      publicPosts,
      [{ date: "2026-12-29", words: 35 }],
      "2026-12-29",
    );
    assert.equal(cal.totalPosts, 1);
    assert.equal(cal.totalMoments, 1);
    assert.equal(cal.weeks.length, 52);
    assert.equal(cal.activeDays, 2);

    const flatDays = cal.weeks.flatMap((w) => w.days);
    const hitPostDay = flatDays.find((d) => d.date === "2026-12-28");
    assert.ok(hitPostDay);
    assert.equal(hitPostDay.count, 1);
    assert.ok(hitPostDay.level >= 1);
  });

  it("应准确构建 2026 / 2027 / 2028(闰年) 自然年骨架并隔离跨年写作统计", () => {
    const y2026 = buildCalendarYearSkeleton(2026).flat();
    const y2027 = buildCalendarYearSkeleton(2027).flat();
    const y2028 = buildCalendarYearSkeleton(2028).flat();

    assert.equal(y2026.length, 365);
    assert.equal(y2026[0], "2026-01-01");
    assert.equal(y2026[y2026.length - 1], "2026-12-31");

    assert.equal(y2027.length, 365);
    assert.equal(y2027[0], "2027-01-01");
    assert.equal(y2027[y2027.length - 1], "2027-12-31");

    assert.equal(y2028.length, 366);
    assert.ok(y2028.includes("2028-02-29"));

    // 北京时间元旦零点（UTC 仍为 2026-12-31 16:30）应已识别为 2027 年
    const beijingNewYear = getBeijingIsoDate(new Date("2026-12-31T16:30:00Z"));
    assert.equal(beijingNewYear, "2027-01-01");
    assert.deepEqual(resolveHeatmapYears({ referenceIsoDate: beijingNewYear }), [
      2027, 2026,
    ]);

    const posts: Post[] = [
      {
        slug: "p-2026",
        visibility: "public",
        title: "二零二六岁末总结",
        date: "2026-12-31",
        category: "随笔",
        tags: [],
        summary: "2026",
        readingMinutes: 2,
        content: "写满一整年的工程笔记。",
      },
      {
        slug: "p-2027",
        visibility: "public",
        title: "二零二七新年开篇",
        date: "2027-01-01",
        category: "随笔",
        tags: [],
        summary: "2027",
        readingMinutes: 2,
        content: "新年第一天继续保持好奇。",
      },
    ];

    const cal = buildBlogWritingCalendar(
      posts,
      [
        { date: "2026-12-30", words: 60 },
        { date: "2027-01-01", words: 80 },
      ],
      "2027-01-01",
      [2027, 2026],
    );

    assert.deepEqual(cal.years, [2027, 2026]);
    assert.equal(cal.byYear?.["2026"]?.totalPosts, 1);
    assert.equal(cal.byYear?.["2026"]?.totalMoments, 1);
    assert.equal(cal.byYear?.["2026"]?.activeDays, 2);
    assert.equal(cal.byYear?.["2026"]?.weeks.length, 53);

    assert.equal(cal.byYear?.["2027"]?.totalPosts, 1);
    assert.equal(cal.byYear?.["2027"]?.totalMoments, 1);
    assert.equal(cal.byYear?.["2027"]?.activeDays, 1);
    assert.equal(cal.byYear?.["2027"]?.weeks.length, 53);
  });

  it("应正确解析多年度 GitHub GraphQL 响应，并在无 Token 或网络失败时安全回退", async () => {
    const parsed = parseGitHubGraphQLCalendar(
      "theGu218",
      {
        data: {
          user: {
            recent: {
              contributionYears: [2027, 2026],
              contributionCalendar: {
                totalContributions: 757,
                weeks: [
                  {
                    contributionDays: [
                      {
                        date: "2026-12-28",
                        contributionCount: 5,
                        contributionLevel: "SECOND_QUARTILE",
                      },
                    ],
                  },
                ],
              },
            },
            y2026: {
              contributionCalendar: {
                totalContributions: 757,
                weeks: Array.from({ length: 53 }, (_, i) => ({
                  contributionDays: [
                    {
                      date: i === 0 ? "2026-01-01" : "2026-12-31",
                      contributionCount: i === 0 ? 2 : 1,
                      contributionLevel: "FIRST_QUARTILE",
                    },
                  ],
                })),
              },
            },
            y2027: {
              contributionCalendar: {
                totalContributions: 3,
                weeks: [
                  {
                    contributionDays: [
                      {
                        date: "2027-01-01",
                        contributionCount: 3,
                        contributionLevel: "SECOND_QUARTILE",
                      },
                    ],
                  },
                ],
              },
            },
          },
        },
      },
      [2027, 2026],
    );

    assert.ok(parsed);
    assert.equal(parsed.available, true);
    assert.equal(parsed.totalContributions, 757);
    assert.deepEqual(parsed.years, [2027, 2026]);
    // 完整保留 53 周，不截断 1 月 1 日
    assert.equal(parsed.byYear?.["2026"]?.weeks.length, 53);
    assert.equal(parsed.byYear?.["2026"]?.weeks[0]?.days[0]?.date, "2026-01-01");
    assert.equal(parsed.byYear?.["2027"]?.totalContributions, 3);

    const fallback = await fetchGitHubContributionCalendar({
      username: "theGu218",
      token: "",
      referenceIsoDate: "2027-01-01",
      years: [2027, 2026],
    });
    assert.equal(fallback.available, false);
    assert.equal(fallback.totalContributions, 0);
    assert.equal(fallback.weeks.length, 52);
    assert.deepEqual(fallback.years, [2027, 2026]);
    assert.equal(fallback.byYear?.["2026"]?.weeks.flatMap((w) => w.days).length, 365);
    assert.equal(fallback.byYear?.["2027"]?.weeks.flatMap((w) => w.days).length, 365);
  });

  it("高负载压测：1000 篇文章 + 2000 条浮光跨 5 年聚合应在 200ms 内完成且统计准确", () => {
    const years = [2027, 2026, 2025, 2024, 2023];
    const posts: Post[] = Array.from({ length: 1000 }, (_, i) => {
      const y = years[i % years.length]!;
      const m = String((i % 12) + 1).padStart(2, "0");
      const d = String((i % 28) + 1).padStart(2, "0");
      return {
        slug: `stress-${i}`,
        visibility: "public",
        title: `压测札记 ${i}`,
        date: `${y}-${m}-${d}`,
        category: "随笔",
        tags: [],
        summary: "压测摘要",
        readingMinutes: 1,
        content: "保持好奇持续探索测试性能与内存边界 Nextjs TypeScript",
      };
    });
    const moments = Array.from({ length: 2000 }, (_, i) => {
      const y = years[i % years.length]!;
      const m = String((i % 12) + 1).padStart(2, "0");
      const d = String((i % 28) + 1).padStart(2, "0");
      return { date: `${y}-${m}-${d}`, words: 42 };
    });

    const t0 = performance.now();
    const cal = buildBlogWritingCalendar(posts, moments, "2027-01-01", years);
    const elapsedMs = performance.now() - t0;

    assert.equal(cal.totalPosts, 1000);
    assert.equal(cal.totalMoments, 2000);
    assert.equal(cal.byYear?.["2026"]?.totalPosts, 200);
    assert.equal(cal.byYear?.["2026"]?.totalMoments, 400);
    assert.equal(cal.byYear?.["2027"]?.totalPosts, 200);
    assert.equal(cal.byYear?.["2027"]?.totalMoments, 400);
    assert.ok(
      elapsedMs < 200,
      `预期 3000 条跨 5 年记录聚合 < 200ms，实际耗时 ${elapsedMs.toFixed(1)}ms`,
    );
  });

  it("pickMemoryEcho 应优先命中那年今日，其次模糊记忆或珍藏，且不越权读取池外文章", () => {
    const visiblePool: Post[] = [
      {
        slug: "2025-12-29-last-year",
        visibility: "public",
        title: "去年今日的一篇公开随笔",
        date: "2025-12-29",
        category: "随笔",
        tags: [],
        summary: "往年记录",
        readingMinutes: 1,
        content: "正文",
      },
      {
        slug: "2026-10-fuzzy",
        visibility: "public",
        title: "深秋模糊记忆",
        date: "2026-12-01",
        eventFuzzyDate: "2026 年深秋某个傍晚",
        category: "留迹",
        tags: [],
        summary: "模糊时间",
        readingMinutes: 1,
        content: "正文",
      },
    ];

    const hitOnThisDay = pickMemoryEcho(visiblePool, "2026-12-29");
    assert.ok(hitOnThisDay);
    assert.equal(hitOnThisDay.kindLabel, "那年今日");
    assert.equal(hitOnThisDay.post.slug, "2025-12-29-last-year");

    const hitFuzzy = pickMemoryEcho(visiblePool, "2026-08-15");
    assert.ok(hitFuzzy);
    assert.equal(hitFuzzy.kindLabel, "记忆回响");
    assert.equal(hitFuzzy.post.slug, "2026-10-fuzzy");
  });
});
