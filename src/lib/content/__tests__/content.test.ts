import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  GitHubContentRepository,
  LocalContentRepository,
  SlugConflictError,
  assertValidImageRelativePath,
  assertValidSlug,
  parseMarkdownPost,
  serializeMarkdownPost,
} from "../index.ts";

/** 最小合法 1x1 透明 PNG 二进制，用于图片读写测试 */
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

describe("Markdown frontmatter 解析与序列化", () => {
  it("应无损往返序列化包含冒号、引号、中文标签与公式的文章", () => {
    const originalBody =
      "## 标题\n\n行内公式 $E = mc^2$ 与代码块：\n\n---\n\n正文中的分割线不应打断解析。\n";
    const md = serializeMarkdownPost(
      {
        title: '控制论：什么是"闭环"？',
        date: "2026-12-17",
        updatedAt: "2026-12-18",
        category: "思考",
        tags: ["自动化", "随笔: 笔记", "长期主义"],
        summary: "这是一段带冒号：和引号的摘要",
      },
      originalBody,
    );

    const parsed = parseMarkdownPost(md, "2026-12-17-闭环思考", "private");
    assert.equal(parsed.title, '控制论：什么是"闭环"？');
    assert.equal(parsed.date, "2026-12-17");
    assert.equal(parsed.updatedAt, "2026-12-18");
    assert.equal(parsed.category, "思考");
    assert.deepEqual(parsed.tags, ["自动化", "随笔: 笔记", "长期主义"]);
    assert.equal(parsed.summary, "这是一段带冒号：和引号的摘要");
    assert.equal(parsed.visibility, "private");
    assert.equal(parsed.content, originalBody);
    assert.ok(parsed.readingMinutes >= 1);
  });

  it("手动编写且缺少部分头信息的 .md 应能安全补全默认值", () => {
    const raw = "---\r\ntags:\r\n  - 随笔\r\n  - 备忘\r\n---\r\n\r\n这是纯手工写的正文内容。\r\n";
    const parsed = parseMarkdownPost(raw, "2026-12-01-handwritten", "public");
    assert.equal(parsed.title, "2026-12-01-handwritten");
    assert.equal(parsed.date, "2026-12-01");
    assert.equal(parsed.category, "未分类");
    assert.deepEqual(parsed.tags, ["随笔", "备忘"]);
    assert.equal(parsed.summary, "这是纯手工写的正文内容。");
  });

  it("应拦截路径穿越与非法文件名", () => {
    assert.equal(assertValidSlug("2026-12-17-中文_slug"), "2026-12-17-中文_slug");
    assert.throws(() => assertValidSlug("../secret"));
    assert.throws(() => assertValidSlug("a/b"));
    assert.throws(() => assertValidSlug(".hidden"));

    assert.equal(
      assertValidImageRelativePath("2026-12/chart.png"),
      "2026-12/chart.png",
    );
    assert.throws(() => assertValidImageRelativePath("../secret.png"));
    assert.throws(() => assertValidImageRelativePath("2026-12/hack.svg"));
    assert.throws(() => assertValidImageRelativePath("2026-12/hack.exe"));
  });
});

