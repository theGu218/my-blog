import { NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/auth/server";
import { getContentRepository, type MomentVisibility } from "@/lib/content";
import { invalidateMomentsCache } from "@/lib/content/cached-read";

export const dynamic = "force-dynamic";

/**
 * 发布一条新的浮光短动态（仅限已登录站长）。
 */
export async function POST(request: Request) {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json(
      { error: "未登录，无法发布浮光" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }

  const obj =
    body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const content = typeof obj.content === "string" ? obj.content.trim() : "";
  if (!content) {
    return NextResponse.json({ error: "请先输入浮光内容" }, { status: 400 });
  }

  const visibility: MomentVisibility =
    obj.visibility === "private" ? "private" : "public";
  const location =
    typeof obj.location === "string" ? obj.location.trim() : undefined;
  const tags =
    Array.isArray(obj.tags) || typeof obj.tags === "string"
      ? (obj.tags as string[] | string)
      : undefined;
  const images = Array.isArray(obj.images)
    ? obj.images.filter((x): x is string => typeof x === "string")
    : undefined;

  try {
    const repo = getContentRepository();
    const moment = await repo.addMoment({
      content,
      visibility,
      location,
      tags,
      images,
    });
    invalidateMomentsCache();
    return NextResponse.json(
      { ok: true, moment },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "发布浮光失败" },
      { status: 500 },
    );
  }
}

/**
 * 删除指定 ID 的浮光短动态（仅限已登录站长）。
 */
export async function DELETE(request: Request) {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json(
      { error: "未登录，无法删除浮光" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }

  const id =
    body &&
    typeof body === "object" &&
    typeof (body as { id?: unknown }).id === "string"
      ? ((body as { id: string }).id).trim()
      : "";

  if (!id) {
    return NextResponse.json({ error: "缺少浮光 ID" }, { status: 400 });
  }

  try {
    const repo = getContentRepository();
    const deleted = await repo.deleteMoment(id);
    if (!deleted) {
      return NextResponse.json({ error: "未找到该条浮光" }, { status: 404 });
    }
    invalidateMomentsCache();
    return NextResponse.json(
      { ok: true },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "删除浮光失败" },
      { status: 500 },
    );
  }
}
