import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAuthConfigStatus, resolveSiteOrigin } from "@/lib/auth/server";
import {
  DEFAULT_SESSION_TTL_SECONDS,
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  createSessionToken,
  isExpectedOwner,
  sanitizeNextPath,
  verifyOAuthState,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

interface GitHubTokenResponse {
  access_token?: string;
  error?: string;
}

interface GitHubUserResponse {
  login?: string;
  name?: string | null;
  avatar_url?: string;
}

/**
 * GitHub OAuth 回调：
 * 1. 校验 state 防伪造；
 * 2. 用 code 换取临时 access_token 并读取 GitHub 用户名；
 * 3. 严格比对 ADMIN_GITHUB_LOGIN 白名单，非站长本人直接拒绝；
 * 4. 签发 HttpOnly 加密会话 Cookie。
 */
export async function GET(request: Request) {
  const origin = resolveSiteOrigin(request.url);
  const configStatus = getAuthConfigStatus();

  if (!configStatus.ready) {
    return NextResponse.redirect(new URL("/admin?error=config", origin));
  }

  const reqUrl = new URL(request.url);
  const code = reqUrl.searchParams.get("code");
  const returnedState = reqUrl.searchParams.get("state");

  const cookieStore = await cookies();
  const rawStateCookie = cookieStore.get(OAUTH_STATE_COOKIE_NAME)?.value ?? "";
  const colonIdx = rawStateCookie.indexOf(":");
  const storedState =
    colonIdx > 0 ? rawStateCookie.slice(0, colonIdx) : rawStateCookie;
  const nextPath = sanitizeNextPath(
    colonIdx > 0 ? rawStateCookie.slice(colonIdx + 1) : "/admin",
  );

  const isHttps = origin.startsWith("https://");

  const clearStateAndRedirect = (destPath: string) => {
    const res = NextResponse.redirect(new URL(destPath, origin));
    res.cookies.set(OAUTH_STATE_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 0,
    });
    return res;
  };

  if (!code || !verifyOAuthState(returnedState, storedState)) {
    return clearStateAndRedirect("/admin?error=state");
  }

  try {
    const redirectUri = `${origin}/api/auth/callback`;
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID!.trim(),
        client_secret: process.env.GITHUB_CLIENT_SECRET!.trim(),
        code,
        redirect_uri: redirectUri,
      }),
      cache: "no-store",
    });

    if (!tokenRes.ok) {
      return clearStateAndRedirect("/admin?error=oauth");
    }

    const tokenJson = (await tokenRes.json()) as GitHubTokenResponse;
    if (!tokenJson.access_token) {
      return clearStateAndRedirect("/admin?error=oauth");
    }

    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "gewu-zhaji-blog",
      },
      cache: "no-store",
    });

    if (!userRes.ok) {
      return clearStateAndRedirect("/admin?error=oauth");
    }

    const userJson = (await userRes.json()) as GitHubUserResponse;
    if (!isExpectedOwner(userJson.login, process.env.ADMIN_GITHUB_LOGIN)) {
      return clearStateAndRedirect("/admin?error=forbidden");
    }

    const sessionToken = createSessionToken(
      {
        login: userJson.login!,
        name: userJson.name ?? undefined,
        avatarUrl: userJson.avatar_url,
      },
      process.env.SESSION_SECRET!.trim(),
      DEFAULT_SESSION_TTL_SECONDS,
    );

    const response = clearStateAndRedirect(nextPath);
    response.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: DEFAULT_SESSION_TTL_SECONDS,
    });

    return response;
  } catch {
    return clearStateAndRedirect("/admin?error=oauth");
  }
}
