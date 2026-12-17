import { NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/auth/server";
import {
  assertValidImageRelativePath,
  getContentRepository,
  type ImageVisibility,
} from "@/lib/content";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{
    visibility: string;
    path: string[];
  }>;
}

/**
 * 图片门卫接口：
 * - public 图片允许公开访问；
 * - private 图片必须通过服务端主人会话校验，且禁止任何共享缓存。
 */
export async function GET(_request: Request, context: RouteParams) {
  const { visibility, path: pathSegments } = await context.params;

  if (visibility !== "public" && visibility !== "private") {
    return NextResponse.json({ error: "不支持的图片范围" }, { status: 400 });
  }

  if (visibility === "private") {
    const session = await getOwnerSession();
    if (!session) {
      return NextResponse.json(
        { error: "私密图片仅主人登录后可见" },
        {
          status: 401,
          headers: { "Cache-Control": "private, no-store" },
        },
      );
    }
  }

  let relativePath: string;
  try {
    const decoded = pathSegments.map((seg) => decodeURIComponent(seg)).join("/");
    relativePath = assertValidImageRelativePath(decoded);
  } catch {
    return NextResponse.json({ error: "非法的图片路径" }, { status: 400 });
  }

  const repo = getContentRepository();
  const stored = await repo.getImage(visibility as ImageVisibility, relativePath);
  if (!stored) {
    return NextResponse.json(
      { error: "图片不存在" },
      {
        status: 404,
        headers:
          visibility === "private"
            ? { "Cache-Control": "private, no-store" }
            : undefined,
      },
    );
  }

  return new NextResponse(new Uint8Array(stored.data), {
    status: 200,
    headers: {
      "Content-Type": stored.mimeType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control":
        visibility === "private" ? "private, no-store" : "public, max-age=3600",
    },
  });
}
