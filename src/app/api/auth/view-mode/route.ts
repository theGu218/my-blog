import { NextResponse } from "next/server";
import { getOwnerSession, resolveSiteOrigin } from "@/lib/auth/server";
import { VIEW_MODE_COOKIE_NAME } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * 切换已登录站长的浏览视角（owner 主人视角 / visitor 游客视角预览）。
 * 仅作用于已登录站长，只能降权预览，绝不会向未登录访客提权。
 */
export async function POST(request: Request) {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json(
      { error: "仅站长登录后可切换视角" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  let mode = "owner";
  try {
    const body = (await request.json()) as { mode?: unknown };
    if (body.mode === "visitor") mode = "visitor";
  } catch {
    return NextResponse.json({ error: "请求格式不正确" }, { status: 400 });
  }

  const origin = resolveSiteOrigin(request.url);
  const response = NextResponse.json(
    { ok: true, mode },
    { status: 200, headers: { "Cache-Control": "private, no-store" } },
  );

  response.cookies.set(VIEW_MODE_COOKIE_NAME, mode === "visitor" ? "visitor" : "", {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https://"),
    path: "/",
    maxAge: mode === "visitor" ? 7 * 24 * 60 * 60 : 0,
  });

  return response;
}
