import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  GitHubContentRepository,
  LocalContentRepository,
  normalizeMomentsList,
} from "../index.ts";

describe("浮光短动态（moments.json）存储与公私权限隔离", () => {
  it("normalizeMomentsList 应拦截公开动态中的私密图片并按时间倒序排列", () => {
    const cleaned = normalizeMomentsList([
      {
        id: "m1",
        content: "较早的一条公开动态",
        createdAt: "2026-12-20 10:00",
        visibility: "public",
        images: [
          "../../images/public/2026-12/ok.png",
          "../../images/private/2026-12/secret.png",
          "javascript:alert(1)",
        ],
      },
      {
        id: "m2",
        content: "较新的一条私密动态",
        createdAt: "2026-12-28 22:00",
        visibility: "private",
        images: ["../../images/private/2026-12/secret.png"],
      },
    ]);

    assert.equal(cleaned.length, 2);
    assert.equal(cleaned[0].id, "m2");
    assert.deepEqual(cleaned[0].images, [
      "../../images/private/2026-12/secret.png",
    ]);
    assert.equal(cleaned[1].id, "m1");
    assert.deepEqual(cleaned[1].images, ["../../images/public/2026-12/ok.png"]);
  });

  it("LocalContentRepository 应支持浮光新增、按可见性严格过滤与删除", async () => {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "gewu-moments-"));
    try {
      const repo = new LocalContentRepository(tempDir);
      const pub = await repo.addMoment({
        content: "公开随手记",
        visibility: "public",
        tags: "控制论, 随想",
        location: "实验室",
        createdAt: "2026-12-28 19:00",
      });
      const priv = await repo.addMoment({
        content: "私密随手记",
        visibility: "private",
        createdAt: "2026-12-29 09:00",
      });

      const visitorView = await repo.listMoments(["public"]);
      assert.equal(visitorView.length, 1);
      assert.equal(visitorView[0].id, pub.id);
      assert.deepEqual(visitorView[0].tags, ["控制论", "随想"]);

      const ownerView = await repo.listMoments(["public", "private"]);
      assert.equal(ownerView.length, 2);
      assert.equal(ownerView[0].id, priv.id);

      const deleted = await repo.deleteMoment(priv.id);
      assert.equal(deleted, true);
      const afterDel = await repo.listMoments(["public", "private"]);
      assert.equal(afterDel.length, 1);
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it("GitHubContentRepository 应正确读写 content/moments.json 并维护 sha 更新", async () => {
    const files = new Map<string, { sha: string; contentBase64: string }>();
    let shaSeq = 1;

    const fakeFetch: typeof fetch = async (input, init) => {
      const url = new URL(typeof input === "string" ? input : input.toString());
      const method = (init?.method ?? "GET").toUpperCase();
      const match = url.pathname.match(/\/repos\/[^/]+\/[^/]+\/contents\/(.+)$/);
      const repoPath = match
        ? match[1].split("/").map(decodeURIComponent).join("/")
        : "";

      if (method === "GET") {
        const hit = files.get(repoPath);
        if (!hit) return new Response("Not Found", { status: 404 });
        return Response.json({
          type: "file",
          name: path.posix.basename(repoPath),
          path: repoPath,
          sha: hit.sha,
          encoding: "base64",
          content: hit.contentBase64,
        });
      }

      if (method === "PUT") {
        const body = JSON.parse(String(init?.body ?? "{}")) as {
          content: string;
          sha?: string;
        };
        const existing = files.get(repoPath);
        if (existing && body.sha !== existing.sha) {
          return new Response("Conflict", { status: 409 });
        }
        const nextSha = `sha-${shaSeq++}`;
        files.set(repoPath, { sha: nextSha, contentBase64: body.content });
        return Response.json({ content: { sha: nextSha } }, { status: 200 });
      }

      return new Response("Unsupported", { status: 500 });
    };

    const repo = new GitHubContentRepository({
      owner: "theGu218",
      repo: "my-blog-content",
      token: "test-token",
      fetchImpl: fakeFetch,
    });

    assert.deepEqual(await repo.listMoments(["public"]), []);

    const m1 = await repo.addMoment({
      content: "第一条 GitHub 浮光",
      visibility: "public",
      createdAt: "2026-12-28 12:00",
    });
    const m2 = await repo.addMoment({
      content: "第二条私密浮光",
      visibility: "private",
      createdAt: "2026-12-29 12:00",
    });

    assert.equal((await repo.listMoments(["public"])).length, 1);
    assert.equal((await repo.listMoments(["public", "private"])).length, 2);

    assert.equal(await repo.deleteMoment(m1.id), true);
    const remaining = await repo.listMoments(["public", "private"]);
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].id, m2.id);
  });
});