describe("LocalContentRepository 本地读写与权限过滤", () => {
  it("应正确支持列表过滤、单篇读取隔离、增删改、跨状态移动与图片存取", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "gewu-blog-test-"));
    try {
      const repo = new LocalContentRepository(tempDir);

      // 1. 新建公开、私密、草稿三篇文章
      await repo.savePost({
        slug: "2026-12-10-pub",
        visibility: "public",
        title: "公开文章",
        date: "2026-12-10",
        category: "随笔",
        tags: ["公开"],
        summary: "公开摘要",
        content: "公开正文",
      });
      await repo.savePost({
        slug: "2026-12-15-priv",
        visibility: "private",
        title: "私密文章",
        date: "2026-12-15",
        category: "私语",
        tags: ["私密"],
        summary: "私密摘要",
        content: "私密正文",
      });
      await repo.savePost({
        slug: "2026-12-17-draft",
        visibility: "draft",
        title: "草稿文章",
        date: "2026-12-17",
        category: "笔记",
        tags: [],
        summary: "草稿摘要",
        content: "草稿正文",
      });

      // 2. 路人视角（仅 ["public"]）绝不能看到私密和草稿
      const publicList = await repo.listPosts(["public"]);
      assert.deepEqual(
        publicList.map((p) => p.slug),
        ["2026-12-10-pub"],
      );
      assert.equal(await repo.getPost("2026-12-15-priv", ["public"]), null);
      assert.equal(await repo.getPost("2026-12-17-draft", ["public"]), null);

      // 3. 主人视角可以看到全部且按日期降序排列
      const allList = await repo.listPosts(["public", "private", "draft"]);
      assert.deepEqual(
        allList.map((p) => p.slug),
        ["2026-12-17-draft", "2026-12-15-priv", "2026-12-10-pub"],
      );

      // 4. 阻止不同目录创建同 slug 冲突
      await assert.rejects(
        () =>
          repo.savePost({
            slug: "2026-12-15-priv",
            visibility: "public",
            title: "冲突文章",
            date: "2026-12-16",
            category: "随笔",
            tags: [],
            summary: "",
            content: "冲突",
          }),
        SlugConflictError,
      );

      // 5. 状态切换：草稿 -> 私密 -> 公开（并验证旧文件被移除）
      await repo.savePost({
        slug: "2026-12-17-draft",
        visibility: "private",
        previousSlug: "2026-12-17-draft",
        previousVisibility: "draft",
        title: "草稿转私密",
        date: "2026-12-17",
        category: "笔记",
        tags: ["转私密"],
        summary: "摘要",
        content: "更新后的正文",
      });
      assert.equal(await repo.getPost("2026-12-17-draft", ["draft"]), null);
      const movedToPrivate = await repo.getPost("2026-12-17-draft", ["private"]);
      assert.equal(movedToPrivate?.title, "草稿转私密");

      await repo.savePost({
        slug: "2026-12-17-published",
        visibility: "public",
        previousSlug: "2026-12-17-draft",
        previousVisibility: "private",
        title: "最终公开",
        date: "2026-12-17",
        category: "笔记",
        tags: ["公开"],
        summary: "摘要",
        content: "最终正文",
      });
      assert.equal(await repo.getPost("2026-12-17-draft", ["private"]), null);
      const published = await repo.getPost("2026-12-17-published", ["public"]);
      assert.equal(published?.title, "最终公开");

      // 6. 删除文章
      assert.equal(await repo.deletePost("2026-12-10-pub", "public"), true);
      assert.equal(await repo.deletePost("2026-12-10-pub", "public"), false);
      assert.equal(await repo.getPost("2026-12-10-pub", ["public"]), null);

      // 7. 公开与私密图片存取隔离
      const savedPrivImg = await repo.saveImage({
        visibility: "private",
        fileName: "手绘 草图.png",
        data: TINY_PNG,
        datePrefix: "2026-12",
      });
      assert.ok(savedPrivImg.markdownPath.startsWith("../../images/private/2026-12/"));
      assert.ok(savedPrivImg.apiUrl.startsWith("/api/images/private/2026-12/"));

      // 公开接口绝找不到私密目录里的图片
      assert.equal(await repo.getImage("public", savedPrivImg.relativePath), null);
      const loadedImg = await repo.getImage("private", savedPrivImg.relativePath);
      assert.ok(loadedImg);
      assert.equal(loadedImg.mimeType, "image/png");
      assert.deepEqual(loadedImg.data, TINY_PNG);
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it("应正确读取项目内置的 local-content 示例目录", async () => {
    const localContentDir = path.resolve(process.cwd(), "local-content");
    const repo = new LocalContentRepository(localContentDir);

    const publicPosts = await repo.listPosts(["public"]);
    assert.equal(publicPosts.length, 2);
    assert.equal(publicPosts[0].slug, "2026-12-17-feedback-and-thinking");

    const allPosts = await repo.listPosts(["public", "private", "draft"]);
    assert.equal(allPosts.length, 4);

    const pubImg = await repo.getImage("public", "2026-12/sample-diagram.png");
    assert.ok(pubImg && pubImg.mimeType === "image/png" && pubImg.data.length > 0);

    const privImg = await repo.getImage("private", "2026-12/private-note.png");
    assert.ok(privImg && privImg.mimeType === "image/png" && privImg.data.length > 0);
  });
});

