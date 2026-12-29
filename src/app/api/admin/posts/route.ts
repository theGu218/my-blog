import { NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/auth/server";
import {
  SlugConflictError,
  assertValidSlug,
  getContentRepository,
  normalizeSlug,
  type PostVisibility,
} from "@/lib/content";
import { invalidatePostsCache } from "@/lib/content/cached-read";

export const dynamic = "force-dynamic";

const VALID_VISIBILITIES = new Set<PostVisibility>([
  "public",
  "private",
  "draft",
]);

function isPostVisibility(val: unknown): val is PostVisibility {
  return typeof val === "string" && VALID_VISIBILITIES.has(val as PostVisibility);
}

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * 新建或保存文章（仅限已登录站长）。
 * 支持跨状态（草稿 / 私密 / 公开）移动与重命名。
 */
export async function POST(request: Request) {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json(
      { error: "未登录，无法保存文章" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) {
    return NextResponse.json({ error: "请填写文章标题" }, { status: 400 });
  }

  if (!isPostVisibility(body.visibility)) {
    return NextResponse.json(
      { error: "可见范围必须是 public、private 或 draft" },
      { status: 400 },
    );
  }

  const date =
    typeof body.date === "string" && body.date.trim()
      ? body.date.trim()
      : todayIsoDate();

  const category =
    typeof body.category === "string" && body.category.trim()
      ? body.category.trim()
      : "随笔";

  const summary = typeof body.summary === "string" ? body.summary.trim() : "";
  const content = typeof body.content === "string" ? body.content : "";
  const eventDate =
    typeof body.eventDate === "string" && body.eventDate.trim()
      ? body.eventDate.trim()
      : undefined;
  const eventFuzzyDate =
    typeof body.eventFuzzyDate === "string" && body.eventFuzzyDate.trim()
      ? body.eventFuzzyDate.trim()
      : undefined;
  const toldDate =
    typeof body.toldDate === "string" && body.toldDate.trim()
      ? body.toldDate.trim()
      : undefined;
  const source =
    typeof body.source === "string" && body.source.trim()
      ? body.source.trim()
      : undefined;
  const starred = body.starred === true ? true : undefined;
  const idempotencyKey =
    typeof body.idempotencyKey === "string" && body.idempotencyKey.trim()
      ? body.idempotencyKey.trim()
      : undefined;

  const tags: string[] = Array.isArray(body.tags)
    ? body.tags
        .filter((t): t is string => typeof t === "string")
        .map((t) => t.trim())
        .filter(Boolean)
    : typeof body.tags === "string"
      ? body.tags
          .split(/[,，]/)
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

  let slug: string;
  try {
    const rawSlug = typeof body.slug === "string" ? body.slug.trim() : "";
    slug = rawSlug
      ? assertValidSlug(rawSlug)
      : normalizeSlug(`${date}-${title}`);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "文章标识不合法" },
      { status: 400 },
    );
  }

  const previousSlug =
    typeof body.previousSlug === "string" && body.previousSlug.trim()
      ? body.previousSlug.trim()
      : undefined;
  const previousVisibility = isPostVisibility(body.previousVisibility)
    ? body.previousVisibility
    : undefined;

  const isEditingExisting = Boolean(previousSlug && previousVisibility);

  try {
    const repo = getContentRepository();
    const saved = await repo.savePost({
      slug,
      visibility: body.visibility,
      previousSlug,
      previousVisibility,
      title,
      date,
      updatedAt: isEditingExisting ? todayIsoDate() : undefined,
      eventDate,
      eventFuzzyDate,
      toldDate,
      source,
      starred,
      idempotencyKey,
      category,
      tags,
      summary,
      content,
    });

    invalidatePostsCache();

    return NextResponse.json(
      { ok: true, post: saved },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    if (err instanceof SlugConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "保存文章失败" },
      { status: 500 },
    );
  }
}

/**
 * 删除指定文章（仅限已登录站长）。
 */
export async function DELETE(request: Request) {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json(
      { error: "未登录，无法删除文章" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }

  if (!isPostVisibility(body.visibility) || typeof body.slug !== "string") {
    return NextResponse.json(
      { error: "缺少合法的文章标识或可见范围" },
      { status: 400 },
    );
  }

  let slug: string;
  try {
    slug = assertValidSlug(body.slug);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "文章标识不合法" },
      { status: 400 },
    );
  }

  try {
    const repo = getContentRepository();
    const deleted = await repo.deletePost(slug, body.visibility);
    if (deleted) {
      invalidatePostsCache();
    }
    return NextResponse.json(
      { ok: true, deleted },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "删除文章失败" },
      { status: 500 },
    );
  }
}
