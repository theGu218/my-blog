import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Post } from "../content/index.ts";
import {
  buildBlogWritingCalendar,
  countPlainWords,
  fetchGitHubContributionCalendar,
  parseGitHubGraphQLCalendar,
  pickMemoryEcho,
} from "../github-contributions.ts";

describe("双模式贡献绿格子与往昔回响逻辑", () => {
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

  it("应正确解析 GitHub GraphQL 贡献响应，并在无 Token 或网络失败时安全回退", async () => {
    const parsed = parseGitHubGraphQLCalendar("theGu218", {
      data: {
        user: {
          contributionsCollection: {
            contributionCalendar: {
              totalContributions: 128,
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
        },
      },
    });

    assert.ok(parsed);
    assert.equal(parsed.available, true);
    assert.equal(parsed.totalContributions, 128);
    assert.equal(parsed.weeks[0].days[0].level, 2);

    const fallback = await fetchGitHubContributionCalendar({
      username: "theGu218",
      token: "",
      referenceIsoDate: "2026-12-29",
    });
    assert.equal(fallback.available, false);
    assert.equal(fallback.totalContributions, 0);
    assert.equal(fallback.weeks.length, 52);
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
