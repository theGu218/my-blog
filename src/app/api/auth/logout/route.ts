import { NextResponse } from "next/server";
import { resolveSiteOrigin } from "@/lib/auth/server";
import {
  SESSION_COOKIE_NAME,
  VIEW_MODE_COOKIE_NAME,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * 退出主人登录：立即清除会话 Cookie，恢复路人视角。
 */
export async function POST(request: Request) {
  const accept = request.headers.get("accept") ?? "";
  const wantsJson = accept.includes("application/json");
  const origin = resolveSiteOrigin(request.url);

  const response = wantsJson
    ? NextResponse.json({ ok: true })
    : NextResponse.redirect(new URL("/", origin), 303);

  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https://"),
    path: "/",
    maxAge: 0,
  });

  response.cookies.set(VIEW_MODE_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https://"),
    path: "/",
    maxAge: 0,
  });

  return response;
}
