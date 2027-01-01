import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  DEFAULT_SITE_PROFILE,
  GitHubContentRepository,
  LocalContentRepository,
  SlugConflictError,
  getPostTimelineInfo,
  matchOnThisDay,
  normalizePathPrefix,
  normalizeSiteProfile,
  parseMarkdownPost,
  serializeMarkdownPost,
} from "../index.ts";

function createMockGitHubFetch() {
  const files = new Map<string, { sha: string; content: Buffer }>();
  let shaSeq = 1;
  const nextSha = () => `sha_${shaSeq++}`;

  const mockFetch: typeof fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.toString());
    const method = (init?.method ?? "GET").toUpperCase();
    const prefix = "/repos/theGu218/my-blog-content/contents/";

    if (!url.pathname.startsWith(prefix)) {
      return new Response("Not Found", { status: 404 });
    }

    const repoPath = url.pathname
      .slice(prefix.length)
      .split("/")
      .map(decodeURIComponent)
      .join("/");

    if (method === "GET") {
      const exact = files.get(repoPath);
      if (exact) {
        return new Response(
          JSON.stringify({
            type: "file",
            name: repoPath.split("/").pop(),
            path: repoPath,
            sha: exact.sha,
            encoding: "base64",
            content: exact.content.toString("base64"),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      const dirPrefix = `${repoPath}/`;
      const children = [...files.entries()]
        .filter(
          ([k]) =>
            k.startsWith(dirPrefix) && !k.slice(dirPrefix.length).includes("/"),
        )
        .map(([k, v]) => ({
          type: "file",
          name: k.slice(dirPrefix.length),
          path: k,
          sha: v.sha,
        }));

      if (children.length === 0) {
        return new Response(JSON.stringify({ message: "Not Found" }), {
          status: 404,
        });
      }
      return new Response(JSON.stringify(children), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (method === "PUT") {
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        content: string;
        sha?: string;
      };
      const existing = files.get(repoPath);
      if (existing && body.sha !== existing.sha) {
        return new Response(JSON.stringify({ message: "sha mismatch" }), {
          status: 409,
        });
      }
      const newSha = nextSha();
      files.set(repoPath, {
        sha: newSha,
        content: Buffer.from(body.content, "base64"),
      });
      return new Response(JSON.stringify({ content: { sha: newSha } }), {
        status: existing ? 200 : 201,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (method === "DELETE") {
      const body = JSON.parse(String(init?.body ?? "{}")) as { sha?: string };
      const existing = files.get(repoPath);
      if (!existing || body.sha !== existing.sha) {
        return new Response(JSON.stringify({ message: "error" }), {
          status: 404,
        });
      }
      files.delete(repoPath);
      return new Response(JSON.stringify({ commit: { sha: nextSha() } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response("Method Not Allowed", { status: 405 });
  };

  return { mockFetch, files };
}

describe("档案扩展字段、模糊日期与那年今日", () => {
  it("应无损往返序列化新增的记忆时间、来源、珍藏与幂等键字段", () => {
    const md = serializeMarkdownPost(
      {
        title: "邂逅 GPT 的那个下午",
        date: "2026-12-27",
        eventFuzzyDate: "2026 年某个下午",
        toldDate: "2026-12-27",
        source: "chatgpt",
        starred: true,
        idempotencyKey: "req-20261227-001",
        category: "留迹",
        tags: ["第一次", "回忆"],
        summary: "记下第一次打招呼时的那份感动。",
      },
      "当时坐在电脑前敲下了一句：“你好，请介绍一下你自己”。\n",
    );

    const parsed = parseMarkdownPost(md, "2026-12-27-first-gpt", "private");
    assert.equal(parsed.eventDate, undefined);
    assert.equal(parsed.eventFuzzyDate, "2026 年某个下午");
    assert.equal(parsed.toldDate, "2026-12-27");
    assert.equal(parsed.source, "chatgpt");
    assert.equal(parsed.starred, true);
    assert.equal(parsed.idempotencyKey, "req-20261227-001");

    const info = getPostTimelineInfo(parsed);
    assert.equal(info.year, "2026");
    assert.equal(info.month, "12");
    assert.equal(info.isFuzzy, false);
    assert.equal(info.displayDate, "2026-12-27");
    assert.equal(info.subDateLabel, "追忆 2026 年某个下午");
    assert.equal(info.isMemoryNote, true);
  });

  it("跨年总结/追忆文章应按发表日归入发表年月并置顶，同时保留追忆附注与无 date 兜底", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "gewu-timeline-a-"));
    try {
      const repo = new LocalContentRepository(tempDir);

      await repo.savePost({
        slug: "2026-12-10-old-note",
        visibility: "public",
        title: "十二月初随笔",
        date: "2026-12-10",
        category: "随笔",
        tags: [],
        summary: "2026 年旧文",
        content: "2026 年 12 月写下的记录。",
      });

      await repo.savePost({
        slug: "2027-01-02-ai-era-2026",
        visibility: "public",
        title: "2026：一个值得被铭记的 AI 年代",
        date: "2027-01-02",
        eventFuzzyDate: "2026 年",
        toldDate: "2027-01-02",
        source: "chatgpt",
        category: "留迹",
        tags: ["2026", "AI"],
        summary: "跨年回顾",
        content: "在 2027 年初回顾 2026 年的 AI 浪潮。",
      });

      const list = await repo.listPosts(["public"]);
      assert.deepEqual(
        list.map((p) => p.slug),
        ["2027-01-02-ai-era-2026", "2026-12-10-old-note"],
      );

      const topInfo = getPostTimelineInfo(list[0]!);
      assert.equal(topInfo.year, "2027");
      assert.equal(topInfo.month, "01");
      assert.equal(topInfo.sortDate, "2027-01-02");
      assert.equal(topInfo.displayDate, "2027-01-02");
      assert.equal(topInfo.isFuzzy, false);
      assert.equal(topInfo.subDateLabel, "追忆 2026 年");
      assert.equal(topInfo.isMemoryNote, true);

      // 检索按发表年 2027 与追忆年 2026 均可召回，且那年今日绝不误命中模糊日期
      const hits2027 = await repo.searchPosts({
        visibilities: ["public"],
        year: "2027",
      });
      assert.deepEqual(
        hits2027.map((h) => h.post.slug),
        ["2027-01-02-ai-era-2026"],
      );
      const hits2026 = await repo.searchPosts({
        visibilities: ["public"],
        year: "2026",
      });
      assert.equal(hits2026.length, 2);
      assert.deepEqual(matchOnThisDay(list, "01-02", "2028"), []);

      // 无 date / toldDate 仅有模糊时间时仍优雅回退
      const onlyFuzzy = getPostTimelineInfo({
        date: "",
        eventFuzzyDate: "2024 年某个夏天",
      });
      assert.equal(onlyFuzzy.year, "2024");
      assert.equal(onlyFuzzy.month, "");
      assert.equal(onlyFuzzy.isFuzzy, true);
      assert.equal(onlyFuzzy.displayDate, "2024 年某个夏天");
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it("在两篇样例集上，按 2026 年应查到两篇，2027-12-27 那年今日仅命中确切日期那一篇，且正文全文检索有效", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "gewu-wp03-test-"));
    try {
      const repo = new LocalContentRepository(tempDir);

      await repo.savePost({
        slug: "2026-first-gpt-afternoon",
        visibility: "private",
        title: "邂逅 GPT 的那个下午",
        date: "2026-12-27",
        eventFuzzyDate: "2026 年某个下午",
        toldDate: "2026-12-27",
        source: "chatgpt",
        starred: true,
        category: "留迹",
        tags: ["回忆"],
        summary: "第一次对话的回忆片段。",
        content:
          "## 本人原话\n\n当时我对屏幕说：“你好，请介绍一下你自己”。\n\n## 尚未知晓的细节\n\n首次回复的全文已经记不清了，留白。",
      });

      await repo.savePost({
        slug: "2026-12-27-notion-curiosity",
        visibility: "private",
        title: "一切源于对 Notion 的好奇",
        date: "2026-12-27",
        eventDate: "2026-12-27",
        toldDate: "2026-12-27",
        source: "chatgpt",
        starred: false,
        category: "留迹",
        tags: ["起点"],
        summary: "体验 Notion 协作后萌生留迹的想法。",
        content: "2026 年 12 月 27 日，我决定用自己的博客承接长期回忆。",
      });

      // 按 2026 年查询应命中两篇
      const yearHits = await repo.searchPosts({
        visibilities: ["private"],
        year: "2026",
      });
      assert.equal(yearHits.length, 2);

      // 模拟 2027-12-27 那年今日：只应命中确切日期的《一切源于对 Notion 的好奇》
      const allPrivate = await repo.listPosts(["private"]);
      const onThisDay = matchOnThisDay(allPrivate, "12-27", "2027");
      assert.deepEqual(
        onThisDay.map((p) => p.slug),
        ["2026-12-27-notion-curiosity"],
      );

      // 只存在于正文的原话应可精准搜到，并返回命中片段
      const bodyHits = await repo.searchPosts({
        visibilities: ["private"],
        query: "请介绍一下你自己",
      });
      assert.equal(bodyHits.length, 1);
      assert.equal(bodyHits[0].post.slug, "2026-first-gpt-afternoon");
      assert.ok(bodyHits[0].matchedIn.includes("content"));
      assert.ok(bodyHits[0].snippet.includes("请介绍一下你自己"));

      // 访客仅限 public 检索时绝不可见私密文章
      const publicHits = await repo.searchPosts({
        visibilities: ["public"],
        query: "请介绍一下你自己",
      });
      assert.equal(publicHits.length, 0);
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });
});

describe("防覆盖（createOnly）、幂等键与沙盒隔离", () => {
  it("LocalContentRepository 应拦截同名覆盖、支持幂等防重并严格隔离沙盒目录", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "gewu-safe-local-"));
    try {
      const prodRepo = new LocalContentRepository(tempDir);
      const sandboxRepo = new LocalContentRepository(tempDir, "sandbox-mcp-test");

      // 先在正式目录写入一篇真手记
      await prodRepo.savePost({
        slug: "real-note",
        visibility: "private",
        title: "真实手记",
        date: "2026-12-27",
        category: "留迹",
        tags: [],
        summary: "不能被沙盒碰到",
        content: "正式正文",
      });

      // 沙盒读取不到正式目录，且写入不会污染正式目录
      assert.deepEqual(await sandboxRepo.listPosts(["private"]), []);
      const first = await sandboxRepo.savePost({
        slug: "test-note",
        visibility: "private",
        createOnly: true,
        idempotencyKey: "idem-key-1",
        title: "测试手记",
        date: "2026-12-27",
        category: "留迹",
        tags: [],
        summary: "沙盒测试",
        content: "第一版",
      });

      // 重复相同 idempotencyKey 应直接返回已建文章，不生成第二份
      const retried = await sandboxRepo.savePost({
        slug: "test-note-retry",
        visibility: "private",
        createOnly: true,
        idempotencyKey: "idem-key-1",
        title: "测试手记",
        date: "2026-12-27",
        category: "留迹",
        tags: [],
        summary: "沙盒测试",
        content: "重复提交",
      });
      assert.equal(retried.slug, first.slug);
      assert.equal((await sandboxRepo.listPosts(["private"])).length, 1);

      // 不同请求使用相同 slug 且 createOnly=true 必须拒绝覆盖
      await assert.rejects(
        () =>
          sandboxRepo.savePost({
            slug: "test-note",
            visibility: "private",
            createOnly: true,
            idempotencyKey: "idem-key-2",
            title: "试图覆盖",
            date: "2026-12-27",
            category: "留迹",
            tags: [],
            summary: "",
            content: "试图覆盖正文",
          }),
        SlugConflictError,
      );

      // 正式目录依然只有原来的 1 篇真手记
      assert.deepEqual(
        (await prodRepo.listPosts(["private"])).map((p) => p.slug),
        ["real-note"],
      );
      assert.throws(() => normalizePathPrefix("../escape"));
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it("GitHubContentRepository 应支持沙盒前缀、防覆盖、幂等与个人主页 JSON 存取", async () => {
    const { mockFetch, files } = createMockGitHubFetch();
    const sandboxRepo = new GitHubContentRepository({
      owner: "theGu218",
      repo: "my-blog-content",
      token: "test-token",
      pathPrefix: "sandbox-mcp-test",
      fetchImpl: mockFetch,
    });

    await sandboxRepo.savePost({
      slug: "draft-1",
      visibility: "draft",
      createOnly: true,
      idempotencyKey: "gh-idem-1",
      title: "沙盒草稿",
      date: "2026-12-27",
      category: "留迹",
      tags: ["测试"],
      summary: "草稿摘要",
      content: "正文包含独特暗号：星河长明。",
    });
    assert.ok(files.has("sandbox-mcp-test/content/drafts/draft-1.md"));

    // 幂等重放不重复创建
    const replay = await sandboxRepo.savePost({
      slug: "draft-1-dup",
      visibility: "draft",
      createOnly: true,
      idempotencyKey: "gh-idem-1",
      title: "沙盒草稿",
      date: "2026-12-27",
      category: "留迹",
      tags: ["测试"],
      summary: "草稿摘要",
      content: "正文包含独特暗号：星河长明。",
    });
    assert.equal(replay.slug, "draft-1");
    assert.equal(files.has("sandbox-mcp-test/content/drafts/draft-1-dup.md"), false);

    // 同名 createOnly 拒绝覆盖
    await assert.rejects(
      () =>
        sandboxRepo.savePost({
          slug: "draft-1",
          visibility: "draft",
          createOnly: true,
          title: "覆盖尝试",
          date: "2026-12-27",
          category: "留迹",
          tags: [],
          summary: "",
          content: "覆盖",
        }),
      SlugConflictError,
    );

    // 正文全文检索
    const hits = await sandboxRepo.searchPosts({
      visibilities: ["draft"],
      query: "星河长明",
    });
    assert.equal(hits.length, 1);
    assert.ok(hits[0].matchedIn.includes("content"));

    // 个人主页配置默认回退与保存读取
    const initialProfile = await sandboxRepo.getProfile();
    assert.equal(initialProfile.siteTitle, DEFAULT_SITE_PROFILE.siteTitle);

    const savedProfile = await sandboxRepo.saveProfile({
      siteTitle: "顾梣的数字书房",
      name: "顾梣",
      tagline: "自动化大三",
      bio: "记录日常思考与留迹。",
      nowDoing: "搭建个人主页",
      links: [
        { label: "GitHub", url: "https://github.com/theGu218", handle: "@theGu218" },
        { label: "恶意链接", url: "javascript:alert(1)" },
      ],
      sections: [
        {
          id: "anime",
          icon: "✦",
          title: "喜欢的动漫",
          items: [{ name: "葬送的芙莉莲", note: "温柔与时间" }],
        },
      ],
    });
    assert.equal(savedProfile.links.length, 1);
    assert.ok(files.has("sandbox-mcp-test/content/profile.json"));

    const loadedProfile = await sandboxRepo.getProfile();
    assert.equal(loadedProfile.siteTitle, "顾梣的数字书房");
    assert.equal(loadedProfile.sections[0].items[0].name, "葬送的芙莉莲");
  });

  it("normalizeSiteProfile 应安全拦截危险链接、私密图越权并规范化项目与相纸字段", () => {
    const cleaned = normalizeSiteProfile({
      siteTitle: "",
      name: "  ",
      heroTitle: "保持好奇，持续探索",
      avatarUrl: "javascript:evil()",
      bannerUrl: "../../images/private/secret.png",
      links: [
        { label: "危险", url: "javascript:alert(1)" },
        { label: "邮箱", url: "guchen@example.com" },
        { label: "历史邮箱", url: "mailto:old@example.com" },
        { label: "QQ", url: "", handle: "123456789" },
        { label: "QQ防丢", url: "QQ:987654321" },
        { label: "微信", url: "guchen_wx" },
      ],
      photos: [
        {
          id: "p1",
          url: "../../images/public/2026-12/sunset.jpg",
          caption: "海边落日",
          date: "2026-12-28",
        },
        {
          id: "p2",
          url: "../../images/private/forbidden.jpg",
          caption: "不应放行私密图",
        },
      ],
      projects: [
        {
          id: "proj-1",
          name: "秋水记",
          status: "持续迭代",
          period: "2026.12 — 至今",
          summary: "零数据库个人书房",
          tags: ["Next.js", "MCP"],
          coverUrl: "../../images/public/2026-12/sample-diagram.png",
          postSlug: "/posts/2026-12-17-feedback-and-thinking",
          repoUrl: "https://github.com/theGu218/my-blog",
          demoUrl: "javascript:alert(1)",
        },
        {
          id: "proj-bad-cover",
          name: "私密图越权测试",
          summary: "私密封面应被清空",
          tags: [],
          coverUrl: "../../images/private/2026-12/secret.png",
          postSlug: "../evil",
        },
        {
          id: "proj-empty",
          name: "   ",
          summary: "空标题应过滤",
          tags: [],
        },
      ],
      giscus: {
        repo: "theGu218/my-blog-comments",
        repoId: "R_kgDO12345",
        category: "Announcements",
        categoryId: "DIC_kwDO67890",
      },
    });
    assert.equal(cleaned.siteTitle, DEFAULT_SITE_PROFILE.siteTitle);
    assert.equal(cleaned.siteTitle, "秋水记");
    assert.equal(cleaned.name, DEFAULT_SITE_PROFILE.name);
    assert.equal(cleaned.heroTitle, "保持好奇，持续探索");
    assert.equal(cleaned.avatarUrl, undefined);
    assert.equal(cleaned.bannerUrl, undefined);
    assert.deepEqual(cleaned.links, [
      { label: "邮箱", handle: "guchen@example.com" },
      { label: "历史邮箱", handle: "old@example.com" },
      { label: "QQ", handle: "123456789" },
      { label: "QQ防丢", handle: "987654321" },
      { label: "微信", handle: "guchen_wx" },
    ]);
    assert.equal(cleaned.photos?.length, 1);
    assert.equal(cleaned.photos?.[0]?.caption, "海边落日");
    assert.equal(cleaned.projects?.length, 2);
    assert.equal(cleaned.projects?.[0]?.name, "秋水记");
    assert.equal(
      cleaned.projects?.[0]?.coverUrl,
      "../../images/public/2026-12/sample-diagram.png",
    );
    assert.equal(
      cleaned.projects?.[0]?.postSlug,
      "2026-12-17-feedback-and-thinking",
    );
    assert.equal(cleaned.projects?.[0]?.demoUrl, undefined);
    assert.equal(cleaned.projects?.[0]?.repoUrl, "https://github.com/theGu218/my-blog");
    assert.equal(cleaned.projects?.[1]?.coverUrl, undefined);
    assert.equal(cleaned.projects?.[1]?.postSlug, undefined);
    assert.deepEqual(cleaned.giscus, {
      repo: "theGu218/my-blog-comments",
      repoId: "R_kgDO12345",
      category: "Announcements",
      categoryId: "DIC_kwDO67890",
    });

    const badGiscus = normalizeSiteProfile({
      giscus: {
        repo: "javascript:evil",
        repoId: "R_1",
        category: "General",
        categoryId: "DIC_1",
      },
    });
    assert.equal(badGiscus.giscus, undefined);
  });
});
