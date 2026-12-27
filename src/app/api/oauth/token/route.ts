import { NextResponse } from "next/server";
import {
  OAUTH_ACCESS_TOKEN_TTL_SECONDS,
  createAccessToken,
  createRefreshToken,
  getMcpTokenVersion,
  getOAuthSigningSecret,
  verifyAuthorizationCode,
  verifyPkceS256,
  verifyRefreshToken,
} from "@/lib/oauth/tokens";

export const dynamic = "force-dynamic";

const HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Cache-Control": "no-store",
  Pragma: "no-cache",
};

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: HEADERS });
}

async function parseTokenParams(
  request: Request,
): Promise<Record<string, string>> {
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  if (contentType.includes("application/json")) {
    const json = (await request.json()) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(json)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  }

  const text = await request.text();
  const params = new URLSearchParams(text);
  const out: Record<string, string> = {};
  for (const [k, v] of params.entries()) {
    out[k] = v;
  }
  return out;
}

function oauthError(error: string, description: string, status = 400) {
  return NextResponse.json(
    { error, error_description: description },
    { status, headers: HEADERS },
  );
}

/**
 * OAuth 2.1 令牌换取与刷新端点（支持 authorization_code + PKCE S256 与 refresh_token）。
 */
export async function POST(request: Request) {
  const secret = getOAuthSigningSecret();
  const expectedOwner = process.env.ADMIN_GITHUB_LOGIN;
  const tokenVersion = getMcpTokenVersion();

  if (!secret || secret.length < 16 || !expectedOwner) {
    return oauthError("server_error", "服务端 OAuth 配置不完整", 500);
  }

  let params: Record<string, string>;
  try {
    params = await parseTokenParams(request);
  } catch {
    return oauthError("invalid_request", "无法解析令牌请求参数");
  }

  const grantType = params.grant_type ?? "";

  if (grantType === "authorization_code") {
    const code = params.code ?? "";
    const clientId = params.client_id ?? "";
    const redirectUri = params.redirect_uri ?? "";
    const codeVerifier = params.code_verifier ?? "";

    const verified = verifyAuthorizationCode(
      code,
      secret,
      expectedOwner,
      tokenVersion,
    );
    if (!verified) {
      return oauthError("invalid_grant", "授权码无效或已过期");
    }

    if (verified.clientId !== clientId || verified.redirectUri !== redirectUri) {
      return oauthError("invalid_grant", "client_id 或 redirect_uri 不匹配");
    }

    if (!verifyPkceS256(codeVerifier, verified.codeChallenge)) {
      return oauthError("invalid_grant", "PKCE 校验失败");
    }

    const tokenBase = {
      sub: verified.sub,
      clientId: verified.clientId,
      resource: verified.resource,
      scope: verified.scope,
      ver: tokenVersion,
    };

    const accessToken = createAccessToken(tokenBase, secret);
    const refreshToken = createRefreshToken(tokenBase, secret);

    return NextResponse.json(
      {
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: OAUTH_ACCESS_TOKEN_TTL_SECONDS,
        refresh_token: refreshToken,
        scope: verified.scope,
      },
      { status: 200, headers: HEADERS },
    );
  }

  if (grantType === "refresh_token") {
    const refresh = params.refresh_token ?? "";
    const verified = verifyRefreshToken(
      refresh,
      secret,
      expectedOwner,
      tokenVersion,
    );
    if (!verified) {
      return oauthError("invalid_grant", "刷新令牌无效、已过期或已被吊销");
    }

    if (params.client_id && params.client_id !== verified.clientId) {
      return oauthError("invalid_grant", "client_id 不匹配");
    }

    const tokenBase = {
      sub: verified.sub,
      clientId: verified.clientId,
      resource: verified.resource,
      scope: verified.scope,
      ver: tokenVersion,
    };

    const accessToken = createAccessToken(tokenBase, secret);
    const nextRefresh = createRefreshToken(tokenBase, secret);

    return NextResponse.json(
      {
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: OAUTH_ACCESS_TOKEN_TTL_SECONDS,
        refresh_token: nextRefresh,
        scope: verified.scope,
      },
      { status: 200, headers: HEADERS },
    );
  }

  return oauthError(
    "unsupported_grant_type",
    `不支持的授权类型：${grantType || "(空)"}`,
  );
}
