import { NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/auth/server";
import { getContentRepository, normalizeSiteProfile } from "@/lib/content";
import { invalidateProfileCache } from "@/lib/content/cached-read";

export const dynamic = "force-dynamic";

/**
 * 保存站点名称与个人主页配置（仅限已登录站长）。
 */
export async function POST(request: Request) {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json(
      { error: "未登录，无法修改个人主页" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }

  try {
    const repo = getContentRepository();
    const incoming =
      body && typeof body === "object"
        ? (body as Record<string, unknown>)
        : {};
    // 若客户端只更新主页或只更新项目页而未携带另一侧字段，自动保留原有数据防误清空
    const needsMerge =
      incoming.projects === undefined ||
      incoming.photos === undefined ||
      incoming.sections === undefined ||
      incoming.links === undefined ||
      incoming.giscus === undefined;
    const merged = needsMerge
      ? { ...(await repo.getProfile()), ...incoming }
      : incoming;

    const normalized = normalizeSiteProfile(merged);
    const saved = await repo.saveProfile(normalized);
    invalidateProfileCache();
    return NextResponse.json(
      { ok: true, profile: saved },
      { status: 200, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "保存个人主页失败" },
      { status: 500 },
    );
  }
}
