import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAuthConfigStatus, resolveSiteOrigin } from "@/lib/auth/server";
import { OAUTH_STATE_COOKIE_NAME, sanitizeNextPath } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * 发起 GitHub OAuth 一键登录：
 * 生成随机 state 写入 HttpOnly Cookie 防止 CSRF，然后跳转 GitHub 授权页。
 */
export async function GET(request: Request) {
  const origin = resolveSiteOrigin(request.url);
  const configStatus = getAuthConfigStatus();

  if (!configStatus.ready) {
    return NextResponse.redirect(new URL("/admin?error=config", origin));
  }

  const reqUrl = new URL(request.url);
  const nextPath = sanitizeNextPath(reqUrl.searchParams.get("next"));
  const state = crypto.randomBytes(24).toString("hex");
  const redirectUri = `${origin}/api/auth/callback`;

  const githubAuthorizeUrl = new URL("https://github.com/login/oauth/authorize");
  githubAuthorizeUrl.searchParams.set(
    "client_id",
    process.env.GITHUB_CLIENT_ID!.trim(),
  );
  githubAuthorizeUrl.searchParams.set("redirect_uri", redirectUri);
  githubAuthorizeUrl.searchParams.set("scope", "read:user");
  githubAuthorizeUrl.searchParams.set("state", state);

  const response = NextResponse.redirect(githubAuthorizeUrl);
  const isHttps = origin.startsWith("https://");

  response.cookies.set(OAUTH_STATE_COOKIE_NAME, `${state}:${nextPath}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: 600, // 10 分钟内完成授权
  });

  return response;
}