/**
 * 内存模拟 GitHub Contents API，用于无网络副作用地完整测试 GitHubContentRepository。
 */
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
        .filter(([k]) => k.startsWith(dirPrefix) && !k.slice(dirPrefix.length).includes("/"))
        .map(([k, v]) => ({
          type: "file",
          name: k.slice(dirPrefix.length),
          path: k,
          sha: v.sha,
        }));

      if (children.length === 0) {
        return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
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
      if (!existing) {
        return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
      }
      if (body.sha !== existing.sha) {
        return new Response(JSON.stringify({ message: "sha mismatch" }), {
          status: 409,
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

describe("GitHubContentRepository 读写与中文路径支持", () => {
  it("应正确处理空仓库 404、中文 slug、sha 更新、跨目录移动与图片存取", async () => {
    const { mockFetch, files } = createMockGitHubFetch();
    const repo = new GitHubContentRepository({
      owner: "theGu218",
      repo: "my-blog-content",
      token: "test_token_only",
      fetchImpl: mockFetch,
    });

    // 空仓库返回空列表而非报错
    assert.deepEqual(await repo.listPosts(["public", "private", "draft"]), []);

    // 新增中文 slug 私密文章
    await repo.savePost({
      slug: "2026-12-17-格物随思",
      visibility: "private",
      title: "格物随思",
      date: "2026-12-17",
      category: "思考",
      tags: ["格物"],
      summary: "初稿",
      content: "第一版内容",
    });

    // 同位置更新（必须携带 sha 才能通过 mock 409 检查）
    await repo.savePost({
      slug: "2026-12-17-格物随思",
      visibility: "private",
      previousSlug: "2026-12-17-格物随思",
      previousVisibility: "private",
      title: "格物随思（修订）",
      date: "2026-12-17",
      category: "思考",
      tags: ["格物", "修订"],
      summary: "修订版",
      content: "第二版内容",
    });

    const loaded = await repo.getPost("2026-12-17-格物随思", ["private"]);
    assert.equal(loaded?.title, "格物随思（修订）");
    assert.equal(await repo.getPost("2026-12-17-格物随思", ["public"]), null);

    // 从 private 移动到 public
    await repo.savePost({
      slug: "2026-12-17-格物随思",
      visibility: "public",
      previousSlug: "2026-12-17-格物随思",
      previousVisibility: "private",
      title: "格物随思（已公开）",
      date: "2026-12-17",
      category: "思考",
      tags: ["格物"],
      summary: "公开版",
      content: "公开内容",
    });

    assert.equal(files.has("content/private/2026-12-17-格物随思.md"), false);
    assert.equal(files.has("content/public/2026-12-17-格物随思.md"), true);

    // 上传并读取私密图片
    const imgRes = await repo.saveImage({
      visibility: "private",
      fileName: "推导图.png",
      data: TINY_PNG,
      datePrefix: "2026-12",
    });
    const imgBack = await repo.getImage("private", imgRes.relativePath);
    assert.ok(imgBack);
    assert.deepEqual(imgBack.data, TINY_PNG);

    // 删除公开文章
    assert.equal(await repo.deletePost("2026-12-17-格物随思", "public"), true);
    assert.deepEqual(await repo.listPosts(["public"]), []);
  });
});
